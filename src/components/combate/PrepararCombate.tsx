"use client";

import { useEffect, useMemo, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { Save, Swords, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { db } from "@/lib/firebase";
import { criarCombate, type NovoCombatente } from "@/lib/combate/combates";
import { excluirEncontro, salvarEncontro, useEncontros } from "@/lib/combate/encontros";
import { COLUNAS_MAX, COLUNAS_MIN, gradeParaImagem } from "@/lib/combate/mapa";
import { GRADE_PADRAO, MAX_COMBATENTES, type GradeCombate, type TipoCombatente } from "@/lib/combate/tipos";
import { carregarCena } from "@/lib/cena/cenas";
import { useFichas } from "@/lib/fichas";
import { useMapasMestre } from "@/lib/mapas";
import type { Mesa } from "@/lib/mesas";
import { ROTULO_DIFICULDADE, avaliarEncontro } from "@/lib/regras/dnd5e/encontro";
import { deslocamentoEmMetros, tamanhoEmCelulas } from "@/lib/regras/dnd5e/grade";
import { iniciativaDoMonstro, pvDoMonstro, type Monstro } from "@/lib/regras/dnd5e/monstros";
import Dialog from "../ui/Dialog";
import { toast } from "../ui/Toasts";
import { campo } from "../telas/Titulo";
import BuscaMonstros, { EtiquetaDificuldade, dificuldadeSozinho } from "./BuscaMonstros";
import MapaCombate from "./MapaCombate";
import { useMonstros } from "./useMonstros";

type Entrada = { chave: string; nome: string; tipo: TipoCombatente; qtd: number; pv: string; ca: string; bonus: string; monstroId?: string };
const LIMITE_IMAGEM = 950_000; // o combate é um documento do Firestore (limite de 1 MB)
const MANUAL = "__manual__";
const COR_DIFICULDADE = { trivial: "text-muted", facil: "text-ok", media: "text-gold", dificil: "text-warn", mortal: "text-danger" } as const;

/** Imagem → proporção (para calcular as linhas da grade). */
const medir = (src: string) => new Promise<{ w: number; h: number }>((ok) => {
  const i = new Image();
  i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight });
  i.onerror = () => ok({ w: 0, h: 0 });
  i.src = src;
});

