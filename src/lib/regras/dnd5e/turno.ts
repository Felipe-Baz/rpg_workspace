// Ordem de iniciativa, avanço de turno/rodada e faixa de saúde. Puro e testado (docs/planejamento/tracking-de-combate.md, Fase 1).

import type { Combatente, FaixaSaude } from "../../combate/tipos.ts";

/** Iniciativa decrescente; empate pelo modificador de Destreza e, por último, pelo nome (estável). Sem iniciativa vai ao fim. */
export function ordenarIniciativa<T extends Pick<Combatente, "iniciativa" | "desempate" | "nome">>(lista: readonly T[]): T[] {
  return [...lista].sort((a, b) => {
    const ia = a.iniciativa ?? -Infinity;
    const ib = b.iniciativa ?? -Infinity;
    if (ia !== ib) return ib > ia ? 1 : -1;
    if (a.desempate !== b.desempate) return b.desempate - a.desempate;
    return a.nome.localeCompare(b.nome, "pt-BR");
  });
}

export type Turno = { turnoId: string | null; rodada: number };

const age = (c: Pick<Combatente, "derrotado" | "iniciativa">) => !c.derrotado && c.iniciativa !== null;

/** Primeiro turno: o topo da ordem entre quem pode agir (derrotados e sem iniciativa ficam de fora). */
export function primeiroTurno(ordem: readonly Combatente[]): Turno {
  return { turnoId: ordem.find(age)?.id ?? null, rodada: 1 };
}

/** Passa a vez para o próximo que pode agir; ao dar a volta, a rodada aumenta. Sem ninguém apto, mantém. */
export function proximoTurno(ordem: readonly Combatente[], atual: Turno): Turno {
  const aptos = ordem.filter(age);
  if (!aptos.length) return atual;
  const i = aptos.findIndex((c) => c.id === atual.turnoId);
  if (i < 0) return { turnoId: aptos[0].id, rodada: atual.rodada };
  const j = i + 1;
  return j >= aptos.length ? { turnoId: aptos[0].id, rodada: atual.rodada + 1 } : { turnoId: aptos[j].id, rodada: atual.rodada };
}

/** Volta uma vez (desfazer "próximo turno"); na primeira posição da rodada 1 não faz nada. */
export function turnoAnterior(ordem: readonly Combatente[], atual: Turno): Turno {
  const aptos = ordem.filter(age);
  const i = aptos.findIndex((c) => c.id === atual.turnoId);
  if (!aptos.length || i < 0) return atual;
  if (i > 0) return { turnoId: aptos[i - 1].id, rodada: atual.rodada };
  return atual.rodada > 1 ? { turnoId: aptos[aptos.length - 1].id, rodada: atual.rodada - 1 } : atual;
}

/** Faixa de saúde mostrada aos jogadores. `pvMax` ≤ 0 conta como ileso (objeto sem PV). */
export function faixaDeSaude(pv: number, pvMax: number): FaixaSaude {
  if (pvMax <= 0) return "ileso";
  if (pv <= 0) return "derrotado";
  const f = pv / pvMax;
  if (f >= 1) return "ileso";
  if (f > 0.5) return "ferido";
  if (f > 0.25) return "grave";
  return "morrendo";
}

export const ROTULO_FAIXA: Record<FaixaSaude, string> = { ileso: "Ileso", ferido: "Ferido", grave: "Em estado grave", morrendo: "À beira da morte", derrotado: "Derrotado" };

type PvSimples = { pvAtual: number; pvMax: number; pvTemp: number };

/** Dano em combatente sem ficha (monstro/avulso): PV temporários absorvem primeiro; PV não cai abaixo de 0. Resistência é decisão do mestre (informe o valor final). */
export function danoSimples(s: PvSimples, valor: number): Pick<PvSimples, "pvAtual" | "pvTemp"> {
  const v = Math.max(0, Math.trunc(valor));
  const absorvido = Math.min(s.pvTemp, v);
  return { pvTemp: s.pvTemp - absorvido, pvAtual: Math.max(0, s.pvAtual - (v - absorvido)) };
}

/** Cura sem passar do máximo (PV temporários não mudam). */
export function curaSimples(s: PvSimples, valor: number): Pick<PvSimples, "pvAtual"> {
  return { pvAtual: Math.min(s.pvMax, s.pvAtual + Math.max(0, Math.trunc(valor))) };
}
