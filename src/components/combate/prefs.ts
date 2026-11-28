"use client";

import { usePersistido } from "@/lib/persistido";

/** Preferências de combate deste navegador: efeitos reduzidos, som e câmera que segue a vez. */
export function usePrefsCombate() {
  const [reduzidoManual, setReduzido] = usePersistido<boolean>("rpg:combate:efeitos-reduzidos", false);
  const [som, setSom] = usePersistido<boolean>("rpg:combate:som", true);
  const [seguir, setSeguir] = usePersistido<boolean>("rpg:combate:seguir-vez", true);
  const [musica, setMusica] = usePersistido<boolean>("rpg:combate:musica", true);
  const [contraste, setContraste] = usePersistido<boolean>("rpg:combate:alto-contraste", false);
  // modo avançado do mestre: revela automações, zonas, replay e configurações da mesa (por navegador)
  const [avancado, setAvancado] = usePersistido<boolean>("rpg:combate:avancado", false);
  const [dicaAvancado, setDicaAvancado] = usePersistido<boolean>("rpg:combate:dica-avancado", false);
  // `prefers-reduced-motion` do sistema também vale
  const sistema = typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return { reduzido: reduzidoManual || sistema, reduzidoManual, setReduzido, som, setSom, seguir, setSeguir, musica, setMusica, contraste, setContraste, avancado, setAvancado, dicaAvancado, setDicaAvancado };
}
