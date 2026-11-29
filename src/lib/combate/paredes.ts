// Paredes e portas do combate, desenhadas nas ARESTAS da grade (entre duas células). Puro: base para luz e visão.
//
// Chave de aresta: "h:col,row" = aresta de cima da célula (separa row-1 de row); "v:col,row" = aresta da esquerda (separa col-1 de col).
// Valem as bordas do mapa: col 0..colunas-1 e row 0..linhas para "h"; col 0..colunas e row 0..linhas-1 para "v".

import type { GradeCombate, Posicao } from "./tipos";

/** `parede` e `porta` (fechada) bloqueiam passagem e visão; `aberta` deixa passar. */
export type TipoParede = "parede" | "porta" | "aberta";
export type Paredes = Record<string, TipoParede>;

export const MAX_PAREDES = 1200;
const TIPOS: readonly TipoParede[] = ["parede", "porta", "aberta"];

export const chaveAresta = (eixo: "h" | "v", col: number, row: number) => `${eixo}:${col},${row}`;

export function lerAresta(k: string): { eixo: "h" | "v"; col: number; row: number } | null {
  const m = /^([hv]):(\d{1,3}),(\d{1,3})$/.exec(k);
  return m ? { eixo: m[1] as "h" | "v", col: Number(m[2]), row: Number(m[3]) } : null;
}

export function arestaValida(k: string, grade: GradeCombate): boolean {
  const a = lerAresta(k);
  if (!a) return false;
  return a.eixo === "h" ? a.col < grade.colunas && a.row <= grade.linhas : a.col <= grade.colunas && a.row < grade.linhas;
}

/** Extremos da aresta em coordenadas de grade (cantos das células), para desenhar. */
export function extremosDaAresta(k: string): { x1: number; y1: number; x2: number; y2: number } | null {
  const a = lerAresta(k);
  if (!a) return null;
  return a.eixo === "h" ? { x1: a.col, y1: a.row, x2: a.col + 1, y2: a.row } : { x1: a.col, y1: a.row, x2: a.col, y2: a.row + 1 };
}

/** Aresta mais próxima de um ponto (em células, já descontada a calibração da grade); null fora do mapa. */
export function arestaDoPonto(x: number, y: number, grade: GradeCombate): string | null {
  if (x < 0 || y < 0 || x > grade.colunas || y > grade.linhas) return null;
  const col = Math.min(grade.colunas - 1, Math.floor(x));
  const row = Math.min(grade.linhas - 1, Math.floor(y));
  const fx = x - col;
  const fy = y - row;
  const dV = Math.min(fx, 1 - fx); // distância até uma linha vertical
  const dH = Math.min(fy, 1 - fy);
  const k = dV < dH ? chaveAresta("v", fx < 0.5 ? col : col + 1, row) : chaveAresta("h", col, fy < 0.5 ? row : row + 1);
  return arestaValida(k, grade) ? k : null;
}

/** Aresta que separa duas células vizinhas na vertical ou horizontal (null se não são vizinhas ortogonais). */
export function arestaEntre(a: Posicao, b: Posicao): string | null {
  if (a.row === b.row && Math.abs(a.col - b.col) === 1) return chaveAresta("v", Math.max(a.col, b.col), a.row);
  if (a.col === b.col && Math.abs(a.row - b.row) === 1) return chaveAresta("h", a.col, Math.max(a.row, b.row));
  return null;
}

export const bloqueia = (t: TipoParede | undefined) => t === "parede" || t === "porta";

/** Há parede ou porta fechada entre duas células vizinhas (ortogonais)? */
export function bloqueadoEntre(a: Posicao, b: Posicao, paredes: Paredes | undefined): boolean {
  const k = arestaEntre(a, b);
  return !!k && bloqueia(paredes?.[k]);
}

/** Alterna uma porta entre fechada e aberta; devolve o novo tipo (ou o mesmo se não for porta). */
export const alternarPorta = (t: TipoParede): TipoParede => (t === "porta" ? "aberta" : t === "aberta" ? "porta" : t);

/** Dados de fora (Firestore, importação): descarta chaves e tipos inválidos e limita a quantidade. */
export function sanearParedes(bruto: unknown, grade: GradeCombate): Paredes {
  if (!bruto || typeof bruto !== "object") return {};
  const out: Paredes = {};
  for (const [k, v] of Object.entries(bruto as Record<string, unknown>)) {
    if (Object.keys(out).length >= MAX_PAREDES) break;
    if (arestaValida(k, grade) && TIPOS.includes(v as TipoParede)) out[k] = v as TipoParede;
  }
  return out;
}
