// Combatentes que entram automaticamente ao iniciar um combate: os jogadores da mesa que já assumiram um personagem.
// Puro (só tipos), para ser testado sem Firestore.
import type { NovoCombatente } from "./combates.ts";

export function jogadoresIniciais(mesa: { jogadores: readonly { uid?: string; nome: string; personagem: string }[] }): NovoCombatente[] {
  return mesa.jogadores
    .filter((j) => !!j.uid)
    .map((j) => ({ tipo: "jogador" as const, nome: j.personagem || j.nome || "Jogador", uid: j.uid, iniciativa: null, desempate: 0 }));
}