/** Preparo do combate (mestre): mapa, jogadores, inimigos (bestiário, fichas ou avulsos), dificuldade e encontros salvos. */
export default function PrepararCombate({ mesa, aoFechar, aoCriado }: { mesa: Mesa; aoFechar: () => void; aoCriado: () => void }) {
  const { user } = useAuth();
  const { mapas } = useMapasMestre(mesa.id, true);
  const { fichas } = useFichas(mesa.id, user?.uid ?? "", true, true);
  const { lista: bestiario, carregado: bestiarioOk } = useMonstros(mesa.id);
  const { encontros } = useEncontros(mesa.id, true);
  const candidatas = useMemo(() => fichas.filter((f) => f.categoria === "inimigo" || f.categoria === "npc" || f.categoria === "importante"), [fichas]);
  const porId = useMemo(() => new Map(bestiario.map((m) => [m.id, m])), [bestiario]);

  const jogadores = mesa.jogadores.filter((j) => j.uid);
  const [fora, setFora] = useState<string[]>([]); // uids que NÃO participam
  const [mapaId, setMapaId] = useState("");
  const [colunas, setColunas] = useState(24);
  const [desloc, setDesloc] = useState({ x: 0, y: 0 });
  const [medidas, setMedidas] = useState<{ w: number; h: number } | null>(null);
  const [gradeCena, setGradeCena] = useState<GradeCombate | null>(null);
  const [entradas, setEntradas] = useState<Entrada[]>([]);
  const [pvModo, setPvModo] = useState<"media" | "rolagem">("media");
  const [nomeEncontro, setNomeEncontro] = useState("");
  const [niveis, setNiveis] = useState<Record<string, number>>({});
  const [ocupado, setOcupado] = useState(false);

  const mapa = mapas.find((m) => m.id === mapaId);
  useEffect(() => {
    let vivo = true;
    // o mapa escolhido define a proporção e, se for uma cena em grade quadrada, a grade dela
    const t = setTimeout(async () => {
      if (!mapa) { if (vivo) { setMedidas(null); setGradeCena(null); } return; }
      const [m, cena] = await Promise.all([medir(mapa.imagem), mapa.cenaId ? carregarCena(mesa.id, mapa.cenaId).catch(() => null) : Promise.resolve(null)]);
      if (!vivo) return;
      setMedidas(m);
      setGradeCena(cena?.modo === "grid" && cena.grid && cena.grid.tipo === "quadrado" ? { colunas: cena.grid.colunas, linhas: cena.grid.linhas } : null);
    }, 0);
    return () => { vivo = false; clearTimeout(t); };
  }, [mapa, mesa.id]);

  // nível de cada jogador (a ficha D&D é lida só pelo mestre), para calcular a dificuldade contra o grupo real
  useEffect(() => {
    let vivo = true;
    for (const j of jogadores) {
      getDoc(doc(db, "mesas", mesa.id, "personagens", j.uid!)).then((s) => { if (vivo) setNiveis((n) => ({ ...n, [j.uid!]: Number((s.data() as { nivel?: number } | undefined)?.nivel) || 1 })); }).catch(() => {});
    }
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesa.id, jogadores.length]);

  const grade: GradeCombate = !mapa ? GRADE_PADRAO : gradeCena ?? { ...gradeParaImagem(colunas, medidas?.w ?? 0, medidas?.h ?? 0), ...(desloc.x || desloc.y ? { desloc } : {}) };
  const participantes = jogadores.filter((j) => !fora.includes(j.uid!));
  const total = participantes.length + entradas.reduce((s, e) => s + e.qtd, 0);

  // dificuldade: só os monstros do bestiário têm XP conhecido
  const xps = entradas.flatMap((e) => { const m = e.monstroId ? porId.get(e.monstroId) : undefined; return m ? Array<number>(e.qtd).fill(m.xp) : []; });
  const semXp = entradas.filter((e) => !e.monstroId).reduce((s, e) => s + e.qtd, 0);
  const niveisDoGrupo = participantes.map((j) => niveis[j.uid!] ?? 1);
  const avaliacao = avaliarEncontro(xps, niveisDoGrupo);

  function adicionarMonstro(m: Monstro) {
    setEntradas((l) => {
      const igual = l.find((e) => e.monstroId === m.id);
      if (igual) return l.map((e) => (e === igual ? { ...e, qtd: Math.min(20, e.qtd + 1) } : e));
      return [...l, { chave: crypto.randomUUID(), nome: m.nome, tipo: "monstro", qtd: 1, pv: String(m.pv), ca: String(m.ca), bonus: String(iniciativaDoMonstro(m)), monstroId: m.id }];
    });
  }
  function adicionarFicha(fichaId: string) {
    const f = candidatas.find((x) => x.id === fichaId);
    setEntradas((l) => [...l, { chave: crypto.randomUUID(), nome: f?.nome ?? "", tipo: !f ? "monstro" : f.categoria === "inimigo" ? "monstro" : "npc", qtd: 1, pv: "", ca: "", bonus: "" }]);
  }
  const editar = (chave: string, patch: Partial<Entrada>) => setEntradas((l) => l.map((e) => (e.chave === chave ? { ...e, ...patch } : e)));

  function carregarEncontro(id: string) {
    const enc = encontros.find((e) => e.id === id);
    if (!enc) return;
    setEntradas(enc.itens.flatMap((i) => { const m = porId.get(i.monstroId); return m ? [{ chave: crypto.randomUUID(), nome: m.nome, tipo: "monstro" as const, qtd: i.qtd, pv: String(m.pv), ca: String(m.ca), bonus: String(iniciativaDoMonstro(m)), monstroId: m.id }] : []; }));
    setNomeEncontro(enc.nome);
  }
  async function guardarEncontro() {
    const itens = entradas.filter((e) => e.monstroId).map((e) => ({ monstroId: e.monstroId!, qtd: e.qtd }));
    if (!itens.length) return toast("Adicione monstros do bestiário para salvar o encontro.", "erro");
    try { await salvarEncontro(mesa.id, { nome: nomeEncontro, itens, notas: "" }); toast("Encontro salvo."); } catch { toast("Não foi possível salvar o encontro.", "erro"); }
  }

  async function iniciar() {
    if (total > MAX_COMBATENTES) return toast(`No máximo ${MAX_COMBATENTES} combatentes.`, "erro");
    if (mapa && mapa.imagem.length > LIMITE_IMAGEM) return toast("A imagem deste mapa é grande demais para o combate. Reduza-a em Mapas.", "erro");
    setOcupado(true);
    const iniciais: NovoCombatente[] = participantes.map((j) => ({ tipo: "jogador", nome: j.personagem || j.nome || "Jogador", uid: j.uid, iniciativa: null, desempate: 0 }));
    for (const e of entradas) {
      const nome = e.nome.trim();
      if (!nome) continue;
      const m = e.monstroId ? porId.get(e.monstroId) : undefined;
      for (let i = 0; i < e.qtd; i++) {
        const pvMax = m ? pvDoMonstro(m, pvModo) : Math.max(0, Math.trunc(Number(e.pv)) || 0); // cada criatura rola os próprios PV
        iniciais.push({ tipo: e.tipo, nome: e.qtd > 1 ? `${nome} ${i + 1}` : nome, monstroId: e.monstroId, ...(m ? { tam: tamanhoEmCelulas(m.tamanho), velocidade: deslocamentoEmMetros(m.deslocamento) } : {}), iniciativa: null, desempate: Math.trunc(Number(e.bonus)) || 0, segredo: { pvAtual: pvMax, pvMax, ca: Math.trunc(Number(e.ca)) || 10 } });
      }
    }
    try {
      await criarCombate(mesa.id, iniciais, { grade, mapa: mapa ? { mapaId: mapa.id, nome: mapa.nome, imagem: mapa.imagem } : undefined });
      toast("Combate criado. Os jogadores foram levados para a tela de combate.");
      aoCriado();
    } catch {
      toast("Não foi possível criar o combate.", "erro");
      setOcupado(false);
    }
  }

  const titulo = "text-xs font-semibold uppercase tracking-[0.2em] text-gold";
  return (
    <Dialog titulo="Preparar combate" onClose={aoFechar} largura="max-w-3xl">
      <div className="space-y-5 text-sm">
        <section className="space-y-2">
          <h3 className={titulo}>Mapa</h3>
          <select value={mapaId} onChange={(e) => setMapaId(e.target.value)} aria-label="Mapa do combate" className={campo}>
            <option value="">Sem mapa (grade vazia {GRADE_PADRAO.colunas}×{GRADE_PADRAO.linhas})</option>
            {mapas.map((m) => <option key={m.id} value={m.id}>{m.nome}{m.origem === "cena" ? " (cena)" : ""}</option>)}
          </select>
          {mapa && (
            gradeCena ? (
              <p className="text-xs text-muted">Usando a grade da cena: {gradeCena.colunas}×{gradeCena.linhas} células.</p>
            ) : (
              <label className="flex flex-wrap items-center gap-2 text-xs text-muted">
                Células na largura
                <input type="number" min={COLUNAS_MIN} max={COLUNAS_MAX} value={colunas} onChange={(e) => setColunas(Number(e.target.value))} className={`${campo} w-20`} />
                → grade {grade.colunas}×{grade.linhas} (células quadradas).
              </label>
            )
          )}
          {mapa && !gradeCena && (
            <div className="space-y-2 rounded-xl border border-border p-3">
              <p className="text-xs text-muted">Calibração: ajuste as células para a grade casar com o desenho do mapa, e o deslocamento até as linhas coincidirem.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {(["x", "y"] as const).map((eixo) => (
                  <label key={eixo} className="flex items-center gap-2 text-xs text-muted">
                    {eixo === "x" ? "Deslocar →" : "Deslocar ↓"}
                    <input type="range" min={0} max={0.95} step={0.05} value={desloc[eixo]} onChange={(e) => setDesloc((d) => ({ ...d, [eixo]: Number(e.target.value) }))} aria-label={eixo === "x" ? "Deslocamento horizontal da grade" : "Deslocamento vertical da grade"} className="min-w-0 flex-1" />
                    <span className="w-9 text-right">{Math.round(desloc[eixo] * 100)}%</span>
                  </label>
                ))}
              </div>
              <MapaCombate fixo imagem={mapa.imagem} grade={grade} combatentes={[]} turnoId={null} selecionadoId={null} aoSelecionar={() => {}} podeMover={() => false} aoMover={() => {}} />
            </div>
          )}
          {mapas.length === 0 && <p className="text-xs text-muted">Nenhum mapa cadastrado. Envie um em Mapas para usá-lo aqui.</p>}
        </section>

        <section className="space-y-2">
          <h3 className={titulo}>Jogadores</h3>
          {jogadores.length === 0 ? <p className="text-xs text-muted">Nenhum jogador assumiu um personagem ainda.</p> : (
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {jogadores.map((j) => (
                <li key={j.id}>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2">
                    <input type="checkbox" checked={!fora.includes(j.uid!)} onChange={(e) => setFora((f) => (e.target.checked ? f.filter((x) => x !== j.uid) : [...f, j.uid!]))} />
                    <span className="min-w-0 flex-1 truncate">{j.personagem || j.nome}</span>
                    <span className="text-xs text-muted">nv. {niveis[j.uid!] ?? "…"}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3">
          <h3 className={titulo}>Inimigos e NPCs</h3>
          <details className="rounded-xl border border-border p-3" open>
            <summary className="cursor-pointer text-sm font-medium">Bestiário (Manual dos Monstros)</summary>
            <div className="mt-3"><BuscaMonstros lista={bestiario} carregado={bestiarioOk} aoEscolher={adicionarMonstro} acaoRotulo="Adicionar" niveis={niveisDoGrupo} /></div>
          </details>
          <select value="" onChange={(e) => { if (e.target.value) adicionarFicha(e.target.value === MANUAL ? "" : e.target.value); }} aria-label="Adicionar das fichas ou avulso" className={campo}>
            <option value="">+ Das minhas fichas ou avulso…</option>
            <option value={MANUAL}>Avulso (digitar nome)</option>
            {candidatas.map((f) => <option key={f.id} value={f.id}>{f.nome} ({f.categoria === "inimigo" ? "inimigo" : "NPC"})</option>)}
          </select>
          {entradas.length > 0 && (
            <ul className="space-y-2">
              {entradas.map((e) => {
                const m = e.monstroId ? porId.get(e.monstroId) : undefined;
                return (
                  <li key={e.chave} className="grid grid-cols-[1fr_auto] gap-2 rounded-lg border border-border p-2">
                    <input value={e.nome} onChange={(x) => editar(e.chave, { nome: x.target.value })} placeholder="Nome" aria-label="Nome" className={campo} />
                    <button onClick={() => setEntradas((l) => l.filter((x) => x.chave !== e.chave))} aria-label={`Remover ${e.nome || "combatente"}`} className="px-2 text-muted hover:text-danger"><Trash2 size={15} /></button>
                    <div className="col-span-2 grid grid-cols-5 gap-2">
                      <select value={e.tipo} onChange={(x) => editar(e.chave, { tipo: x.target.value as TipoCombatente })} aria-label="Tipo" className={`${campo} col-span-2`}>
                        <option value="monstro">Monstro</option><option value="npc">NPC</option><option value="aliado">Aliado</option><option value="objeto">Objeto</option>
                      </select>
                      <input type="number" min={1} max={20} value={e.qtd} onChange={(x) => editar(e.chave, { qtd: Math.min(20, Math.max(1, Math.trunc(Number(x.target.value)) || 1)) })} aria-label="Quantidade" placeholder="Qtd" className={campo} />
                      {m ? (
                        <p className="col-span-2 flex items-center gap-2 self-center text-xs text-muted">ND {m.nd} · PV {m.pv} · CA {m.ca}{niveisDoGrupo.length > 0 && <EtiquetaDificuldade d={dificuldadeSozinho(m.xp, niveisDoGrupo)} />}</p>
                      ) : (
                        <>
                          <input type="number" min={0} value={e.pv} onChange={(x) => editar(e.chave, { pv: x.target.value })} aria-label="PV máximo" placeholder="PV" className={campo} />
                          <input type="number" min={0} value={e.ca} onChange={(x) => editar(e.chave, { ca: x.target.value })} aria-label="CA" placeholder="CA" className={campo} />
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {entradas.some((e) => e.monstroId) && (
            <label className="flex flex-wrap items-center gap-2 text-xs text-muted">
              PV dos monstros do bestiário:
              <select value={pvModo} onChange={(e) => setPvModo(e.target.value as "media" | "rolagem")} aria-label="Como definir os PV" className={`${campo} w-auto`}>
                <option value="media">pela média do livro</option><option value="rolagem">rolando o dado de vida (cada um)</option>
              </select>
            </label>
          )}
        </section>

        <section className="space-y-2 rounded-xl border border-border bg-card-2 p-3" aria-label="Dificuldade do encontro">
          <h3 className={titulo}>Dificuldade</h3>
          {xps.length === 0 ? <p className="text-xs text-muted">Adicione monstros do bestiário para ver a dificuldade contra o seu grupo.</p> : (
            <>
              <p>
                <strong className={`text-lg ${COR_DIFICULDADE[avaliacao.dificuldade]}`}>{ROTULO_DIFICULDADE[avaliacao.dificuldade]}</strong>
                <span className="ml-2 text-xs text-muted">{avaliacao.xpBruto} XP × {avaliacao.multiplicador} = {avaliacao.xpAjustado} XP ajustado · {avaliacao.xpPorPersonagem} XP por personagem</span>
              </p>
              <p className="text-xs text-muted">Limiares do grupo ({participantes.length}): fácil {avaliacao.limiares.facil} · média {avaliacao.limiares.media} · difícil {avaliacao.limiares.dificil} · mortal {avaliacao.limiares.mortal}.{semXp > 0 && ` ${semXp} combatente(s) avulso(s) não entram na conta.`}</p>
            </>
          )}
        </section>

        <section className="space-y-2">
          <h3 className={titulo}>Encontros salvos</h3>
          <div className="flex flex-wrap gap-2">
            <select value="" onChange={(e) => carregarEncontro(e.target.value)} aria-label="Carregar encontro salvo" className={`${campo} min-w-0 flex-1`}>
              <option value="">{encontros.length ? "Carregar um encontro salvo…" : "Nenhum encontro salvo ainda"}</option>
              {encontros.map((e) => <option key={e.id} value={e.id}>{e.nome} ({e.itens.reduce((s, i) => s + i.qtd, 0)})</option>)}
            </select>
            <input value={nomeEncontro} onChange={(e) => setNomeEncontro(e.target.value)} placeholder="Nome do encontro" aria-label="Nome do encontro" className={`${campo} w-44`} />
            <button onClick={guardarEncontro} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 hover:border-accent-hover"><Save size={14} /> Salvar</button>
          </div>
          {encontros.length > 0 && (
            <ul className="flex flex-wrap gap-1.5 text-xs">
              {encontros.map((e) => (
                <li key={e.id} className="flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5">
                  {e.nome}<button onClick={() => excluirEncontro(mesa.id, e.id)} aria-label={`Excluir encontro ${e.nome}`} className="text-muted hover:text-danger"><Trash2 size={11} /></button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <span className="text-xs text-muted">{total} combatente(s){total > MAX_COMBATENTES && <strong className="ml-1 text-danger">acima do limite de {MAX_COMBATENTES}</strong>}</span>
          <span className="flex gap-2">
            <button onClick={aoFechar} className="rounded-lg px-4 py-2 text-muted hover:text-foreground">Cancelar</button>
            <button onClick={iniciar} disabled={ocupado || total > MAX_COMBATENTES} className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 font-semibold text-white hover:bg-accent-strong disabled:opacity-60"><Swords size={15} /> {ocupado ? "Criando…" : "Iniciar combate"}</button>
          </span>
        </div>
      </div>
    </Dialog>
  );
}
