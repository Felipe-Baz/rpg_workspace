"use client";

import { useEffect, useMemo, useState } from "react";
import { Dices, Flag, Plus, Trash2 } from "lucide-react";
import { atualizarEstadoDaFicha } from "@/lib/fichaPersonagem";
import { encerrarCombate, removerZona, useEventos } from "@/lib/combate/combates";
import { entregarAoPersonagem, guardarNoBau } from "@/lib/combate/recompensas";
import type { Combate, Combatente, Zona } from "@/lib/combate/tipos";
import type { Item } from "@/lib/dnd5e";
import { carregarCatalogoPhb } from "@/lib/regras/dnd5e/catalogo";
import type { ItemCat } from "@/lib/regras/dnd5e/catalogo";
import type { Monstro } from "@/lib/regras/dnd5e/monstros";
import { MOEDAS, ROTULO_MOEDA, dividirMoedas, dividirXp, moedasVazias, resumirCombate, rolarMonte, rolarTesouroIndividual, somarMoedas, temMoedas, textoDoResumo, type Moedas } from "@/lib/regras/dnd5e/recompensas";
import { usePersistido } from "@/lib/persistido";
import type { Mesa } from "@/lib/mesas";
import Dialog from "../ui/Dialog";
import { toast } from "../ui/Toasts";
import { campo } from "../telas/Titulo";

const titulo = "text-xs font-semibold uppercase tracking-[0.2em] text-gold";
const botao = "inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm hover:border-accent-hover disabled:opacity-50";
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
type ItemLoot = { chave: string; item: Item; destino: string }; // destino: "bau" ou o uid de um jogador

const agora = () => Date.now();
const novoItem = (i: Partial<Item> & { nome: string }): ItemLoot => ({ chave: crypto.randomUUID(), destino: "bau", item: { id: crypto.randomUUID(), quantidade: 1, peso: 0, equipado: false, descricao: "", ...i } });

/**
 * Encerramento do combate (mestre): resumo, XP dos derrotados dividido entre os presentes, tesouro (sorteio por ND do Guia do
 * Mestre, moedas e itens à mão, itens do catálogo), distribuição (cada personagem ou o baú do grupo), limpeza (zonas e, se
 * quiser, condições) e o resumo nas notas da sessão. Tudo isto fica só com o mestre até ele entregar.
 */
