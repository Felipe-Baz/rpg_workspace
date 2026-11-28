// Áreas de magia sobre a grade quadrada (esfera, cilindro, cubo, cone, linha): quais células e quais tokens ficam dentro.
// Puro e testado. Hex fica para depois. `metros` do catálogo: esfera/cilindro = raio; cubo = lado; cone/linha = comprimento.

import { cabeNaGrade, chave, distanciaEntrePegadas, METROS_POR_CELULA, pegada, type Cel, type Dim, type RegraDiagonal } from "./grade.ts";

export type FormaArea = "esfera" | "cilindro" | "cubo" | "cone" | "linha";
export type AreaMagia = { forma: FormaArea; metros: number };
export type AreaPosicionada = AreaMagia & { origem: Cel; /** cone e linha: célula para onde apontam */ direcao?: Cel };

export const FORMAS: readonly FormaArea[] = ["esfera", "cilindro", "cubo", "cone", "linha"];
export const ehForma = (f: string): f is FormaArea => (FORMAS as readonly string[]).includes(f);

/** De onde a área parte: cone, linha e "Pessoal" saem do conjurador; as demais, de um ponto escolhido no alcance. */
export type OrigemArea = "conjurador" | "ponto";
export function origemDaArea(forma: FormaArea, alcanceTexto: string): OrigemArea {
  return forma === "cone" || forma === "linha" || /^pessoal/i.test(alcanceTexto.trim()) ? "conjurador" : "ponto";
}

export type AlcanceMagia = { tipo: "pessoal" | "toque" | "metros" | "visao" | "ilimitado"; metros: number };
/** "45 metros" → 45; "1,5 quilômetro" → 1500; "Toque" → 1,5 m; "Pessoal (cone de 18 metros)" → pessoal; "Visão"/"Ilimitado" sem limite. */
export function alcanceDaMagia(texto: string): AlcanceMagia {
  const t = texto.trim().toLowerCase();
  if (t.startsWith("pessoal")) return { tipo: "pessoal", metros: 0 };
  if (t.startsWith("toque")) return { tipo: "toque", metros: METROS_POR_CELULA };
  if (t.startsWith("vis")) return { tipo: "visao", metros: Infinity };
  if (t.startsWith("ilimitado")) return { tipo: "ilimitado", metros: Infinity };
  const m = /(\d+(?:[.,]\d+)?)\s*(quil[oô]metros?|km|metros?|m\b)/.exec(t);
  if (!m) return { tipo: "metros", metros: 0 };
  const n = Number(m[1].replace(",", "."));
  return { tipo: "metros", metros: /quil|km/.test(m[2]) ? n * 1000 : n };
}

/** O ponto escolhido está no alcance? Pessoal exige o próprio conjurador; Toque, adjacente. */
export function noAlcance(a: AlcanceMagia, conjurador: Cel, tamConj: number, ponto: Cel, regra: RegraDiagonal = "livro"): boolean {
  if (a.tipo === "visao" || a.tipo === "ilimitado") return true;
  const d = distanciaEntrePegadas(conjurador, tamConj, ponto, 1, regra);
  if (a.tipo === "pessoal") return d === 0;
  return d * METROS_POR_CELULA <= a.metros + 1e-9;
}

/**
 * Células cobertas. Os centros das células decidem (esfera/cilindro: distância ≤ raio; cubo: quadrado em volta da origem;
 * cone: largura igual à distância; linha: 1 célula de largura). A célula de origem entra nas áreas de ponto, mas não em
 * cone e linha (partem do conjurador). Só células dentro da grade.
 */
export function celulasDaArea(a: AreaPosicionada, grade: Dim, metrosPorCelula = METROS_POR_CELULA): Set<string> {
  const out = new Set<string>();
  const r = a.metros / metrosPorCelula; // em células
  const o = a.origem;
  const poe = (col: number, row: number) => { if (cabeNaGrade({ col, row }, 1, grade)) out.add(chave({ col, row })); };

  if (a.forma === "esfera" || a.forma === "cilindro") {
    const k = Math.ceil(r);
    for (let dc = -k; dc <= k; dc++) for (let dr = -k; dr <= k; dr++) if (Math.hypot(dc, dr) <= r + 1e-9) poe(o.col + dc, o.row + dr);
  } else if (a.forma === "cubo") {
    const lado = Math.max(1, Math.round(r));
    const ini = -Math.floor((lado - 1) / 2);
    for (let dc = ini; dc < ini + lado; dc++) for (let dr = ini; dr < ini + lado; dr++) poe(o.col + dc, o.row + dr);
  } else {
    const alvo = a.direcao ?? { col: o.col + 1, row: o.row };
    let vx = alvo.col - o.col;
    let vy = alvo.row - o.row;
    const n = Math.hypot(vx, vy);
    if (n === 0) return out;
    vx /= n; vy /= n;
    const k = Math.ceil(r);
    for (let dc = -k; dc <= k; dc++) for (let dr = -k; dr <= k; dr++) {
      const d = dc * vx + dr * vy; // ao longo da direção
      const p = Math.abs(dc * vy - dr * vx); // lateral
      if (d <= 1e-9 || d > r + 1e-9) continue;
      if (a.forma === "cone" ? p <= d / 2 + 1e-9 : p <= 0.5 + 1e-9) poe(o.col + dc, o.row + dr);
    }
  }
  return out;
}

export type RegraToque = "centro" | "qualquer";
export type TokenArea = { id: string; pos: Cel | null; tam?: number };

/** Tokens tocados pela área: "qualquer" = alguma célula da pegada dentro; "centro" = a célula central da pegada dentro. */
export function tokensNaArea(tokens: readonly TokenArea[], celulas: ReadonlySet<string>, regra: RegraToque = "qualquer"): string[] {
  return tokens.filter((t) => {
    if (!t.pos) return false;
    const tam = t.tam ?? 1;
    if (regra === "centro") return celulas.has(chave({ col: t.pos.col + Math.floor((tam - 1) / 2), row: t.pos.row + Math.floor((tam - 1) / 2) }));
    return pegada(t.pos, tam).some((c) => celulas.has(chave(c)));
  }).map((t) => t.id);
}
