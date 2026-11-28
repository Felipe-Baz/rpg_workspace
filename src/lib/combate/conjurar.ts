"use client";

import { deleteField, doc, getDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { normalizar, type Magia } from "../dnd5e";
import { conjurarMagia } from "../regras/dnd5e/conjuracao";

/**
 * Gasta o espaço de magia do círculo e registra a concentração na ficha do próprio jogador (truques não gastam espaço;
 * conjurar outra magia de concentração encerra a anterior). Lê a ficha gravada, aplica as regras do livro e grava só
 * `espacos` e `concentracao`.
 */
export async function gastarEspacoEConcentrar(mesaId: string, uid: string, magiaId: string, circulo: number): Promise<{ ok: true; encerrou?: string } | { ok: false; motivo: string }> {
  const ref = doc(db, "mesas", mesaId, "personagens", uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return { ok: false, motivo: "Ficha não encontrada." };
  const ficha = normalizar(snap.data());
  const magia: Magia | undefined = ficha.magias.find((m) => m.id === magiaId);
  if (!magia) return { ok: false, motivo: "Magia não está na ficha." };
  const r = conjurarMagia(ficha, magia, circulo);
  if (!r.ok) return { ok: false, motivo: r.motivo };
  await updateDoc(ref, { espacos: JSON.parse(JSON.stringify(r.ficha.espacos)), concentracao: r.ficha.concentracao ? JSON.parse(JSON.stringify(r.ficha.concentracao)) : deleteField() });
  return { ok: true, encerrou: r.encerrou };
}
