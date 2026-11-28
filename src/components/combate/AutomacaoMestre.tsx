"use client";

import { useEffect, useRef, useState } from "react";
import { Circle, Download, Eye, Pencil, Play, Plus, Square, Trash2, Upload, Zap } from "lucide-react";
import { regrasDaCasa, gatilhoCompostoDispara, preverMacro, ALVOS_MACRO, ROTULO_ALVO, ROTULO_QUANDO, validarGatilho, validarMacro, type AlvoMacro, type CondicaoExtra, type EntaoGatilho, type Gatilho, type Macro, type PassoMacro, type QuandoGatilho } from "@/lib/combate/automacao";
import { excluirGatilho, excluirMacro, atualizarGatilho, salvarGatilho, salvarMacro, useGatilhos, useMacros, MAX_GATILHOS, MAX_MACROS } from "@/lib/combate/automacaoDados";
import { adicionarCombatente, atualizarCombate, registrarEvento, useEventos } from "@/lib/combate/combates";
import { macroDeEventos } from "@/lib/combate/macroGravada";
import { faseDaTrilha } from "@/lib/combate/trilha";
import { salvarEncontro, useEncontros } from "@/lib/combate/encontros";
import { MAX_COMBATENTES, type Combate, type Combatente, type SegredoCombatente } from "@/lib/combate/tipos";
import { rolar } from "@/lib/dados";
import type { Mesa } from "@/lib/mesas";
import { celulasOcupadas } from "@/lib/regras/dnd5e/grade";
import { iniciativaDoMonstro, pvDoMonstro, type Monstro } from "@/lib/regras/dnd5e/monstros";
import { deslocamentoEmMetros, tamanhoEmCelulas } from "@/lib/regras/dnd5e/grade";
import { toast } from "../ui/Toasts";
import { campo } from "../telas/Titulo";
import { SpriteMestre, TrilhaMestre } from "./AtmosferaMestre";
import { Cartao } from "./LayoutCombate";
import { rodarMacro } from "./rodarMacro";
import { useEventosDoCombate } from "./useEventosDoCombate";
import type { Aplicador } from "./useAplicador";

const botao = "inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:border-accent-hover disabled:opacity-50";
const id = () => crypto.randomUUID();
const erro = (e: unknown) => toast(e instanceof Error ? e.message : "Algo falhou.", "erro");

type Props = { mesa: Mesa; combate: Combate; combatentes: Combatente[]; segredos: Record<string, SegredoCombatente>; aplicador: Aplicador; selecionadoId: string | null; porId: Map<string, Monstro>; monstros: Monstro[] };

/**
 * Abertura do combate para a criatividade do mestre: regras da casa, macros (sequências de ações com parâmetros), gatilhos
 * "quando X, então Y" por formulário (sem código) e modelos (exportar e importar macros, gatilhos e encontros em JSON).
 */
