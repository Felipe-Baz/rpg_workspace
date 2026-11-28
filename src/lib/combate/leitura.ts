"use client";

import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase";
import type { Combate, Combatente, SegredoCombatente, Zona } from "./tipos";

/** O combate em andamento (preparando ou ativo) mais recente, ou `null`. */
export async function combateEmAndamento(mesaId: string): Promise<Combate | null> {
  const s = await getDocs(query(collection(db, "mesas", mesaId, "combates"), where("status", "in", ["preparando", "ativo"])));
  return s.docs.map((d) => d.data() as Combate).sort((a, b) => b.criadoEm - a.criadoEm)[0] ?? null;
}

/** Combatentes (o jogador só pede os visíveis, como a regra do Firestore exige) e, para o mestre, os números exatos. */
export async function combatentesDoCombate(mesaId: string, cid: string, mestre: boolean): Promise<{ combatentes: Combatente[]; segredos: Record<string, SegredoCombatente> }> {
  const base = collection(db, "mesas", mesaId, "combates", cid, "combatentes");
  const [c, s] = await Promise.all([getDocs(mestre ? query(base) : query(base, where("visivel", "==", true))), mestre ? getDocs(collection(db, "mesas", mesaId, "combates", cid, "mestre")) : Promise.resolve(null)]);
  return { combatentes: c.docs.map((d) => d.data() as Combatente), segredos: s ? Object.fromEntries(s.docs.map((d) => [d.id, d.data() as SegredoCombatente])) : {} };
}

/** `RPG.ler("combate")`: uma visão reduzida do combate. Jogador: só o público; mestre: também PV e CA exatos. */
export async function lerCombate(mesaId: string, mestre: boolean): Promise<unknown> {
  const combate = await combateEmAndamento(mesaId);
  if (!combate) return { ativo: false };
  const { combatentes, segredos } = await combatentesDoCombate(mesaId, combate.id, mestre);
  const zonas = (await getDocs(collection(db, "mesas", mesaId, "combates", combate.id, "zonas"))).docs.map((d) => d.data() as Zona);
  const turno = combatentes.find((c) => c.id === combate.turnoId);
  return {
    ativo: true,
    status: combate.status,
    rodada: combate.rodada,
    turno: turno ? { id: turno.id, nome: turno.nome } : null,
    grade: { colunas: combate.grade.colunas, linhas: combate.grade.linhas },
    combatentes: combatentes.map((c) => ({
      id: c.id, nome: c.nome, tipo: c.tipo, iniciativa: c.iniciativa, pos: c.pos, condicoes: c.condicoes, faixa: c.faixa, derrotado: c.derrotado,
      ...(mestre && segredos[c.id] ? { pv: segredos[c.id].pvAtual, pvMax: segredos[c.id].pvMax, ca: segredos[c.id].ca } : {}),
    })),
    zonas: zonas.map((z) => ({ id: z.id, nome: z.nome, forma: z.forma, metros: z.metros, origem: z.origem })),
  };
}
