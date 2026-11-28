"use client";

import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { normalizar } from "../dnd5e";
import { atualizarEstadoDaFicha } from "../fichaPersonagem";
import { atualizarCombatente, registrarEvento } from "./combates";
import type { Combate, Combatente } from "./tipos";

/** Liga uma condição no alvo (ficha do jogador ou combatente) e registra no log. Devolve `false` se já a tinha. */
export async function ligarCondicao(mesaId: string, combate: Combate, alvo: Combatente, id: string, origem: string): Promise<boolean> {
  if (alvo.uid) {
    const s = await getDoc(doc(db, "mesas", mesaId, "personagens", alvo.uid));
    if (!s.exists()) throw new Error("Ficha do jogador não encontrada.");
    const atuais = normalizar(s.data()).condicoes ?? [];
    if (atuais.includes(id)) return false;
    await atualizarEstadoDaFicha(mesaId, alvo.uid, { condicoes: [...atuais, id] });
  } else {
    if (alvo.condicoes.includes(id)) return false;
    await atualizarCombatente(mesaId, combate.id, alvo.id, { condicoes: [...alvo.condicoes, id] });
  }
  await registrarEvento(mesaId, combate.id, { rodada: combate.rodada, tipo: "condicao", alvoId: alvo.id, condicao: id, ligar: true, contra: alvo.tipo === "jogador" || alvo.tipo === "aliado" ? "jogadores" : "inimigos", texto: `${alvo.nome}: ganhou ${id} (${origem})` });
  return true;
}
