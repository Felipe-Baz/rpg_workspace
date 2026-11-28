"use client";

import { useEffect, useRef } from "react";

/**
 * Atalhos de teclado do combate. `mapa` liga tecla → ação (a tecla é `event.key`, letras em minúsculo). Ignora o que é digitado em
 * campos, com Ctrl/Alt/Meta e quando há um diálogo aberto. Só impede o comportamento padrão (rolar a página com as setas) quando
 * a tecla tem ação.
 */
export function useAtalhos(mapa: Record<string, () => void>, ativo = true) {
  const atual = useRef(mapa);
  useEffect(() => { atual.current = mapa; });
  useEffect(() => {
    if (!ativo) return;
    function aoTecla(e: KeyboardEvent) {
      if (e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return;
      const alvo = e.target as HTMLElement | null;
      if (alvo && (alvo.isContentEditable || /^(input|textarea|select)$/i.test(alvo.tagName))) return;
      if (document.querySelector("dialog[open], [role='dialog'], [role='alertdialog']")) return;
      const acao = atual.current[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!acao) return;
      e.preventDefault();
      acao();
    }
    window.addEventListener("keydown", aoTecla);
    return () => window.removeEventListener("keydown", aoTecla);
  }, [ativo]);
}
