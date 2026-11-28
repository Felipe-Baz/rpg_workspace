"use client";

import { useEffect, useRef } from "react";
import { useCombateAtivo, useConjuracoes, useEventos, useZonas } from "@/lib/combate/combates";
import { diffCombate, type EventoCombate, type SnapshotCombate } from "@/lib/combate/eventosCombate";

/**
 * Escuta o combate em andamento (o cliente do mestre) e chama `aoEvento` para cada coisa que aconteceu desde a leitura anterior:
 * turno, rodada, dano, derrotado, condições, movimento, zonas, magias. A primeira leitura só serve de base. Alimenta as extensões
 * (automação) e os gatilhos sem código. Sem `ativo`, não assina nada.
 */
export function useEventosDoCombate(mesaId: string, ativo: boolean, aoEvento: (e: EventoCombate) => void) {
  const { combate, combatentes, carregado } = useCombateAtivo(mesaId, true, ativo);
  const cid = combate?.id;
  const zonas = useZonas(mesaId, cid, ativo);
  const eventos = useEventos(mesaId, cid, ativo && !!cid);
  const conjuracoes = useConjuracoes(mesaId, cid, "mestre", true);
  const anterior = useRef<SnapshotCombate | null>(null);
  const ouvinte = useRef(aoEvento);
  useEffect(() => { ouvinte.current = aoEvento; }, [aoEvento]);

  useEffect(() => {
    if (!ativo || !carregado) { anterior.current = null; return; }
    const atual: SnapshotCombate = { combate, combatentes, zonas, eventos, conjuracoes };
    diffCombate(anterior.current, atual).forEach((e) => ouvinte.current(e));
    anterior.current = atual;
  }, [ativo, carregado, combate, combatentes, zonas, eventos, conjuracoes]);
}
