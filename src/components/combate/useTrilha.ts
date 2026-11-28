"use client";

import { useEffect } from "react";
import type { Combate } from "@/lib/combate/tipos";
import { urlAudioValida } from "@/lib/combate/trilha";

/**
 * Toca a trilha da fase atual do combate (a que o mestre sincronizou em `trilhaAtual`). Início e chefe repetem; vitória toca uma
 * vez. Cada cliente toca localmente e pode silenciar (`ligado`). O navegador pode bloquear o áudio até haver um toque na página:
 * nesse caso fica em silêncio, sem erro. Para sozinho quando o combate acaba ou a fase some.
 */
export function useTrilha(combate: Combate | null, ligado: boolean) {
  const ativo = combate?.status === "ativo";
  const fase = ativo ? combate?.trilhaAtual?.fase ?? null : null;
  const url = fase ? combate?.trilha?.[fase] : undefined;
  const em = combate?.trilhaAtual?.em ?? 0;
  useEffect(() => {
    if (!ligado || !fase || !url || !urlAudioValida(url) || typeof Audio === "undefined") return;
    const a = new Audio(url);
    a.loop = fase !== "vitoria";
    a.volume = 0.5;
    a.play().catch(() => {});
    return () => { a.pause(); a.src = ""; };
  }, [ligado, fase, url, em]);
}
