"use client";

import { collection, deleteDoc, doc, onSnapshot, query, setDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { db } from "../firebase";

// Encontros preparados: mesas/{mesaId}/encontros/{id}. Só o mestre lê e grava (regras do Firestore, com a extensão ligada).
export type ItemEncontro = { monstroId: string; qtd: number };
export type Encontro = { id: string; nome: string; itens: ItemEncontro[]; notas: string; criadoEm: number };

export const MAX_ENCONTROS = 100;
const col = (mesaId: string) => collection(db, "mesas", mesaId, "encontros");

export function useEncontros(mesaId: string, habilitado: boolean) {
  const [estado, setEstado] = useState<{ chave: string; itens: Encontro[] } | null>(null);
  const chave = `${mesaId}:${habilitado}`;
  useEffect(() => {
    if (!habilitado || !mesaId) return;
    return onSnapshot(query(col(mesaId)), (s) => setEstado({ chave, itens: s.docs.map((d) => d.data() as Encontro) }), () => setEstado({ chave, itens: [] }));
  }, [mesaId, habilitado, chave]);
  const itens = estado?.chave === chave ? estado.itens : [];
  return { encontros: [...itens].sort((a, b) => b.criadoEm - a.criadoEm), carregado: !habilitado || estado?.chave === chave };
}

export async function salvarEncontro(mesaId: string, e: Omit<Encontro, "id" | "criadoEm"> & { id?: string }) {
  const id = e.id ?? crypto.randomUUID();
  const itens = e.itens.filter((i) => i.qtd > 0).slice(0, 60);
  await setDoc(doc(col(mesaId), id), { id, nome: e.nome.trim().slice(0, 80) || "Encontro sem nome", itens, notas: e.notas.slice(0, 2000), criadoEm: Date.now() });
  return id;
}

export const excluirEncontro = (mesaId: string, id: string) => deleteDoc(doc(col(mesaId), id));
