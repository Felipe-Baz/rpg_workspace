// Acessibilidade do mapa (Fase 9): descrição textual para leitores de tela e atalhos de teclado. Puro e testado.
import { distanciaMetros, METROS_POR_CELULA, type RegraDiagonal } from "../regras/dnd5e/grade.ts";
import type { Combatente, GradeCombate, Posicao, Zona } from "./tipos.ts";

/** "A1" para a primeira célula: letras nas colunas (A, B… AA…), número nas linhas. */
export function rotuloCelula(p: Posicao): string {
  let n = p.col;
  let letras = "";
  do { letras = String.fromCharCode(65 + (n % 26)) + letras; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return `${letras}${p.row + 1}`;
}

const fmt = (m: number) => `${String(Math.round(m * 10) / 10).replace(".", ",")} m`;
const TIPO: Record<Combatente["tipo"], string> = { jogador: "jogador", aliado: "aliado", npc: "NPC", monstro: "inimigo", objeto: "objeto" };

export type EntradaDescricao = {
  grade: GradeCombate;
  combatentes: readonly Combatente[];
  zonas?: readonly Zona[];
  terreno?: ReadonlySet<string> | readonly string[];
  turnoId: string | null;
  selecionadoId?: string | null;
  regra?: RegraDiagonal;
};

/** Texto do mapa: tamanho, quem está onde (com distância até quem está na vez), zonas e terreno. Não revela o que o jogador não vê. */
export function descreverMapa(e: EntradaDescricao): string {
  const { grade, turnoId } = e;
  const regra = e.regra ?? "livro";
  const partes = [`Mapa de ${grade.colunas} colunas por ${grade.linhas} linhas; colunas em letras, linhas em números.`];
  const vez = e.combatentes.find((c) => c.id === turnoId);
  const noMapa = e.combatentes.filter((c) => c.pos);
  if (!noMapa.length) partes.push("Nenhum token no mapa.");
  for (const c of noMapa) {
    const linha = [`${c.nome} (${TIPO[c.tipo]}) em ${rotuloCelula(c.pos!)}`];
    if (c.id === turnoId) linha.push("na vez");
    if (c.derrotado) linha.push("derrotado");
    if (c.condicoes.length) linha.push(`condições: ${c.condicoes.join(", ")}`);
    if (vez?.pos && c.id !== vez.id) linha.push(`a ${fmt(distanciaMetros(vez.pos, c.pos!, regra, METROS_POR_CELULA))} de ${vez.nome}`);
    partes.push(linha.join(", ") + ".");
  }
  for (const z of e.zonas ?? []) partes.push(`Zona ${z.nome} (${z.forma}, ${fmt(z.metros)}) a partir de ${rotuloCelula(z.origem)}${z.terrenoDificil ? ", terreno difícil" : ""}.`);
  const n = e.terreno ? ("size" in e.terreno ? e.terreno.size : e.terreno.length) : 0;
  if (n) partes.push(`${n} célula(s) de terreno difícil.`);
  return partes.join(" ");
}

export type Atalho = { tecla: string; descricao: string };
/** Atalhos da tela do mestre e do jogador (a lista que aparece na ajuda). */
export const ATALHOS_MESTRE: readonly Atalho[] = [
  { tecla: "N", descricao: "Próximo turno" }, { tecla: "P", descricao: "Turno anterior" }, { tecla: "[ e ]", descricao: "Selecionar o combatente anterior ou o próximo da ordem" },
  { tecla: "Setas", descricao: "Mover o token selecionado uma célula" }, { tecla: "Esc", descricao: "Desmarcar" },
];
export const ATALHOS_JOGADOR: readonly Atalho[] = [
  { tecla: "Setas", descricao: "Mover seu token uma célula (dentro do alcance)" }, { tecla: "T", descricao: "Selecionar seu token" }, { tecla: "Esc", descricao: "Desmarcar" },
];

/** A tecla é uma seta? Devolve o deslocamento em células. */
export function setaParaDelta(tecla: string): Posicao | null {
  switch (tecla) {
    case "ArrowLeft": return { col: -1, row: 0 };
    case "ArrowRight": return { col: 1, row: 0 };
    case "ArrowUp": return { col: 0, row: -1 };
    case "ArrowDown": return { col: 0, row: 1 };
    default: return null;
  }
}
