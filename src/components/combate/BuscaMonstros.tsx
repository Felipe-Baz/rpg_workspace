"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { ROTULO_DIFICULDADE, avaliarEncontro, type Dificuldade } from "@/lib/regras/dnd5e/encontro";
import { filtrarMonstros, tiposDe, type Monstro } from "@/lib/regras/dnd5e/monstros";
import { campo } from "../telas/Titulo";

const COR_DIFICULDADE: Record<Dificuldade, string> = {
  trivial: "border-border text-muted", facil: "border-ok/50 text-ok", media: "border-warn/60 text-warn", dificil: "border-danger/50 text-danger", mortal: "border-danger bg-danger/15 text-danger",
};

/** Dificuldade de UM monstro sozinho contra o grupo (regra do encontro do Guia do Mestre), em etiqueta. */
export const dificuldadeSozinho = (xp: number, niveis: readonly number[]): Dificuldade => avaliarEncontro([xp], niveis).dificuldade;

export function EtiquetaDificuldade({ d }: { d: Dificuldade }) {
  return <span title="Dificuldade deste monstro sozinho contra o grupo" className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] ${COR_DIFICULDADE[d]}`}>{ROTULO_DIFICULDADE[d]}</span>;
}

const NDS = [["", "Qualquer ND"], ["0.25", "ND ≤ 1/4"], ["1", "ND ≤ 1"], ["3", "ND ≤ 3"], ["5", "ND ≤ 5"], ["10", "ND ≤ 10"], ["17", "ND ≤ 17"]] as const;

/** Busca no bestiário: nome (sem acento), ND máximo, tipo e tamanho. `renderItem` decide o que fazer com cada resultado. */
export default function BuscaMonstros({ lista, carregado, selecionadoId, aoEscolher, acaoRotulo, limite = 60, altura = "max-h-72", niveis }: {
  /** Nível de cada personagem do grupo: com ele, os monstros compatíveis vêm primeiro e cada um mostra a dificuldade. */
  niveis?: readonly number[];
  lista: Monstro[];
  carregado: boolean;
  selecionadoId?: string;
  aoEscolher: (m: Monstro) => void;
  /** Rótulo do botão de cada resultado (ex.: "Adicionar"); sem ele, a linha inteira é o botão. */
  acaoRotulo?: string;
  limite?: number;
  altura?: string;
}) {
  const [busca, setBusca] = useState("");
  const [nd, setNd] = useState("");
  const [tipo, setTipo] = useState("");
  const [tamanho, setTamanho] = useState("");
  const tipos = useMemo(() => tiposDe(lista), [lista]);
  const [soCompativeis, setSoCompativeis] = useState(false);
  const comGrupo = !!niveis && niveis.length > 0;
  const achados = useMemo(() => {
    const base = filtrarMonstros(lista, { busca, ndMax: nd ? Number(nd) : undefined, tipo, tamanho });
    if (!comGrupo) return base;
    // compatível = nem trivial nem mortal sozinho; os compatíveis vêm primeiro, mantendo a ordem do bestiário dentro de cada bloco
    const info = base.map((m) => ({ m, d: dificuldadeSozinho(m.xp, niveis!) }));
    const compat = (d: Dificuldade) => d !== "trivial" && d !== "mortal";
    const dentro = info.filter((x) => compat(x.d));
    return soCompativeis ? dentro.map((x) => x.m) : [...dentro, ...info.filter((x) => !compat(x.d))].map((x) => x.m);
  }, [lista, busca, nd, tipo, tamanho, comGrupo, niveis, soCompativeis]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar monstro (ex.: goblin, dragão)…" aria-label="Buscar monstro" className={`${campo} pl-8`} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <select value={nd} onChange={(e) => setNd(e.target.value)} aria-label="Nível de desafio" className={campo}>{NDS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select>
        <select value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo" className={campo}><option value="">Todos os tipos</option>{tipos.map((t) => <option key={t}>{t}</option>)}</select>
        <select value={tamanho} onChange={(e) => setTamanho(e.target.value)} aria-label="Tamanho" className={campo}><option value="">Qualquer tamanho</option>{["Miúdo", "Pequeno", "Médio", "Grande", "Enorme", "Imenso"].map((t) => <option key={t}>{t}</option>)}</select>
      </div>
      {comGrupo && <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={soCompativeis} onChange={(e) => setSoCompativeis(e.target.checked)} /> Só os compatíveis com o grupo (nem triviais, nem mortais sozinhos)</label>}
      {!carregado ? <p className="text-xs text-muted">Carregando o bestiário…</p> : (
        <>
          <ul className={`${altura} space-y-1 overflow-y-auto pr-1`}>
            {achados.slice(0, limite).map((m) => (
              <li key={m.id} className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm ${m.id === selecionadoId ? "border-accent bg-accent/10" : "border-border"}`}>
                <button type="button" onClick={() => !acaoRotulo && aoEscolher(m)} className="min-w-0 flex-1 text-left" tabIndex={acaoRotulo ? -1 : 0}>
                  <span className="block truncate font-medium">{m.nome}</span>
                  <span className="block truncate text-xs text-muted">{m.tamanho} {m.tipo} · ND {m.nd} · CA {m.ca} · PV {m.pv}</span>
                </button>
                {comGrupo && <EtiquetaDificuldade d={dificuldadeSozinho(m.xp, niveis!)} />}
                {acaoRotulo && <button type="button" onClick={() => aoEscolher(m)} className="shrink-0 rounded-md border border-border px-2.5 py-1 text-xs hover:border-accent-hover">{acaoRotulo}</button>}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">{achados.length} resultado(s){achados.length > limite ? `; mostrando os ${limite} primeiros, refine a busca` : ""}.</p>
        </>
      )}
    </div>
  );
}
