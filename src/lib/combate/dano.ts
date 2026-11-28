// Dano em combatente sem ficha (monstro, NPC, avulso): defesas do bestiário → PV temporários → PV. Puro e testado.
import { danoFinal, defesasDoMonstro } from "../regras/dnd5e/acoes.ts";
import { danoSimples, faixaDeSaude } from "../regras/dnd5e/turno.ts";
import type { FaixaSaude, SegredoCombatente } from "./tipos.ts";

export type PlanoDano = {
  final: number;
  texto: string[];
  novo: { pvAtual: number; pvTemp: number };
  derrotado: boolean;
  faixa: FaixaSaude;
};

/** O que acontece com um combatente de PV simples ao sofrer `valor` de dano de `tipo`. `monstro` traz o texto das defesas (bestiário). */
export function planejarDano(seg: Pick<SegredoCombatente, "pvAtual" | "pvMax" | "pvTemp">, monstro: { resistencias?: string; vulnerabilidades?: string; imunidades?: string } | undefined, valor: number, tipo?: string): PlanoDano {
  const { defesas, condicionais } = defesasDoMonstro(monstro ?? {});
  const r = danoFinal(valor, tipo, defesas);
  if (tipo && condicionais.length && r.final === Math.floor(valor)) r.texto.push(`Confira: ${condicionais.join("; ")}.`);
  const novo = danoSimples(seg, r.final);
  return { final: r.final, texto: r.texto, novo, derrotado: seg.pvMax > 0 && novo.pvAtual <= 0, faixa: faixaDeSaude(novo.pvAtual, seg.pvMax) };
}
