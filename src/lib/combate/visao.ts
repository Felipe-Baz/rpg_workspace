// Visão e névoa de guerra do combate. Puro (testado).
//
// Quem vê: os tokens do grupo (jogadores e aliados). Uma célula é VISÍVEL se de alguma origem há linha reta livre
// até algum ponto da célula sem cruzar parede ou porta fechada (porta aberta é um vão: dá o cone de visão pela porta).
// Iluminação e alcance de visão não existem ainda: dentro de uma sala, vê-se tudo o que as paredes deixam ver.
// Célula já vista fica EXPLORADA (memória): aparece escurecida, sem tokens inimigos. As nunca vistas ficam em breu.

import type { Combatente, GradeCombate } from "./tipos.ts";
import { bloqueia, lerAresta, type Paredes } from "./paredes.ts";

export type Ponto = { x: number; y: number };
const EPS = 1e-9;
/** Pontos de amostra dentro de uma célula (centro e quatro cantos recuados): espiar por uma porta revela a parte alcançada. */
const AMOSTRAS: readonly Ponto[] = [{ x: 0.5, y: 0.5 }, { x: 0.15, y: 0.15 }, { x: 0.85, y: 0.15 }, { x: 0.15, y: 0.85 }, { x: 0.85, y: 0.85 }];

type Muro = { fixo: number; a: number; b: number };

/** Separa as arestas que bloqueiam em verticais (x fixo, de y a..b) e horizontais (y fixo, de x a..b). */
function muros(paredes: Paredes | undefined): { v: Muro[]; h: Muro[] } {
  const v: Muro[] = [];
  const h: Muro[] = [];
  for (const [k, t] of Object.entries(paredes ?? {})) {
    if (!bloqueia(t)) continue;
    const e = lerAresta(k);
    if (!e) continue;
    if (e.eixo === "v") v.push({ fixo: e.col, a: e.row, b: e.row + 1 });
    else h.push({ fixo: e.row, a: e.col, b: e.col + 1 });
  }
  return { v, h };
}

/** O segmento p→q toca algum muro? (toque na ponta conta: vale errar para o lado de não ver). */
function cortado(p: Ponto, q: Ponto, m: { v: Muro[]; h: Muro[] }): boolean {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const minX = Math.min(p.x, q.x), maxX = Math.max(p.x, q.x), minY = Math.min(p.y, q.y), maxY = Math.max(p.y, q.y);
  if (Math.abs(dx) > EPS) {
    for (const w of m.v) {
      if (w.fixo < minX - EPS || w.fixo > maxX + EPS || w.b < minY - EPS || w.a > maxY + EPS) continue;
      const y = p.y + ((w.fixo - p.x) / dx) * dy;
      if (y >= w.a - EPS && y <= w.b + EPS) return true;
    }
  }
  if (Math.abs(dy) > EPS) {
    for (const w of m.h) {
      if (w.fixo < minY - EPS || w.fixo > maxY + EPS || w.b < minX - EPS || w.a > maxX + EPS) continue;
      const x = p.x + ((w.fixo - p.y) / dy) * dx;
      if (x >= w.a - EPS && x <= w.b + EPS) return true;
    }
  }
  return false;
}

/** Centro da célula de origem do token (a primeira célula da pegada). */
export const origemDoCombatente = (c: Pick<Combatente, "pos">): Ponto | null => (c.pos ? { x: c.pos.col + 0.5, y: c.pos.row + 0.5 } : null);

/** Quem enxerga pelo grupo: jogadores e aliados em campo. */
export const fontesDeVisao = (cs: readonly Combatente[]): Ponto[] =>
  cs.filter((c) => (c.tipo === "jogador" || c.tipo === "aliado") && !c.derrotado && c.pos).map((c) => origemDoCombatente(c)!);

/** Células ("col,row") que alguma das origens enxerga agora. */
export function celulasVisiveis(origens: readonly Ponto[], grade: GradeCombate, paredes: Paredes | undefined): Set<string> {
  const vis = new Set<string>();
  const m = muros(paredes);
  for (const o of origens) {
    for (let row = 0; row < grade.linhas; row++) {
      for (let col = 0; col < grade.colunas; col++) {
        const k = `${col},${row}`;
        if (vis.has(k)) continue;
        if (Math.floor(o.x) === col && Math.floor(o.y) === row) { vis.add(k); continue; }
        if (AMOSTRAS.some((s) => !cortado(o, { x: col + s.x, y: row + s.y }, m))) vis.add(k);
      }
    }
  }
  return vis;
}

/** Faixas horizontais contíguas ("col,row,largura") das células da grade que satisfazem `quer`: poucas peças para desenhar a névoa. */
export function faixas(grade: GradeCombate, quer: (k: string) => boolean): { col: number; row: number; larg: number }[] {
  const out: { col: number; row: number; larg: number }[] = [];
  for (let row = 0; row < grade.linhas; row++) {
    let ini = -1;
    for (let col = 0; col <= grade.colunas; col++) {
      const sim = col < grade.colunas && quer(`${col},${row}`);
      if (sim && ini < 0) ini = col;
      if (!sim && ini >= 0) { out.push({ col: ini, row, larg: col - ini }); ini = -1; }
    }
  }
  return out;
}

/** Algum pedaço da pegada do token está numa célula visível? Tokens do grupo aparecem sempre. */
export function tokenAparece(c: Pick<Combatente, "pos" | "tam" | "tipo">, visiveis: ReadonlySet<string>): boolean {
  if (c.tipo === "jogador" || c.tipo === "aliado") return true;
  if (!c.pos) return false;
  const t = c.tam ?? 1;
  for (let dr = 0; dr < t; dr++) for (let dc = 0; dc < t; dc++) if (visiveis.has(`${c.pos.col + dc},${c.pos.row + dr}`)) return true;
  return false;
}

/** Une o que já foi explorado ao que se vê agora; devolve o mesmo conjunto se nada mudou. */
export function somarExplorado(antes: ReadonlySet<string>, visiveis: ReadonlySet<string>): ReadonlySet<string> {
  let novo: Set<string> | null = null;
  for (const k of visiveis) if (!antes.has(k)) (novo ??= new Set(antes)).add(k);
  return novo ?? antes;
}
