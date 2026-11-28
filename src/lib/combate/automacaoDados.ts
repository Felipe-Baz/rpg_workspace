"use client";

import { collection, deleteDoc, doc, onSnapshot, query, setDoc, updateDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { db } from "../firebase";
import type { Gatilho, Macro } from "./automacao";

// Macros e gatilhos do mestre: mesas/{id}/macros e mesas/{id}/gatilhos (só o mestre, só com o Tracking de combate ligado).
// Vivem na mesa, não no combate: servem a todos os combates e podem ser exportados e importados em outra mesa.
export const MAX_MACROS = 60;
export const MAX_GATILHOS = 60;

function useColecao<T extends { criadoEm: number }>(mesaId: string, nome: "macros" | "gatilhos", habilitado: boolean): T[] {
  const [estado, setEstado] = useState<{ chave: string; itens: T[] } | null>(null);
  const chave = `${mesaId}:${nome}:${habilitado}`;
  useEffect(() => {
    if (!habilitado || !mesaId) return;
    return onSnapshot(query(collection(db, "mesas", mesaId, nome)), (s) => setEstado({ chave, itens: s.docs.map((d) => d.data() as T) }), () => setEstado({ chave, itens: [] }));
  }, [mesaId, nome, habilitado, chave]);
  return [...(estado?.chave === chave ? estado.itens : [])].sort((a, b) => b.criadoEm - a.criadoEm);
}

export const useMacros = (mesaId: string, habilitado: boolean) => useColecao<Macro>(mesaId, "macros", habilitado);
export const useGatilhos = (mesaId: string, habilitado: boolean) => useColecao<Gatilho>(mesaId, "gatilhos", habilitado);

const limpo = <T extends object>(o: T): T => JSON.parse(JSON.stringify(o)) as T;
export const salvarMacro = (mesaId: string, m: Macro) => setDoc(doc(db, "mesas", mesaId, "macros", m.id), limpo({ ...m, criadoEm: m.criadoEm || Date.now() }));
export const excluirMacro = (mesaId: string, id: string) => deleteDoc(doc(db, "mesas", mesaId, "macros", id));
export const salvarGatilho = (mesaId: string, g: Gatilho) => setDoc(doc(db, "mesas", mesaId, "gatilhos", g.id), limpo({ ...g, criadoEm: g.criadoEm || Date.now() }));
export const atualizarGatilho = (mesaId: string, id: string, patch: Partial<Gatilho>) => updateDoc(doc(db, "mesas", mesaId, "gatilhos", id), limpo(patch));
export const excluirGatilho = (mesaId: string, id: string) => deleteDoc(doc(db, "mesas", mesaId, "gatilhos", id));
