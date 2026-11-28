"use client";

import { useEffect, useMemo, useState } from "react";
import { useMonstrosDaMesa } from "@/lib/combate/monstrosMesa";
import { carregarMonstros, type Monstro } from "@/lib/regras/dnd5e/monstros";

/**
 * Catálogo do bestiário (carregado sob demanda) somado aos monstros personalizados da mesa (só com `mesaId`, para o mestre).
 * `lista` vem vazia até terminar; os personalizados vêm primeiro na ordem do catálogo (a tela ordena por ND).
 */
export function useMonstros(mesaId?: string): { lista: Monstro[]; carregado: boolean; personalizados: Monstro[] } {
  const [livro, setLivro] = useState<Monstro[] | null>(null);
  const personalizados = useMonstrosDaMesa(mesaId, !!mesaId);
  useEffect(() => {
    let vivo = true;
    carregarMonstros().then((l) => vivo && setLivro(l)).catch(() => vivo && setLivro([]));
    return () => { vivo = false; };
  }, []);
  const lista = useMemo(() => [...(livro ?? []), ...personalizados], [livro, personalizados]);
  return { lista, carregado: livro !== null, personalizados };
}
