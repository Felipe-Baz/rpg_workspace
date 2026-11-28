import indice from "../../data/dnd5e/mm/tokens.json";
import { imagemDoCombatente } from "./token";

/** Imagem do token (própria ou do bestiário) de um combatente; `undefined` = iniciais. Índice gerado por `scripts/dnd5e/gerar-tokens.mjs`. */
export const imagemDoToken = (c: { imagem?: string; monstroId?: string; nome?: string; uid?: string }) => imagemDoCombatente(c, indice as Record<string, string>);
