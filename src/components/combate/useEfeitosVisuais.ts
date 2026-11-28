"use client";

import { useEffect, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Efeito } from "@/lib/combate/tipos";
import { tocarSom } from "./somCombate";

const DURACAO_MS = 1800;

/**
 * Efeitos visuais ao vivo: cada cliente toca localmente os documentos que CHEGAM depois de abrir a tela (o que já existia fica
 * de fora) e os remove em ~2 s. Nada de mídia trafega; o efeito é só dado no Firestore.
 */
export function useEfeitosVisuais(mesaId: string, cid: string | undefined, habilitado: boolean, som: boolean): Efeito[] {
  const [ativos, setAtivos] = useState<Efeito[]>([]);
  useEffect(() => {
    if (!cid || !habilitado) return;
    let primeira = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const off = onSnapshot(query(collection(db, "mesas", mesaId, "combates", cid, "efeitos"), orderBy("em", "desc"), limit(12)), (snap) => {
      if (primeira) { primeira = false; return; }
      for (const ch of snap.docChanges()) {
        if (ch.type !== "added") continue;
        const e = ch.doc.data() as Efeito;
        setAtivos((l) => [...l, e]);
        tocarSom(e.tipo === "numero" ? (e.dano === "cura" ? "cura" : "dano") : e.tipo === "cura" ? "cura" : e.tipo, som);
        timers.push(setTimeout(() => setAtivos((l) => l.filter((x) => x.id !== e.id)), DURACAO_MS));
      }
    }, () => {});
    return () => { off(); timers.forEach(clearTimeout); };
  }, [mesaId, cid, habilitado, som]);
  return ativos;
}