export default function EncerrarCombate({ mesa, combate, combatentes, zonas, porId, aoFechar, aoConcluido }: {
  mesa: Mesa;
  combate: Combate;
  combatentes: Combatente[];
  zonas: Zona[];
  porId: Map<string, Monstro>;
  aoFechar: () => void;
  aoConcluido: () => void;
}) {
  const eventos = useEventos(mesa.id, combate.id, true);
  const [notas, setNotas] = usePersistido<string>(`notas-sessao:${mesa.id}`, "");
  const jogadores = combatentes.filter((c) => c.tipo === "jogador" && c.uid);
  const derrotados = combatentes.filter((c) => c.derrotado && c.tipo !== "jogador" && c.tipo !== "aliado");
  const monstrosDerrotados = derrotados.map((c) => ({ c, m: c.monstroId ? porId.get(c.monstroId) : undefined }));
  const xpDosDerrotados = monstrosDerrotados.reduce((s, x) => s + (x.m?.xp ?? 0), 0);

  // ---- XP ----
  const [presentes, setPresentes] = useState<Record<string, { on: boolean; peso: number }>>({});
  const [xpExtra, setXpExtra] = useState("0");
  const presente = (id: string) => presentes[id] ?? { on: true, peso: 1 };
  const participantes = jogadores.filter((j) => presente(j.id).on).map((j) => ({ id: j.uid!, peso: Math.max(0, presente(j.id).peso) }));
  const xpTotal = Math.max(0, xpDosDerrotados + (Math.trunc(Number(xpExtra)) || 0));
  const xpPor = dividirXp(xpTotal, participantes);

  // ---- tesouro ----
  const [moedas, setMoedas] = useState<Moedas>(moedasVazias());
  const [sorteios, setSorteios] = useState<string[]>([]);
  const [moedasDestino, setMoedasDestino] = useState<"dividir" | "bau">("dividir");
  const [itens, setItens] = useState<ItemLoot[]>([]);
  const [catalogo, setCatalogo] = useState<ItemCat[]>([]);
  useEffect(() => { let vivo = true; carregarCatalogoPhb().then((c) => vivo && setCatalogo(c.equipamento())).catch(() => {}); return () => { vivo = false; }; }, []);
  const [busca, setBusca] = useState("");
  const achados = useMemo(() => (busca.trim().length < 2 ? [] : catalogo.filter((i) => semAcento(i.nome).includes(semAcento(busca))).slice(0, 8)), [catalogo, busca]);
  const [livre, setLivre] = useState({ nome: "", qtd: "1", peso: "0", desc: "" });

  function sortearIndividual() {
    const rolagens = monstrosDerrotados.filter((x) => x.m).map((x) => ({ nome: x.c.nome, r: rolarTesouroIndividual(x.m!.ndNum) }));
    if (!rolagens.length) return toast("Nenhum derrotado do bestiário para sortear o tesouro.", "erro");
    setMoedas((m) => rolagens.reduce((a, x) => somarMoedas(a, x.r.moedas), m));
    setSorteios((s) => [...s, ...rolagens.map((x) => `${x.nome}: ${x.r.texto}`)]);
  }
  function sortearMonte() {
    const nd = Math.max(0, ...monstrosDerrotados.map((x) => x.m?.ndNum ?? 0));
    const r = rolarMonte(nd);
    setMoedas((m) => somarMoedas(m, r.moedas));
    setSorteios((s) => [...s, `Monte (ND ${nd}): ${r.texto}. Gemas, arte e itens mágicos: acrescente à mão.`]);
  }

  // ---- encerramento ----
  const [limparZonas, setLimparZonas] = useState(true);
  const [limparCondicoes, setLimparCondicoes] = useState(false);
  const [salvarNota, setSalvarNota] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  // 1 = resumo e confirmação rápida; 2 = recompensas (opcional)
  const [etapa, setEtapa] = useState<1 | 2>(1);

  async function concluir(comRecompensas: boolean) {
    setOcupado(true);
    const avisos: string[] = [];
    try {
      const resumo = resumirCombate({ rodadas: combate.rodada, derrotados: derrotados.map((c) => c.nome), eventos, xp: comRecompensas ? xpTotal : 0 });
      let xpTexto = "";
      let moedasTexto = "";
      if (comRecompensas) {
        // XP
        for (const p of participantes) {
          const r = await entregarAoPersonagem(mesa.id, p.id, { xp: xpPor[p.id] });
          if (r.subiuDeNivel) avisos.push(`${r.nome || "Um personagem"} já tem XP para subir de nível.`);
        }
        xpTexto = participantes.length ? `${Object.values(xpPor).join("/")} por personagem` : "";
        // moedas
        if (temMoedas(moedas)) {
          if (moedasDestino === "dividir" && participantes.length) {
            const partes = dividirMoedas(moedas, participantes.length);
            for (let i = 0; i < participantes.length; i++) await entregarAoPersonagem(mesa.id, participantes[i].id, { moedas: partes[i] });
          } else await guardarNoBau(mesa.id, { moedas });
          moedasTexto = MOEDAS.filter((k) => moedas[k] > 0).map((k) => `${moedas[k]} ${k.toUpperCase()}`).join(", ") + (moedasDestino === "dividir" ? " (divididas)" : " (no baú)");
        }
        // itens
        const noBau = itens.filter((x) => x.destino === "bau").map((x) => x.item);
        if (noBau.length) await guardarNoBau(mesa.id, { itens: noBau });
        for (const x of itens.filter((i) => i.destino !== "bau")) {
          const r = await entregarAoPersonagem(mesa.id, x.destino, { itens: [x.item] });
          if (r.excedeuCarga) avisos.push(`${r.nome || "Um personagem"} passou da capacidade de carga (${r.peso} de ${r.capacidade} kg).`);
        }
        if (itens.length) moedasTexto += `${moedasTexto ? "; " : ""}itens: ${itens.map((x) => x.item.nome).join(", ")}`;
      }
      // limpeza
      if (limparZonas) await Promise.all(zonas.map((z) => removerZona(mesa.id, combate.id, z.id).catch(() => {})));
      if (limparCondicoes) await Promise.all(jogadores.map((j) => atualizarEstadoDaFicha(mesa.id, j.uid!, { condicoes: [], concentracao: undefined }).catch(() => {})));
      const texto = textoDoResumo(resumo, { xpPorJogador: xpTexto, moedas: moedasTexto });
      if (salvarNota) setNotas(`${notas.trim() ? `${notas.trim()}\n\n` : ""}${texto}`);
      await encerrarCombate(mesa.id, combate.id, { ...resumo, texto, encerradoEm: agora() });
      avisos.forEach((a) => toast(a, "info"));
      toast("Combate encerrado.");
      aoConcluido();
    } catch (e) {
      console.error(e);
      toast("Algo falhou ao encerrar. Confira as fichas e tente de novo.", "erro");
      setOcupado(false);
    }
  }

  const resumoAtual = resumirCombate({ rodadas: combate.rodada, derrotados: derrotados.map((c) => c.nome), eventos, xp: xpTotal });

  return (
    <Dialog titulo={etapa === 1 ? "Encerrar combate" : "Recompensas do combate"} onClose={aoFechar} largura="max-w-3xl">
      <div className="space-y-5 text-sm">
        {etapa === 1 && <section className="space-y-1.5">
          <h3 className={titulo}>Resumo</h3>
          <p>{resumoAtual.rodadas} rodada(s) · dano causado <strong>{resumoAtual.danoCausado}</strong> · dano sofrido <strong>{resumoAtual.danoSofrido}</strong></p>
          {monstrosDerrotados.length === 0 ? <p className="text-xs text-muted">Nenhum inimigo marcado como derrotado.</p> : (
            <ul className="flex flex-wrap gap-1.5 text-xs">
              {monstrosDerrotados.map(({ c, m }) => <li key={c.id} className="rounded-full border border-border px-2.5 py-0.5">{c.nome}{m ? ` · ND ${m.nd} · ${m.xp} XP` : " · sem XP (fora do bestiário)"}</li>)}
            </ul>
          )}
        </section>}

        {etapa === 2 && <>
        <section className="space-y-2">
          <h3 className={titulo}>XP</h3>
          <p>Derrotados: <strong>{xpDosDerrotados}</strong> XP{" "}
            <label className="ml-2 text-xs text-muted">ajuste/XP avulso <input type="number" value={xpExtra} onChange={(e) => setXpExtra(e.target.value)} aria-label="XP extra" className={`${campo} ml-1 w-24 inline-block`} /></label>
            <span className="ml-2">= <strong className="text-gold">{xpTotal}</strong></span></p>
          {jogadores.length === 0 ? <p className="text-xs text-muted">Nenhum jogador neste combate.</p> : (
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {jogadores.map((j) => (
                <li key={j.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5">
                  <input type="checkbox" checked={presente(j.id).on} onChange={(e) => setPresentes((p) => ({ ...p, [j.id]: { ...presente(j.id), on: e.target.checked } }))} aria-label={`${j.nome} presente`} />
                  <span className="min-w-0 flex-1 truncate">{j.nome}</span>
                  <label className="text-xs text-muted">peso <input type="number" min={0} step={0.5} value={presente(j.id).peso} onChange={(e) => setPresentes((p) => ({ ...p, [j.id]: { ...presente(j.id), peso: Number(e.target.value) } }))} aria-label={`Peso de ${j.nome}`} className={`${campo} w-14 inline-block`} /></label>
                  <strong className="w-14 text-right text-gold">{presente(j.id).on ? (xpPor[j.uid!] ?? 0) : 0}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-2">
          <h3 className={titulo}>Tesouro (só você vê até entregar)</h3>
          <div className="flex flex-wrap gap-2">
            <button className={botao} onClick={sortearIndividual}><Dices size={14} /> Tesouro individual de cada derrotado</button>
            <button className={botao} onClick={sortearMonte}><Dices size={14} /> Monte de tesouro (ND mais alto)</button>
          </div>
          {sorteios.length > 0 && <ul className="space-y-0.5 text-xs text-muted">{sorteios.map((s, i) => <li key={i}>{s}</li>)}</ul>}
          <div className="grid grid-cols-5 gap-2">
            {MOEDAS.map((k) => (
              <label key={k} className="text-xs text-muted">{ROTULO_MOEDA[k].split(" ")[0]}
                <input type="number" min={0} value={moedas[k]} onChange={(e) => setMoedas((m) => ({ ...m, [k]: Math.max(0, Math.trunc(Number(e.target.value)) || 0) }))} aria-label={ROTULO_MOEDA[k]} className={`${campo} mt-0.5`} />
              </label>
            ))}
          </div>
          {temMoedas(moedas) && (
            <label className="flex items-center gap-2 text-xs text-muted">Moedas:
              <select value={moedasDestino} onChange={(e) => setMoedasDestino(e.target.value as "dividir" | "bau")} aria-label="Destino das moedas" className={`${campo} w-auto`}>
                <option value="dividir">dividir entre os presentes</option><option value="bau">guardar no baú do grupo</option>
              </select>
            </label>
          )}

          <div className="rounded-xl border border-border p-3">
            <p className="mb-2 text-xs text-muted">Itens (do catálogo de equipamento ou livres, como itens mágicos):</p>
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar no catálogo (ex.: espada, poção)…" aria-label="Buscar item no catálogo" className={campo} />
            {achados.length > 0 && (
              <ul className="mt-1.5 space-y-1">
                {achados.map((i) => (
                  <li key={i.id} className="flex items-center gap-2 rounded-md border border-border px-2 py-1 text-xs">
                    <span className="min-w-0 flex-1 truncate">{i.nome}</span>
                    <button className="rounded border border-border px-2 py-0.5 hover:border-accent-hover" onClick={() => { setItens((l) => [...l, novoItem({ nome: i.nome, peso: "peso" in i ? i.peso : 0, catalogoId: i.id })]); setBusca(""); }}><Plus size={11} /></button>
                  </li>
                ))}
              </ul>
            )}
            <form className="mt-2 grid grid-cols-[1fr_4rem_4rem_auto] gap-2" onSubmit={(e) => { e.preventDefault(); if (!livre.nome.trim()) return; setItens((l) => [...l, novoItem({ nome: livre.nome.trim(), quantidade: Math.max(1, Math.trunc(Number(livre.qtd)) || 1), peso: Math.max(0, Number(livre.peso.replace(",", ".")) || 0), descricao: livre.desc })]); setLivre({ nome: "", qtd: "1", peso: "0", desc: "" }); }}>
              <input value={livre.nome} onChange={(e) => setLivre({ ...livre, nome: e.target.value })} placeholder="Item livre (ex.: Espada +1, raro)" aria-label="Nome do item livre" className={campo} />
              <input value={livre.qtd} onChange={(e) => setLivre({ ...livre, qtd: e.target.value })} aria-label="Quantidade" placeholder="Qtd" className={campo} />
              <input value={livre.peso} onChange={(e) => setLivre({ ...livre, peso: e.target.value })} aria-label="Peso em kg" placeholder="kg" className={campo} />
              <button className={botao} aria-label="Adicionar item livre"><Plus size={14} /></button>
            </form>
            {itens.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {itens.map((x) => (
                  <li key={x.chave} className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-2.5 py-1.5">
                    <span className="min-w-0 flex-1 truncate">{x.item.nome}{x.item.quantidade > 1 ? ` ×${x.item.quantidade}` : ""}</span>
                    <select value={x.destino} onChange={(e) => setItens((l) => l.map((y) => (y.chave === x.chave ? { ...y, destino: e.target.value } : y)))} aria-label={`Destino de ${x.item.nome}`} className="rounded-md border border-border bg-background px-1.5 py-1 text-xs">
                      <option value="bau">Baú do grupo</option>{jogadores.map((j) => <option key={j.id} value={j.uid}>{j.nome}</option>)}
                    </select>
                    <button onClick={() => setItens((l) => l.filter((y) => y.chave !== x.chave))} aria-label={`Remover ${x.item.nome}`} className="text-muted hover:text-danger"><Trash2 size={14} /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="text-xs text-muted">Os sorteios usam as tabelas de tesouro por ND (individual e monte, só moedas); gemas, obras de arte e itens mágicos dos montes você acrescenta acima.</p>
        </section>
        </>}

        {etapa === 1 && <section className="space-y-2">
          <h3 className={titulo}>Ao encerrar</h3>
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={limparZonas} onChange={(e) => setLimparZonas(e.target.checked)} /><span>Remover as zonas do mapa ({zonas.length})<span className="block text-xs text-muted">Névoa, fogo e outras áreas deixam de aparecer. Recomendado.</span></span></label>
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={limparCondicoes} onChange={(e) => setLimparCondicoes(e.target.checked)} /><span>Limpar condições e concentração dos jogadores<span className="block text-xs text-muted">Altera as fichas. Deixe desligado se alguma condição deve durar além do combate.</span></span></label>
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={salvarNota} onChange={(e) => setSalvarNota(e.target.checked)} /><span>Guardar o resumo nas notas rápidas da sessão<span className="block text-xs text-muted">Rodadas, dano e derrotados ficam anotados para o próximo encontro. Recomendado.</span></span></label>
          <p className="text-xs text-muted">Depois do combate, considere um descanso curto (dados de vida) ou longo.</p>
        </section>}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
          {etapa === 1 ? (
            <>
              <button onClick={aoFechar} className="rounded-lg px-4 py-2 text-muted hover:text-foreground">Voltar ao combate</button>
              <button onClick={() => setEtapa(2)} disabled={ocupado} className={botao}>Adicionar recompensas</button>
              <button onClick={() => concluir(false)} disabled={ocupado} className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 font-semibold text-white hover:bg-accent-strong disabled:opacity-60"><Flag size={15} /> {ocupado ? "Encerrando…" : "Encerrar"}</button>
            </>
          ) : (
            <>
              <button onClick={() => setEtapa(1)} disabled={ocupado} className="rounded-lg px-4 py-2 text-muted hover:text-foreground">Voltar ao resumo</button>
              <button onClick={() => concluir(true)} disabled={ocupado} className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 font-semibold text-white hover:bg-accent-strong disabled:opacity-60"><Flag size={15} /> {ocupado ? "Encerrando…" : "Entregar e encerrar"}</button>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
