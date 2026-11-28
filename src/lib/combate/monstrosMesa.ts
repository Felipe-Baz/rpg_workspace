"use client";

import { collection, deleteDoc, doc, onSnapshot, query, setDoc } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { db } from "../firebase";
import { normalizarMonstro } from "../regras/dnd5e/monstroPersonalizado";
import type { Monstro } from "../regras/dnd5e/monstros";

// Monstros personalizados: mesas/{mesaId}/monstros/{id} (ids `custom-…`). Só o mestre lê e grava (regras, com a extensão ligada).
const col = (mesaId: string) => collection(db, "mesas", mesaId, "monstros");

/** Monstros da mesa, já normalizados (documento inválido é ignorado). Sem `habilitado`, não escuta. */
export function useMonstrosDaMesa(mesaId: string | undefined, habilitado: boolean): Monstro[] {
  const [estado, setEstado] = useState<{ chave: string; itens: Monstro[] } | null>(null);
  const chave = `${mesaId}:${habilitado}`;
  useEffect(() => {
    if (!habilitado || !mesaId) return;
    return onSnapshot(query(col(mesaId)), (s) => setEstado({ chave, itens: s.docs.map((d) => normalizarMonstro(d.data(), d.id)).filter((m): m is Monstro => !!m) }), () => setEstado({ chave, itens: [] }));
  }, [mesaId, habilitado, chave]);
  return useMemo(() => (estado?.chave === chave ? estado.itens : []), [estado, chave]);
}

/** Grava o monstro já normalizado; devolve `false` se for inválido. */
export async function salvarMonstro(mesaId: string, m: Monstro): Promise<boolean> {
  const limpo = normalizarMonstro(m, m.id);
  if (!limpo) return false;
  const { id, ...dados } = limpo;
  await setDoc(doc(col(mesaId), id), JSON.parse(JSON.stringify(dados)));
  return true;
}

export const excluirMonstro = (mesaId: string, id: string) => deleteDoc(doc(col(mesaId), id));