export default function AutomacaoMestre(p: Props) {
  const [aba, setAba] = useState<"macros" | "gatilhos" | "config">("macros");
  const macros = useMacros(p.mesa.id, true);
  const gatilhos = useGatilhos(p.mesa.id, true);
  const casa = regrasDaCasa(p.combate.casa);

  async function executarEntao(g: Gatilho, a: typeof atual.current) {
    const e = g.entao;
    if (e.tipo === "mensagem") {
      toast(`${g.nome}: ${e.texto}`, "info");
      await registrarEvento(a.mesa.id, a.combate.id, { rodada: a.combate.rodada, tipo: "info", texto: `Gatilho "${g.nome}": ${e.texto}` });
    } else if (e.tipo === "macro") {
      const m = a.macros.find((x) => x.id === e.macroId);
      if (!m) throw new Error(`O gatilho "${g.nome}" usa uma macro que não existe mais.`);
      await rodarMacro(m, Object.fromEntries(m.parametros.map((x) => [x.id, x.padrao])), { mesa: a.mesa, combate: a.combate, combatentes: a.combatentes, aplicador: a.aplicador, selecionadoId: a.selecionadoId });
      toast(`Gatilho "${g.nome}": macro ${m.nome} executada.`);
    } else {
      const m = a.porId.get(e.monstroId);
      if (!m) throw new Error(`Monstro do bestiário não encontrado: ${e.monstroId}`);
      if (a.combatentes.length + e.qtd > MAX_COMBATENTES) throw new Error(`O gatilho "${g.nome}" passaria do limite de ${MAX_COMBATENTES} combatentes.`);
      const ocupadas = celulasOcupadas(a.combatentes);
      for (let i = 0; i < e.qtd; i++) {
        const pv = pvDoMonstro(m, "media");
        const bonus = iniciativaDoMonstro(m);
        await adicionarCombatente(a.mesa.id, a.combate.id, { tipo: "monstro", nome: e.qtd > 1 ? `${m.nome} ${i + 1}` : m.nome, monstroId: m.id, tam: tamanhoEmCelulas(m.tamanho), velocidade: deslocamentoEmMetros(m.deslocamento), iniciativa: (rolar("1d20")?.total ?? 10) + bonus, desempate: bonus, segredo: { pvAtual: pv, pvMax: pv, ca: m.ca } }, ocupadas, a.combate.grade).then((pos) => ocupadas.add(`${pos.col},${pos.row}`));
      }
      toast(`Gatilho "${g.nome}": ${e.qtd} × ${m.nome} entraram no combate com iniciativa rolada.`);
    }
  }

  // ---- gatilhos: ouvem os eventos do combate (estado atual por ref, para não disparar com dados velhos) ----
  const atual = useRef({ ...p, macros, gatilhos });
  useEffect(() => { atual.current = { ...p, macros, gatilhos }; });
  const disparados = useRef(new Set<string>());
  useEventosDoCombate(p.mesa.id, true, (e) => {
    const a = atual.current;
    // trilha sonora: a fase muda sozinha nos eventos do combate (sincronizada no documento do combate)
    const fase = faseDaTrilha(e, { combatentes: a.combatentes, segredos: a.segredos }, a.combate.trilha ?? {}, a.combate.trilhaAtual?.fase ?? null);
    if (fase) atualizarCombate(a.mesa.id, a.combate.id, { trilhaAtual: { fase, em: Date.now() } }).catch(() => {});
    for (const g of a.gatilhos) {
      if (!g.ativo || !gatilhoCompostoDispara(g, e, { combatentes: a.combatentes, segredos: a.segredos, rodada: a.combate.rodada })) continue;
      const chave = `${g.id}:${a.combate.id}:${e.evento}:${JSON.stringify(e.dados).slice(0, 80)}`;
      if (disparados.current.has(chave)) continue;
      disparados.current.add(chave);
      void executarEntao(g, a).catch(erro);
      if (g.umaVez) atualizarGatilho(a.mesa.id, g.id, { ativo: false }).catch(() => {});
    }
  });

  // ---- macros ----
  const [valores, setValores] = useState<Record<string, Record<string, string>>>({});
  const [rodando, setRodando] = useState<string | null>(null);
  const [editMacro, setEditMacro] = useState<Macro | null>(null);
  const [editGatilho, setEditGatilho] = useState<Gatilho | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  // gravar macro: o que o mestre faz enquanto grava (dano, cura, condições do registro) vira passos de uma macro nova
  const registro = useEventos(p.mesa.id, p.combate.id, true);
  const [gravandoDesde, setGravandoDesde] = useState<number | null>(null);
  function pararGravacao() {
    const desde = gravandoDesde ?? 0;
    setGravandoDesde(null);
    const passos = macroDeEventos(registro.filter((e) => e.em >= desde));
    if (!passos.length) return toast("Nada para gravar: aplique dano, cura ou condições durante a gravação.", "erro");
    setEditMacro({ id: id(), nome: "Macro gravada", descricao: "Gravada do que aconteceu no combate", parametros: [], passos, criadoEm: 0 });
    toast(`${passos.length} passo(s) gravado(s). Revise o nome e salve.`);
  }
  const valoresDe = (m: Macro) => ({ ...Object.fromEntries(m.parametros.map((x) => [x.id, x.padrao])), ...valores[m.id] });
  async function executar(m: Macro) {
    setRodando(m.id);
    try {
      const v = valoresDe(m);
      const linhas = await rodarMacro(m, v, { mesa: p.mesa, combate: p.combate, combatentes: p.combatentes, aplicador: p.aplicador, selecionadoId: p.selecionadoId });
      toast(`${m.nome}: ${linhas.length} efeito(s) aplicado(s).`);
    } catch (e) { erro(e); } finally { setRodando(null); }
  }

  // ---- modelos (exportar e importar) ----
  const encontros = useEncontros(p.mesa.id, true).encontros;
  const arquivo = useRef<HTMLInputElement>(null);
  function exportar() {
    const semIdentidade = <T extends { id: string; criadoEm: number }>(l: T[]) => l.map((x) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== "id" && k !== "criadoEm")));
    const dados = { versao: 1, tipo: "tracking-de-combate", macros: semIdentidade(macros), gatilhos: semIdentidade(gatilhos), encontros: semIdentidade(encontros) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = "modelos-de-combate.json"; a.click();
    URL.revokeObjectURL(url);
  }
  async function importar(f: File | undefined) {
    if (!f) return;
    if (f.size > 500_000) return toast("Arquivo grande demais.", "erro");
    try {
      const j = JSON.parse(await f.text()) as { tipo?: string; macros?: unknown[]; gatilhos?: unknown[]; encontros?: { nome?: unknown; itens?: unknown; notas?: unknown }[] };
      if (j.tipo !== "tracking-de-combate") throw new Error("Este arquivo não é de modelos de combate.");
      let n = 0;
      for (const x of (j.macros ?? []).slice(0, MAX_MACROS)) { const m = validarMacro(x, id); if (m) { await salvarMacro(p.mesa.id, m); n++; } }
      // gatilhos que apontam para uma macro: o id muda na importação, então ficam desativados até o mestre escolher a macro
      for (const x of (j.gatilhos ?? []).slice(0, MAX_GATILHOS)) { const g = validarGatilho(x, id); if (g) { await salvarGatilho(p.mesa.id, g.entao.tipo === "macro" ? { ...g, ativo: false } : g); n++; } }
      for (const x of (j.encontros ?? []).slice(0, 50)) {
        const itens = Array.isArray(x.itens) ? (x.itens as { monstroId?: unknown; qtd?: unknown }[]).filter((i) => typeof i.monstroId === "string" && typeof i.qtd === "number" && i.qtd >= 1 && i.qtd <= 20).map((i) => ({ monstroId: i.monstroId as string, qtd: i.qtd as number })) : [];
        if (typeof x.nome === "string" && itens.length) { await salvarEncontro(p.mesa.id, { nome: x.nome, itens, notas: typeof x.notas === "string" ? x.notas : "" }); n++; }
      }
      toast(n ? `${n} modelo(s) importado(s). Macros chamadas por gatilhos importados precisam ser escolhidas de novo.` : "Nada válido para importar.", n ? undefined : "erro");
    } catch (e) { erro(e); }
  }

  const ABAS: { id: "macros" | "gatilhos" | "config"; rotulo: string }[] = [
    { id: "macros", rotulo: `Macros (${macros.length})` },
    { id: "gatilhos", rotulo: `Gatilhos (${gatilhos.length})` },
    { id: "config", rotulo: "Configurações da mesa" },
  ];
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-card p-3 sm:p-4">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-gold">Automação</h2>
      <div role="tablist" aria-label="Automação" className="mb-3 flex flex-wrap gap-1 rounded-xl border border-border bg-card-2 p-1">
        {ABAS.map((a) => (
          <button key={a.id} role="tab" aria-selected={aba === a.id} onClick={() => setAba(a.id)} className={`rounded-lg px-2.5 py-1 text-xs ${aba === a.id ? "bg-accent text-white" : "text-muted hover:text-foreground"}`}>{a.rotulo}</button>
        ))}
      </div>
      <div className={aba === "macros" ? "space-y-3" : "hidden"}>
        {macros.length === 0 ? <p className="text-sm text-muted">Macros são sequências de ações (dano em área com salvaguarda, condição, zona, mensagem) que você dispara com um clique, com parâmetros como dano e CD.</p> : (
          <ul className="space-y-2">
            {macros.map((m) => (
              <li key={m.id} className="rounded-lg border border-border p-2 text-sm">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-medium">{m.nome}</span>
                  <button className={botao} aria-pressed={previa === m.id} onClick={() => setPrevia(previa === m.id ? null : m.id)}><Eye size={12} /> Prévia</button>
                  <button className={botao} disabled={rodando === m.id} onClick={() => void executar(m)}><Play size={12} /> Executar</button>
                  <button onClick={() => { setEditMacro(m); setPrevia(null); }} aria-label={`Editar ${m.nome}`} className="text-muted hover:text-accent-hover"><Pencil size={13} /></button>
                  <button onClick={() => excluirMacro(p.mesa.id, m.id).catch(erro)} aria-label={`Excluir ${m.nome}`} className="text-muted hover:text-danger"><Trash2 size={13} /></button>
                </div>
                {m.descricao && <p className="text-xs text-muted">{m.descricao}</p>}
                {m.parametros.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {m.parametros.map((x) => (
                      <label key={x.id} className="text-xs text-muted">{x.rotulo}
                        <input value={valores[m.id]?.[x.id] ?? x.padrao} onChange={(e) => setValores((v) => ({ ...v, [m.id]: { ...v[m.id], [x.id]: e.target.value } }))} aria-label={x.rotulo} className={`${campo} ml-1 inline-block w-20`} />
                      </label>
                    ))}
                  </div>
                )}
                <p className="mt-1 text-xs text-muted">{m.passos.map(descreverPasso).join(" → ")}</p>
                {previa === m.id && <Previa macro={m} valores={valoresDe(m)} combatentes={p.combatentes} selecionadoId={p.selecionadoId} />}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {gravandoDesde === null
            ? <button className={botao} onClick={() => setGravandoDesde(Date.now())}><Circle size={12} className="text-danger" /> Gravar macro</button>
            : <button className={botao} onClick={pararGravacao}><Square size={12} /> Parar e revisar</button>}
          {gravandoDesde !== null && <span role="status" className="text-xs text-danger">Gravando… aplique dano, cura ou condições; o mesmo efeito em vários alvos vira um passo só.</span>}
        </div>
        <NovaMacro key={editMacro?.id ?? "nova"} inicial={editMacro} aoCancelar={() => setEditMacro(null)} aoSalvar={(m) => salvarMacro(p.mesa.id, m).then(() => { toast(editMacro ? "Macro atualizada." : "Macro salva."); setEditMacro(null); }).catch(erro)} limite={!editMacro && macros.length >= MAX_MACROS} />
      </div>

      <div className={aba === "gatilhos" ? "space-y-3" : "hidden"}>
        {gatilhos.length === 0 ? <p className="text-sm text-muted">Gatilhos fazem algo sozinhos quando algo acontece: “quando o chefe cair abaixo de 50%, chamar 4 goblins”. Sem código.</p> : (
          <ul className="space-y-1.5">
            {gatilhos.map((g) => (
              <li key={g.id} className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-sm">
                <Zap size={13} className={g.ativo ? "text-gold" : "text-muted"} />
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{g.nome}</span><span className="block truncate text-xs text-muted">Quando {[g.quando, ...(g.ou ?? [])].map(descreverQuando).join(" ou ")}{(g.tambem ?? []).map((c) => ` e ${descreverExtra(c)}`).join("")}, {descreverEntao(g.entao, macros, p.porId)}{g.umaVez ? " (uma vez)" : ""}</span></span>
                <button onClick={() => setEditGatilho(g)} aria-label={`Editar ${g.nome}`} className="text-muted hover:text-accent-hover"><Pencil size={13} /></button>
                <label className="flex items-center gap-1 text-xs text-muted"><input type="checkbox" checked={g.ativo} onChange={(e) => atualizarGatilho(p.mesa.id, g.id, { ativo: e.target.checked }).catch(erro)} /> ativo</label>
                <button onClick={() => excluirGatilho(p.mesa.id, g.id).catch(erro)} aria-label={`Excluir ${g.nome}`} className="text-muted hover:text-danger"><Trash2 size={13} /></button>
              </li>
            ))}
          </ul>
        )}
        <NovoGatilho key={editGatilho?.id ?? "novo"} inicial={editGatilho} aoCancelar={() => setEditGatilho(null)} macros={macros} monstros={p.monstros} aoSalvar={(g) => salvarGatilho(p.mesa.id, g).then(() => { toast(editGatilho ? "Gatilho atualizado." : "Gatilho salvo."); setEditGatilho(null); }).catch(erro)} limite={!editGatilho && gatilhos.length >= MAX_GATILHOS} />
      </div>

      <div className={aba === "config" ? "space-y-3" : "hidden"}>
       <div className="space-y-3">
      <Cartao titulo="Regras da casa">
        <div className="space-y-2 text-sm">
          <label className="flex items-start gap-2"><input type="checkbox" checked={casa.criticoMaximo} onChange={(e) => atualizarCombate(p.mesa.id, p.combate.id, { casa: { ...p.combate.casa, criticoMaximo: e.target.checked } }).catch(erro)} className="mt-1" /><span>Crítico: dados de dano no máximo <span className="text-xs text-muted">e rola de novo (em vez de dobrar os dados)</span></span></label>
          <label className="flex items-start gap-2"><input type="checkbox" checked={casa.salvaguardaNaturais} onChange={(e) => atualizarCombate(p.mesa.id, p.combate.id, { casa: { ...p.combate.casa, salvaguardaNaturais: e.target.checked } }).catch(erro)} className="mt-1" /><span>Salvaguarda: 20 natural sempre passa, 1 natural sempre falha</span></label>
          <label className="flex items-center gap-2">Monstro a 0 PV:
            <select value={casa.monstroAZero} onChange={(e) => atualizarCombate(p.mesa.id, p.combate.id, { casa: { ...p.combate.casa, monstroAZero: e.target.value as "derrotado" | "ocultar" } }).catch(erro)} aria-label="Monstro a 0 PV" className={`${campo} w-auto`}>
              <option value="derrotado">fica no mapa, derrotado</option><option value="ocultar">some do mapa</option>
            </select>
          </label>
          <p className="text-xs text-muted">Diagonais ficam na barra do mapa. Valem só para este combate.</p>
        </div>
      </Cartao>

      <TrilhaMestre key={`trilha-${p.combate.id}`} mesaId={p.mesa.id} combate={p.combate} combatentes={p.combatentes} />
      <SpriteMestre mesaId={p.mesa.id} combate={p.combate} selecionadoId={p.selecionadoId} />

      <Cartao titulo="Modelos">
        <p className="mb-2 text-xs text-muted">Exporte macros, gatilhos e encontros salvos para reaproveitar em outra mesa sua.</p>
        <div className="flex flex-wrap gap-2">
          <button className={botao} onClick={exportar}><Download size={12} /> Exportar tudo</button>
          <button className={botao} onClick={() => arquivo.current?.click()}><Upload size={12} /> Importar</button>
          <input ref={arquivo} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { void importar(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      </Cartao>
       </div>
      </div>
    </div>
  );
}

const descreverPasso = (p: PassoMacro): string => {
  switch (p.tipo) {
    case "dano": return `${p.dado} ${p.tipoDano || "de dano"} em ${ROTULO_ALVO[p.alvo]}${p.salvaguarda ? ` (${p.salvaguarda.atributo.toUpperCase()} CD ${p.salvaguarda.cd})` : ""}`;
    case "cura": return `cura ${p.dado} em ${ROTULO_ALVO[p.alvo]}`;
    case "condicao": return `${p.ligar ? "aplica" : "remove"} ${p.condicao} em ${ROTULO_ALVO[p.alvo]}`;
    case "zona": return `zona ${p.nome}`;
    case "mensagem": return `“${p.texto}”`;
  }
};
const descreverQuando = (q: QuandoGatilho): string => (q.tipo === "rodada" ? (q.n === null ? "uma rodada começar" : `a rodada ${q.n} começar`) : q.tipo === "turno-de" ? `começar o turno de ${q.nome || "alguém"}` : q.tipo === "derrotado" ? `${q.nome || "alguém"} for derrotado` : q.tipo === "vida-abaixo" ? `${q.nome} cair abaixo de ${q.pct}% da vida` : ROTULO_QUANDO[q.tipo]);
const descreverExtra = (c: CondicaoExtra): string => (c.tipo === "rodada-minima" ? `a rodada for ${c.n} ou mais` : c.tipo === "inimigos-vivos-ate" ? `restarem ${c.n} inimigo(s) ou menos` : `${c.nome || "alguém"} estiver abaixo de ${c.pct}% da vida`);
const descreverEntao = (e: EntaoGatilho, macros: Macro[], porId: Map<string, Monstro>): string => (e.tipo === "macro" ? `executar a macro ${macros.find((m) => m.id === e.macroId)?.nome ?? "(removida)"}` : e.tipo === "mensagem" ? `avisar “${e.texto}”` : `chamar ${e.qtd} × ${porId.get(e.monstroId)?.nome ?? e.monstroId}`);

function Previa({ macro, valores, combatentes, selecionadoId }: { macro: Macro; valores: Record<string, string>; combatentes: Combatente[]; selecionadoId: string | null }) {
  const r = preverMacro(macro, valores, combatentes, selecionadoId);
  return (
    <div className="mt-2 rounded-md border border-dashed border-border p-2 text-xs" role="status">
      <p className="mb-1 font-medium">O que aconteceria agora (nada é aplicado):</p>
      <ul className="space-y-0.5">{r.linhas.map((l, i) => <li key={i}>{l}</li>)}</ul>
      {r.avisos.length > 0 && <ul className="mt-1 space-y-0.5 text-warn">{r.avisos.map((a, i) => <li key={i}>⚠ {a}</li>)}</ul>}
    </div>
  );
}

// ---------- criar macro ----------
function NovaMacro({ inicial, aoCancelar, aoSalvar, limite }: { inicial: Macro | null; aoCancelar: () => void; aoSalvar: (m: Macro) => void; limite: boolean }) {
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [passos, setPassos] = useState<PassoMacro[]>(inicial?.passos ?? []);
  const [params, setParams] = useState<{ id: string; rotulo: string; padrao: string }[]>(inicial?.parametros ?? []);
  const [novo, setNovo] = useState<{ tipo: PassoMacro["tipo"]; alvo: AlvoMacro; dado: string; tipoDano: string; condicao: string; ligar: boolean; texto: string; atr: string; cd: string; aoSucesso: "metade" | "nada"; forma: "esfera" | "cubo" | "cilindro"; metros: string }>({ tipo: "dano", alvo: "inimigos", dado: "", tipoDano: "fogo", condicao: "", ligar: true, texto: "", atr: "", cd: "13", aoSucesso: "metade", forma: "esfera", metros: "6" });

  function adicionarPasso() {
    const sv = novo.atr ? { atributo: novo.atr, cd: novo.cd.trim() || "13", aoSucesso: novo.aoSucesso } : undefined;
    const passo: PassoMacro | null =
      novo.tipo === "dano" && novo.dado.trim() ? { tipo: "dano", alvo: novo.alvo, dado: novo.dado.trim(), tipoDano: novo.tipoDano.trim(), ...(sv ? { salvaguarda: sv } : {}) }
      : novo.tipo === "cura" && novo.dado.trim() ? { tipo: "cura", alvo: novo.alvo, dado: novo.dado.trim() }
      : novo.tipo === "condicao" && novo.condicao.trim() ? { tipo: "condicao", alvo: novo.alvo, condicao: novo.condicao.trim(), ligar: novo.ligar, ...(sv ? { salvaguarda: sv } : {}) }
      : novo.tipo === "zona" && novo.texto.trim() ? { tipo: "zona", nome: novo.texto.trim(), forma: novo.forma, metros: Math.max(1.5, Number(novo.metros.replace(",", ".")) || 6) }
      : novo.tipo === "mensagem" && novo.texto.trim() ? { tipo: "mensagem", texto: novo.texto.trim() }
      : null;
    if (!passo) return toast("Preencha o passo.", "erro");
    setPassos((l) => (l.length >= 20 ? l : [...l, passo]));
  }

  function salvar() {
    const m = validarMacro({ nome, descricao: inicial?.descricao ?? "", parametros: params, passos }, () => inicial?.id ?? id());
    if (!m) return toast("A macro precisa de nome e de pelo menos um passo válido (parâmetros com ids simples, sem espaços).", "erro");
    aoSalvar({ ...m, criadoEm: inicial?.criadoEm || Date.now() });
    if (!inicial) { setNome(""); setPassos([]); setParams([]); }
  }

  const c = `${campo} text-sm`;
  return (
    <details className="mt-3 rounded-lg border border-border p-2" open={!!inicial}>
      <summary className="flex cursor-pointer items-center gap-1.5 text-sm">{inicial ? <><Pencil size={14} /> Editando: {inicial.nome}</> : <><Plus size={14} /> Nova macro</>}</summary>
      <div className="mt-2 space-y-2 text-sm">
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome (ex.: Explosão do dragão)" aria-label="Nome da macro" className={c} />
        <div className="space-y-1">
          <p className="text-xs text-muted">Parâmetros (use {"{id}"} nos passos, ex.: {"{dano}d6"} e CD {"{cd}"}):</p>
          {params.map((x, i) => (
            <div key={i} className="grid grid-cols-3 gap-1">
              <input value={x.id} onChange={(e) => setParams((l) => l.map((y, j) => (j === i ? { ...y, id: e.target.value.replace(/\W/g, "") } : y)))} placeholder="id" aria-label="Id do parâmetro" className={c} />
              <input value={x.rotulo} onChange={(e) => setParams((l) => l.map((y, j) => (j === i ? { ...y, rotulo: e.target.value } : y)))} placeholder="Rótulo" aria-label="Rótulo do parâmetro" className={c} />
              <input value={x.padrao} onChange={(e) => setParams((l) => l.map((y, j) => (j === i ? { ...y, padrao: e.target.value } : y)))} placeholder="Padrão" aria-label="Valor padrão" className={c} />
            </div>
          ))}
          <button type="button" className={botao} onClick={() => setParams((l) => (l.length >= 8 ? l : [...l, { id: "", rotulo: "", padrao: "" }]))}><Plus size={11} /> Parâmetro</button>
        </div>
        {passos.length > 0 && <ol className="list-decimal space-y-0.5 pl-5 text-xs">{passos.map((s, i) => <li key={i}>{descreverPasso(s)} <button className="text-muted hover:text-accent-hover disabled:opacity-30" disabled={i === 0} onClick={() => setPassos((l) => { const n = [...l]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; })} aria-label="Subir passo">↑</button> <button className="text-muted hover:text-accent-hover disabled:opacity-30" disabled={i === passos.length - 1} onClick={() => setPassos((l) => { const n = [...l]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; return n; })} aria-label="Descer passo">↓</button> <button className="text-muted hover:text-danger" onClick={() => setPassos((l) => l.filter((_, j) => j !== i))} aria-label="Remover passo">×</button></li>)}</ol>}
        <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-dashed border-border p-2">
          <select value={novo.tipo} onChange={(e) => setNovo({ ...novo, tipo: e.target.value as PassoMacro["tipo"] })} aria-label="Tipo do passo" className={c}><option value="dano">Dano</option><option value="cura">Cura</option><option value="condicao">Condição</option><option value="zona">Zona no mapa</option><option value="mensagem">Mensagem</option></select>
          {novo.tipo !== "zona" && novo.tipo !== "mensagem" && <select value={novo.alvo} onChange={(e) => setNovo({ ...novo, alvo: e.target.value as AlvoMacro })} aria-label="Alvo" className={c}>{ALVOS_MACRO.map((a) => <option key={a} value={a}>{ROTULO_ALVO[a]}</option>)}</select>}
          {(novo.tipo === "dano" || novo.tipo === "cura") && <input value={novo.dado} onChange={(e) => setNovo({ ...novo, dado: e.target.value })} placeholder="Dado (ex.: 8d6 ou {dano}d6)" aria-label="Dado" className={c} />}
          {novo.tipo === "dano" && <input value={novo.tipoDano} onChange={(e) => setNovo({ ...novo, tipoDano: e.target.value })} placeholder="Tipo de dano" aria-label="Tipo de dano" className={c} />}
          {novo.tipo === "condicao" && <input value={novo.condicao} onChange={(e) => setNovo({ ...novo, condicao: e.target.value })} placeholder="Condição (ex.: amedrontado)" aria-label="Condição" className={c} />}
          {novo.tipo === "condicao" && <select value={String(novo.ligar)} onChange={(e) => setNovo({ ...novo, ligar: e.target.value === "true" })} aria-label="Aplicar ou remover" className={c}><option value="true">Aplicar</option><option value="false">Remover</option></select>}
          {(novo.tipo === "zona" || novo.tipo === "mensagem") && <input value={novo.texto} onChange={(e) => setNovo({ ...novo, texto: e.target.value })} placeholder={novo.tipo === "zona" ? "Nome da zona" : "Texto"} aria-label="Texto" className={`${c} col-span-2`} />}
          {novo.tipo === "zona" && <><select value={novo.forma} onChange={(e) => setNovo({ ...novo, forma: e.target.value as "esfera" | "cubo" | "cilindro" })} aria-label="Forma" className={c}><option value="esfera">Esfera</option><option value="cubo">Cubo</option><option value="cilindro">Cilindro</option></select><input value={novo.metros} onChange={(e) => setNovo({ ...novo, metros: e.target.value })} placeholder="Tamanho (m)" aria-label="Tamanho em metros" className={c} /></>}
          {(novo.tipo === "dano" || novo.tipo === "condicao") && (
            <>
              <select value={novo.atr} onChange={(e) => setNovo({ ...novo, atr: e.target.value })} aria-label="Salvaguarda" className={c}><option value="">Sem salvaguarda</option>{["for", "des", "con", "int", "sab", "car"].map((a) => <option key={a} value={a}>Salvaguarda {a.toUpperCase()}</option>)}</select>
              {novo.atr && <input value={novo.cd} onChange={(e) => setNovo({ ...novo, cd: e.target.value })} placeholder="CD ou {cd}" aria-label="CD" className={c} />}
              {novo.atr && novo.tipo === "dano" && <select value={novo.aoSucesso} onChange={(e) => setNovo({ ...novo, aoSucesso: e.target.value as "metade" | "nada" })} aria-label="No sucesso" className={`${c} col-span-2`}><option value="metade">No sucesso: metade</option><option value="nada">No sucesso: nada</option></select>}
            </>
          )}
          <button type="button" onClick={adicionarPasso} className={`${botao} col-span-2 justify-center`}><Plus size={12} /> Adicionar passo</button>
        </div>
        <button disabled={limite} onClick={salvar} className="w-full rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-white hover:bg-accent-strong disabled:opacity-50">{inicial ? "Salvar alterações" : "Salvar macro"}</button>
        {inicial && <button type="button" onClick={aoCancelar} className={`${botao} w-full justify-center`}>Cancelar edição</button>}
        <p className="text-xs text-muted">O dado de cada passo é rolado uma vez pelo site; zonas nascem no token selecionado.</p>
      </div>
    </details>
  );
}

// ---------- criar gatilho ----------
const QUANDO_NOVO: Record<QuandoGatilho["tipo"], QuandoGatilho> = {
  "combate-inicia": { tipo: "combate-inicia" }, rodada: { tipo: "rodada", n: null }, "turno-de": { tipo: "turno-de", nome: "" }, derrotado: { tipo: "derrotado", nome: "" }, "todos-inimigos-derrotados": { tipo: "todos-inimigos-derrotados" }, "vida-abaixo": { tipo: "vida-abaixo", nome: "", pct: 50 },
};
const ROTULO_EXTRA: Record<CondicaoExtra["tipo"], string> = { "rodada-minima": "a rodada for N ou mais", "inimigos-vivos-ate": "restarem N inimigos ou menos", "vida-abaixo": "a vida de… estiver abaixo de…%" };
const EXTRA_NOVA: Record<CondicaoExtra["tipo"], CondicaoExtra> = { "rodada-minima": { tipo: "rodada-minima", n: 2 }, "inimigos-vivos-ate": { tipo: "inimigos-vivos-ate", n: 1 }, "vida-abaixo": { tipo: "vida-abaixo", nome: "", pct: 50 } };

function SeletorQuando({ valor, aoMudar, c }: { valor: QuandoGatilho; aoMudar: (q: QuandoGatilho) => void; c: string }) {
  return (
    <>
      <select value={valor.tipo} onChange={(e) => aoMudar(QUANDO_NOVO[e.target.value as QuandoGatilho["tipo"]])} aria-label="Quando" className={`${c} col-span-2`}>{(Object.keys(ROTULO_QUANDO) as QuandoGatilho["tipo"][]).map((k) => <option key={k} value={k}>{ROTULO_QUANDO[k]}</option>)}</select>
      {valor.tipo === "rodada" && <input value={valor.n ?? ""} onChange={(e) => aoMudar({ tipo: "rodada", n: e.target.value.trim() ? Number(e.target.value) || 0 : null })} placeholder="Nº da rodada (vazio = toda)" aria-label="Número da rodada" className={`${c} col-span-2`} />}
      {(valor.tipo === "turno-de" || valor.tipo === "derrotado" || valor.tipo === "vida-abaixo") && <input value={valor.nome} onChange={(e) => aoMudar({ ...valor, nome: e.target.value })} placeholder="Nome do combatente (parte basta)" aria-label="Nome do combatente" className={valor.tipo === "vida-abaixo" ? c : `${c} col-span-2`} />}
      {valor.tipo === "vida-abaixo" && <input value={valor.pct} onChange={(e) => aoMudar({ ...valor, pct: Number(e.target.value) || 0 })} placeholder="% da vida" aria-label="Porcentagem da vida" className={c} />}
    </>
  );
}

function NovoGatilho({ inicial, aoCancelar, macros, monstros, aoSalvar, limite }: { inicial: Gatilho | null; aoCancelar: () => void; macros: Macro[]; monstros: Monstro[]; aoSalvar: (g: Gatilho) => void; limite: boolean }) {
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [quando, setQuando] = useState<QuandoGatilho>(inicial?.quando ?? QUANDO_NOVO["vida-abaixo"]);
  const [ou, setOu] = useState<QuandoGatilho[]>(inicial?.ou ?? []);
  const [tambem, setTambem] = useState<CondicaoExtra[]>(inicial?.tambem ?? []);
  const [entao, setEntao] = useState<EntaoGatilho["tipo"]>(inicial?.entao.tipo ?? "mensagem");
  const [texto, setTexto] = useState(inicial?.entao.tipo === "mensagem" ? inicial.entao.texto : "");
  const [macroId, setMacroId] = useState(inicial?.entao.tipo === "macro" ? inicial.entao.macroId : "");
  const [busca, setBusca] = useState(inicial?.entao.tipo === "reforcos" ? inicial.entao.monstroId : "");
  const [monstroId, setMonstroId] = useState(inicial?.entao.tipo === "reforcos" ? inicial.entao.monstroId : "");
  const [qtd, setQtd] = useState(String(inicial?.entao.tipo === "reforcos" ? inicial.entao.qtd : 2));
  const [umaVez, setUmaVez] = useState(inicial?.umaVez ?? true);
  const achados = busca.trim().length < 2 ? [] : monstros.filter((m) => m.nome.toLowerCase().includes(busca.toLowerCase())).slice(0, 6);
  const c = `${campo} text-sm`;

  function salvar() {
    const e: unknown = entao === "mensagem" ? { tipo: "mensagem", texto } : entao === "macro" ? { tipo: "macro", macroId } : { tipo: "reforcos", monstroId, qtd: Number(qtd) };
    const g = validarGatilho({ nome: nome || "Gatilho", quando, ou, tambem, entao: e, umaVez, ativo: inicial?.ativo ?? true }, () => inicial?.id ?? id());
    if (!g) return toast("Confira os campos do gatilho.", "erro");
    aoSalvar({ ...g, criadoEm: inicial?.criadoEm || Date.now() });
    if (!inicial) { setNome(""); setOu([]); setTambem([]); }
  }

  return (
    <details className="mt-3 rounded-lg border border-border p-2" open={!!inicial}>
      <summary className="flex cursor-pointer items-center gap-1.5 text-sm">{inicial ? <><Pencil size={14} /> Editando: {inicial.nome}</> : <><Plus size={14} /> Novo gatilho</>}</summary>
      <div className="mt-2 grid grid-cols-2 gap-1.5 text-sm">
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome (ex.: Reforços do chefe)" aria-label="Nome do gatilho" className={`${c} col-span-2`} />
        <p className="col-span-2 text-xs text-muted">Quando…</p>
        <SeletorQuando valor={quando} aoMudar={setQuando} c={c} />
        {ou.map((q, i) => (
          <div key={i} className="col-span-2 grid grid-cols-2 gap-1.5 rounded-md border border-dashed border-border p-1.5">
            <p className="col-span-2 flex justify-between text-xs text-muted">…ou quando <button type="button" onClick={() => setOu((l) => l.filter((_, j) => j !== i))} aria-label="Remover alternativa" className="hover:text-danger">×</button></p>
            <SeletorQuando valor={q} aoMudar={(n) => setOu((l) => l.map((y, j) => (j === i ? n : y)))} c={c} />
          </div>
        ))}
        {ou.length < 4 && <button type="button" className={`${botao} col-span-2 justify-center`} onClick={() => setOu((l) => [...l, QUANDO_NOVO["derrotado"]])}><Plus size={11} /> ou quando…</button>}
        {tambem.map((x, i) => (
          <div key={i} className="col-span-2 grid grid-cols-2 gap-1.5 rounded-md border border-dashed border-border p-1.5">
            <p className="col-span-2 flex justify-between text-xs text-muted">…e também só se <button type="button" onClick={() => setTambem((l) => l.filter((_, j) => j !== i))} aria-label="Remover condição" className="hover:text-danger">×</button></p>
            <select value={x.tipo} onChange={(e) => setTambem((l) => l.map((y, j) => (j === i ? EXTRA_NOVA[e.target.value as CondicaoExtra["tipo"]] : y)))} aria-label="Condição extra" className={`${c} col-span-2`}>{(Object.keys(ROTULO_EXTRA) as CondicaoExtra["tipo"][]).map((k) => <option key={k} value={k}>{ROTULO_EXTRA[k]}</option>)}</select>
            {(x.tipo === "rodada-minima" || x.tipo === "inimigos-vivos-ate") && <input value={x.n} onChange={(e) => setTambem((l) => l.map((y, j) => (j === i ? { ...x, n: Number(e.target.value) || 0 } : y)))} aria-label="Número" className={`${c} col-span-2`} />}
            {x.tipo === "vida-abaixo" && <>
              <input value={x.nome} onChange={(e) => setTambem((l) => l.map((y, j) => (j === i ? { ...x, nome: e.target.value } : y)))} placeholder="Nome (parte basta)" aria-label="Nome do combatente" className={c} />
              <input value={x.pct} onChange={(e) => setTambem((l) => l.map((y, j) => (j === i ? { ...x, pct: Number(e.target.value) || 0 } : y)))} aria-label="Porcentagem da vida" className={c} />
            </>}
          </div>
        ))}
        {tambem.length < 4 && <button type="button" className={`${botao} col-span-2 justify-center`} onClick={() => setTambem((l) => [...l, EXTRA_NOVA["rodada-minima"]])}><Plus size={11} /> e também só se…</button>}
        <p className="col-span-2 text-xs text-muted">…então:</p>
        <select value={entao} onChange={(e) => setEntao(e.target.value as EntaoGatilho["tipo"])} aria-label="Então" className={`${c} col-span-2`}><option value="mensagem">avisar-me com uma mensagem</option><option value="macro">executar uma macro</option><option value="reforcos">chamar reforços do bestiário</option></select>
        {entao === "mensagem" && <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Mensagem" aria-label="Mensagem" className={`${c} col-span-2`} />}
        {entao === "macro" && <select value={macroId} onChange={(e) => setMacroId(e.target.value)} aria-label="Macro" className={`${c} col-span-2`}><option value="">Escolha a macro…</option>{macros.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>}
        {entao === "reforcos" && (
          <>
            <input value={busca} onChange={(e) => { setBusca(e.target.value); setMonstroId(""); }} placeholder="Buscar monstro (ex.: goblin)" aria-label="Buscar monstro" className={c} />
            <input value={qtd} onChange={(e) => setQtd(e.target.value)} placeholder="Qtd" aria-label="Quantidade" className={c} />
            {achados.length > 0 && !monstroId && <ul className="col-span-2 space-y-1">{achados.map((m) => <li key={m.id}><button type="button" onClick={() => { setMonstroId(m.id); setBusca(m.nome); }} className="w-full rounded border border-border px-2 py-1 text-left text-xs hover:border-accent-hover">{m.nome} · ND {m.nd}</button></li>)}</ul>}
          </>
        )}
        <label className="col-span-2 flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={umaVez} onChange={(e) => setUmaVez(e.target.checked)} /> Disparar só uma vez (depois fica desativado)</label>
        <button disabled={limite} onClick={salvar} className="col-span-2 rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-white hover:bg-accent-strong disabled:opacity-50">{inicial ? "Salvar alterações" : "Salvar gatilho"}</button>
        {inicial && <button type="button" onClick={aoCancelar} className={`${botao} col-span-2 justify-center`}>Cancelar edição</button>}
      </div>
    </details>
  );
}
