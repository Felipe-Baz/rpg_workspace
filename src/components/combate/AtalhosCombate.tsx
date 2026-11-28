"use client";

import { setaParaDelta } from "@/lib/combate/acessibilidade";
import type { Combatente, Posicao } from "@/lib/combate/tipos";
import { useAtalhos } from "./useAtalhos";

const SETAS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"] as const;
const passo = (c: Combatente, tecla: string): Posicao | null => { const d = setaParaDelta(tecla); return d && c.pos ? { col: c.pos.col + d.col, row: c.pos.row + d.row } : null; };

/** Atalhos do mestre: N/P passam o turno, [ e ] percorrem a ordem, setas movem o token selecionado, Esc desmarca. Não renderiza nada. */
export function AtalhosMestre({ ativo, passar, ordem, selecionado, aoSelecionar, mover }: {
  ativo: boolean; passar: (volta: boolean) => void; ordem: Combatente[]; selecionado: Combatente | null; aoSelecionar: (id: string | null) => void; mover: (c: Combatente, pos: Posicao) => void;
}) {
  const vizinho = (d: number) => { if (!ordem.length) return; const i = ordem.findIndex((c) => c.id === selecionado?.id); aoSelecionar(ordem[(i + d + ordem.length) % ordem.length].id); };
  const mapa: Record<string, () => void> = { Escape: () => aoSelecionar(null), "[": () => vizinho(-1), "]": () => vizinho(1) };
  if (ativo) { mapa.n = () => passar(false); mapa.p = () => passar(true); }
  if (selecionado?.pos) for (const t of SETAS) mapa[t] = () => { const p = passo(selecionado, t); if (p) mover(selecionado, p); };
  useAtalhos(mapa);
  return null;
}

/** Atalhos do jogador: T seleciona o próprio token, setas o movem uma célula (as regras de alcance de sempre valem), Esc desmarca. */
export function AtalhosJogador({ meu, selecionadoId, aoSelecionar, mover }: { meu: Combatente | null; selecionadoId: string | null; aoSelecionar: (id: string | null) => void; mover: (c: Combatente, pos: Posicao) => void }) {
  const mapa: Record<string, () => void> = { Escape: () => aoSelecionar(null) };
  if (meu) mapa.t = () => aoSelecionar(meu.id);
  if (meu?.pos && selecionadoId === meu.id) for (const t of SETAS) mapa[t] = () => { const p = passo(meu, t); if (p) mover(meu, p); };
  useAtalhos(mapa);
  return null;
}
