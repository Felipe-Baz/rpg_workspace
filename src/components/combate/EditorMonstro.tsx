"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { normalizarMonstro, TAMANHOS } from "@/lib/regras/dnd5e/monstroPersonalizado";
import { XP_POR_ND } from "@/lib/regras/dnd5e/encontro";
import { type AtaqueMonstro, type Habilidade, type Monstro } from "@/lib/regras/dnd5e/monstros";
import Dialog from "../ui/Dialog";
import { campo } from "../telas/Titulo";

const ATR = ["for", "des", "con", "int", "sab", "car"] as const;
const paraTexto = (hs: Habilidade[]) => hs.map((h) => `${h.nome}: ${h.texto}`).join("\n");
const deTexto = (t: string): Habilidade[] => t.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
  const i = l.indexOf(":");
  return i > 0 ? { nome: l.slice(0, i).trim(), texto: l.slice(i + 1).trim() } : { nome: l.slice(0, 40), texto: l };
});

const Rotulo = ({ r, children, className = "" }: { r: string; children: React.ReactNode; className?: string }) => (
  <label className={`block text-xs text-muted ${className}`}><span className="mb-0.5 block">{r}</span>{children}</label>
);

/** Criar ou editar um monstro personalizado. Salva só o que passa pela normalização (XP sai do ND). */
export default function EditorMonstro({ inicial, aoSalvar, aoFechar }: { inicial: Monstro; aoSalvar: (m: Monstro) => Promise<void> | void; aoFechar: () => void }) {
  const [m, setM] = useState<Monstro>(inicial);
  const [tracos, setTracos] = useState(paraTexto(inicial.tracos));
  const [acoes, setAcoes] = useState(paraTexto(inicial.acoes));
  const [reacoes, setReacoes] = useState(paraTexto(inicial.reacoes));
  const [lend, setLend] = useState(paraTexto(inicial.lendarias?.acoes ?? []));
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const set = <K extends keyof Monstro>(k: K, v: Monstro[K]) => setM((x) => ({ ...x, [k]: v }));
  const setAtaque = (i: number, p: Partial<AtaqueMonstro>) => setM((x) => ({ ...x, ataques: x.ataques.map((a, j) => (j === i ? { ...a, ...p } : a)) }));
  const num = (v: string) => (v === "" || v === "-" ? 0 : Number(v));

  async function salvar() {
    const montado = {
      ...m, caTexto: String(m.ca), pvTexto: "", tracos: deTexto(tracos), acoes: deTexto(acoes), reacoes: deTexto(reacoes),
      lendarias: lend.trim()
        ? { intro: m.lendarias?.intro ?? "A criatura pode realizar 3 ações lendárias, escolhendo entre as opções abaixo.", acoes: deTexto(lend).map((h) => ({ ...h, custo: m.lendarias?.acoes.find((a) => a.nome === h.nome)?.custo ?? 1 })) }
        : undefined,
    };
    const limpo = normalizarMonstro(montado, m.id);
    if (!limpo) return setErro("Informe o nome e um ND válido (0, 1/8, 1/4, 1/2, 1 a 30).");
    setSalvando(true);
    try { await aoSalvar(limpo); aoFechar(); } catch { setErro("Não foi possível salvar."); setSalvando(false); }
  }

  return (
    <Dialog titulo={inicial.nome === "Novo monstro" ? "Novo monstro" : "Editar monstro"} onClose={aoFechar} largura="max-w-3xl">
      <div className="max-h-[70vh] space-y-3 overflow-y-auto pr-1 text-sm">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Rotulo r="Nome" className="col-span-2"><input value={m.nome} onChange={(e) => set("nome", e.target.value)} className={campo} /></Rotulo>
          <Rotulo r="Tamanho"><select value={m.tamanho} onChange={(e) => set("tamanho", e.target.value as Monstro["tamanho"])} className={campo}>{TAMANHOS.map((t) => <option key={t}>{t}</option>)}</select></Rotulo>
          <Rotulo r="ND"><select value={m.nd} onChange={(e) => set("nd", e.target.value)} className={campo}>{Object.keys(XP_POR_ND).map((n) => <option key={n} value={n}>{n} ({XP_POR_ND[n]} XP)</option>)}</select></Rotulo>
          <Rotulo r="Tipo" className="col-span-2"><input value={m.tipo} onChange={(e) => set("tipo", e.target.value)} className={campo} /></Rotulo>
          <Rotulo r="Tendência" className="col-span-2"><input value={m.tendencia} onChange={(e) => set("tendencia", e.target.value)} className={campo} /></Rotulo>
          <Rotulo r="CA"><input inputMode="numeric" value={m.ca} onChange={(e) => set("ca", num(e.target.value))} className={campo} /></Rotulo>
          <Rotulo r="PV (média)"><input inputMode="numeric" value={m.pv} onChange={(e) => set("pv", num(e.target.value))} className={campo} /></Rotulo>
          <Rotulo r="Dado de vida (ex.: 4d8+8)"><input value={m.pvDado} onChange={(e) => set("pvDado", e.target.value)} className={campo} /></Rotulo>
          <Rotulo r="Deslocamento"><input value={m.deslocamento} onChange={(e) => set("deslocamento", e.target.value)} className={campo} /></Rotulo>
        </div>
        <div className="grid grid-cols-6 gap-2">
          {ATR.map((k) => <Rotulo key={k} r={k.toUpperCase()}><input inputMode="numeric" value={m.atributos[k]} onChange={(e) => set("atributos", { ...m.atributos, [k]: num(e.target.value) })} className={campo} /></Rotulo>)}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Rotulo r="Resistências"><input value={m.resistencias ?? ""} onChange={(e) => set("resistencias", e.target.value)} className={campo} /></Rotulo>
          <Rotulo r="Vulnerabilidades"><input value={m.vulnerabilidades ?? ""} onChange={(e) => set("vulnerabilidades", e.target.value)} className={campo} /></Rotulo>
          <Rotulo r="Imunidades a dano"><input value={m.imunidades ?? ""} onChange={(e) => set("imunidades", e.target.value)} className={campo} /></Rotulo>
          <Rotulo r="Imunidades a condição"><input value={m.imunidadesCondicao ?? ""} onChange={(e) => set("imunidadesCondicao", e.target.value)} className={campo} /></Rotulo>
          <Rotulo r="Sentidos"><input value={m.sentidos} onChange={(e) => set("sentidos", e.target.value)} className={campo} /></Rotulo>
          <Rotulo r="Idiomas"><input value={m.idiomas} onChange={(e) => set("idiomas", e.target.value)} className={campo} /></Rotulo>
        </div>
        <fieldset className="space-y-1.5">
          <legend className="text-xs text-muted">Ataques (rolam ataque e dano no combate)</legend>
          {m.ataques.map((a, i) => (
            <div key={i} className="grid grid-cols-[1fr_4rem_5rem_4rem_6rem_auto] items-center gap-1.5">
              <input aria-label="Nome do ataque" placeholder="Nome" value={a.nome} onChange={(e) => setAtaque(i, { nome: e.target.value })} className={campo} />
              <input aria-label="Bônus de ataque" inputMode="numeric" placeholder="+ataque" value={a.bonus} onChange={(e) => setAtaque(i, { bonus: num(e.target.value) })} className={campo} />
              <input aria-label="Dano" placeholder="2d6" value={a.dano} onChange={(e) => setAtaque(i, { dano: e.target.value })} className={campo} />
              <input aria-label="Bônus de dano" inputMode="numeric" placeholder="+dano" value={a.bonusDano} onChange={(e) => setAtaque(i, { bonusDano: num(e.target.value) })} className={campo} />
              <input aria-label="Tipo de dano" placeholder="cortante" value={a.tipoDano} onChange={(e) => setAtaque(i, { tipoDano: e.target.value })} className={campo} />
              <button type="button" aria-label="Remover ataque" onClick={() => setM((x) => ({ ...x, ataques: x.ataques.filter((_, j) => j !== i) }))} className="rounded-md border border-border p-1.5 text-muted hover:border-danger hover:text-danger"><Trash2 size={14} /></button>
            </div>
          ))}
          <button type="button" onClick={() => setM((x) => ({ ...x, ataques: [...x.ataques, { nome: "", bonus: 0, alcance: "alcance 1,5 m", dano: "1d6", bonusDano: 0, tipoDano: "cortante" }] }))} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:border-accent-hover"><Plus size={13} /> Ataque</button>
        </fieldset>
        <p className="text-xs text-muted">Nos campos abaixo, uma habilidade por linha, no formato <em>Nome: texto</em>.</p>
        <Rotulo r="Características"><textarea rows={3} value={tracos} onChange={(e) => setTracos(e.target.value)} className={campo} /></Rotulo>
        <Rotulo r="Ações (além dos ataques)"><textarea rows={3} value={acoes} onChange={(e) => setAcoes(e.target.value)} className={campo} /></Rotulo>
        <Rotulo r="Reações"><textarea rows={2} value={reacoes} onChange={(e) => setReacoes(e.target.value)} className={campo} /></Rotulo>
        <Rotulo r="Ações lendárias (custo 1 por padrão)"><textarea rows={2} value={lend} onChange={(e) => setLend(e.target.value)} className={campo} /></Rotulo>
      </div>
      {erro && <p role="alert" className="mt-2 text-sm text-danger">{erro}</p>}
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={aoFechar} className="rounded-lg border border-border px-3 py-2 text-sm hover:border-accent-hover">Cancelar</button>
        <button type="button" onClick={salvar} disabled={salvando} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-strong disabled:opacity-60">{salvando ? "Salvando…" : "Salvar monstro"}</button>
      </div>
    </Dialog>
  );
}
