// Replay do combate (Fase 9): linha do tempo navegável e resumo narrativo, a partir do registro do mestre. Puro e determinístico:
// a mesma lista de eventos, em qualquer ordem de chegada, dá sempre os mesmos passos.
import type { Evento } from "./tipos.ts";

export type PassoReplay = {
  /** Posição na linha do tempo (0 = primeiro). */
  i: number;
  em: number;
  rodada: number;
  tipo: Evento["tipo"];
  texto: string;
  desfeito: boolean;
  /** Totais acumulados até este passo (o que foi desfeito não conta). */
  acumulado: { danoJogadores: number; danoInimigos: number; curaJogadores: number; curaInimigos: number };
};

/** Linha do tempo ordenada (por horário e id). Dano e cura desfeitos aparecem riscados e não entram nos totais. */
export function montarReplay(eventos: readonly Evento[]): PassoReplay[] {
  const ordem = [...eventos].sort((a, b) => a.em - b.em || a.id.localeCompare(b.id));
  const acc = { danoJogadores: 0, danoInimigos: 0, curaJogadores: 0, curaInimigos: 0 };
  return ordem.map((e, i) => {
    const conta = !e.desfeito && typeof e.valor === "number" && e.valor > 0;
    if (conta && e.tipo === "dano") { if (e.contra === "jogadores") acc.danoJogadores += e.valor!; else if (e.contra === "inimigos") acc.danoInimigos += e.valor!; }
    if (conta && e.tipo === "cura") { if (e.contra === "jogadores") acc.curaJogadores += e.valor!; else if (e.contra === "inimigos") acc.curaInimigos += e.valor!; }
    return { i, em: e.em, rodada: e.rodada, tipo: e.tipo, texto: e.texto, desfeito: !!e.desfeito, acumulado: { ...acc } };
  });
}

/** Rodadas que aparecem na linha do tempo, em ordem. */
export const rodadasDoReplay = (passos: readonly PassoReplay[]): number[] => [...new Set(passos.map((p) => p.rodada))].sort((a, b) => a - b);

/** Índice do primeiro passo de uma rodada (para pular direto a ela); -1 se a rodada não existe. */
export const inicioDaRodada = (passos: readonly PassoReplay[], rodada: number): number => passos.findIndex((p) => p.rodada === rodada);

const ROTULO: Record<Evento["tipo"], string> = { ataque: "Ataque", dano: "Dano", cura: "Cura", condicao: "Condição", oportunidade: "Oportunidade", info: "" };

/** Resumo narrativo em Markdown, por rodada, para exportar. `ate` limita até o passo (inclusive). */
export function resumoNarrativo(passos: readonly PassoReplay[], titulo = "Resumo do combate", ate?: number): string {
  const lista = ate === undefined ? passos : passos.slice(0, ate + 1);
  if (!lista.length) return `# ${titulo}\n\nNada foi registrado.\n`;
  const linhas = [`# ${titulo}`, ""];
  for (const r of rodadasDoReplay(lista)) {
    linhas.push(`## Rodada ${r}`, "");
    for (const p of lista.filter((x) => x.rodada === r)) {
      const prefixo = ROTULO[p.tipo];
      linhas.push(`- ${p.desfeito ? "~~" : ""}${prefixo ? `**${prefixo}:** ` : ""}${p.texto}${p.desfeito ? "~~ (desfeito)" : ""}`);
    }
    linhas.push("");
  }
  const t = lista[lista.length - 1].acumulado;
  linhas.push("## Totais", "", `- Dano nos inimigos: ${t.danoInimigos}`, `- Dano nos jogadores: ${t.danoJogadores}`, `- Cura nos jogadores: ${t.curaJogadores}`, `- Cura nos inimigos: ${t.curaInimigos}`, "");
  return linhas.join("\n");
}
