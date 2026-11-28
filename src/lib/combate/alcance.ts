// Alcance de movimento de um combatente no mapa do combate. Puro (só tipos e geometria), testado em alcance.test.ts.
import { alcanceDeMovimento, celulasOcupadas, METROS_POR_CELULA } from "../regras/dnd5e/grade.ts";
import type { Combate, Combatente, Zona } from "./tipos.ts";
import { terrenoDificilTotal } from "./zonas.ts";

const LADO_DOS_JOGADORES = new Set<Combatente["tipo"]>(["jogador", "aliado"]);

/** Hostis ao mover: jogadores e aliados enfrentam o resto; monstros e NPCs enfrentam jogadores e aliados. Objetos bloqueiam todos. */
const bloqueia = (mover: Combatente, outro: Combatente) =>
  outro.tipo === "objeto" || (LADO_DOS_JOGADORES.has(mover.tipo) !== LADO_DOS_JOGADORES.has(outro.tipo) && mover.tipo !== "objeto");

/**
 * Células onde `mover` pode parar com `metros` de movimento restante. Passa por aliados (e por qualquer criatura derrotada),
 * não passa por hostis nem objetos, não para em cima de ninguém, e terreno difícil custa o dobro.
 * Devolve chave "col,row" → custo em células.
 */
export function alcanceDoCombatente(mover: Combatente, combate: Pick<Combate, "grade" | "terreno" | "regra">, combatentes: readonly Combatente[], metros: number, zonas: readonly Zona[] = []): Map<string, number> {
  if (!mover.pos || metros <= 0) return new Map();
  const outros = combatentes.filter((c) => c.id !== mover.id && c.pos);
  const vivos = outros.filter((c) => !c.derrotado);
  return alcanceDeMovimento(mover.pos, metros, {
    grade: combate.grade,
    tam: mover.tam ?? 1,
    regra: combate.regra ?? "livro",
    dificeis: terrenoDificilTotal(combate.terreno, zonas, combate.grade),
    bloqueadas: celulasOcupadas(vivos.filter((c) => bloqueia(mover, c))),
    ocupadas: celulasOcupadas(vivos),
    metrosPorCelula: METROS_POR_CELULA,
  });
}

/** Movimento restante no turno (metros), nunca negativo. */
export const movimentoRestante = (c: Pick<Combatente, "velocidade" | "movUsado">) => Math.max(0, (c.velocidade ?? 0) - (c.movUsado ?? 0));
