// Geometria da grade do combate (grade quadrada): distâncias, ocupação por tamanho, caminho mais curto com terreno
// difícil e alcance de movimento. Puro e testado. Hex fica para depois (ver docs/planejamento/FUTURE_CHANGES.md).
// Posição de um token = célula do canto superior esquerdo da pegada; tokens grandes ocupam um quadrado `tam × tam`.

export type Cel = { col: number; row: number };
export type Dim = { colunas: number; linhas: number };
/** "livro": toda diagonal vale 1 célula (regra básica); "5-10-5": diagonais alternam 1 e 2; "euclidiana": distância real. */
export type RegraDiagonal = "livro" | "5-10-5" | "euclidiana";

export const METROS_POR_CELULA = 1.5;
export const chave = (c: Cel) => `${c.col},${c.row}`;
export const deChave = (k: string): Cel => { const [col, row] = k.split(",").map(Number); return { col, row }; };

/** Células que a criatura ocupa: Miúdo a Médio = 1; Grande = 2×2; Enorme = 3×3; Imenso = 4×4. */
export function tamanhoEmCelulas(tamanho: string): number {
  return ({ Miúdo: 1, Pequeno: 1, Médio: 1, Grande: 2, Enorme: 3, Imenso: 4 } as Record<string, number>)[tamanho] ?? 1;
}

/** Pegada (todas as células) de um token de `tam` células com o canto em `origem`. */
export function pegada(origem: Cel, tam = 1): Cel[] {
  const out: Cel[] = [];
  for (let r = 0; r < tam; r++) for (let c = 0; c < tam; c++) out.push({ col: origem.col + c, row: origem.row + r });
  return out;
}

export const cabeNaGrade = (origem: Cel, tam: number, g: Dim) => origem.col >= 0 && origem.row >= 0 && origem.col + tam <= g.colunas && origem.row + tam <= g.linhas;

/** Distância em células entre dois pontos da grade (de centro a centro para tokens de mesmo tamanho). */
export function distanciaCelulas(a: Cel, b: Cel, regra: RegraDiagonal = "livro"): number {
  const dx = Math.abs(a.col - b.col);
  const dy = Math.abs(a.row - b.row);
  const diag = Math.min(dx, dy);
  const reta = Math.max(dx, dy) - diag;
  if (regra === "euclidiana") return Math.hypot(dx, dy);
  if (regra === "5-10-5") return reta + diag + Math.floor(diag / 2); // a 2ª, 4ª… diagonal custa 2
  return reta + diag; // livro: Chebyshev
}

export const distanciaMetros = (a: Cel, b: Cel, regra: RegraDiagonal = "livro", metrosPorCelula = METROS_POR_CELULA) => distanciaCelulas(a, b, regra) * metrosPorCelula;

/** Menor distância entre as pegadas de dois tokens (para alcance: adjacente = 1 célula). */
export function distanciaEntrePegadas(a: Cel, tamA: number, b: Cel, tamB: number, regra: RegraDiagonal = "livro"): number {
  let min = Infinity;
  for (const p of pegada(a, tamA)) for (const q of pegada(b, tamB)) min = Math.min(min, distanciaCelulas(p, q, regra));
  return min;
}

/** Deslocamento em metros de um texto como "9 m", "9 m, voo 18 m" ou "30 pés" (usa o primeiro valor; 0 se não achar). */
export function deslocamentoEmMetros(texto: string): number {
  const m = /(\d+(?:[.,]\d+)?)\s*(m\b|metros?|pés?|ft)/i.exec(texto ?? "");
  if (!m) return 0;
  const n = Number(m[1].replace(",", "."));
  return /p[eé]s?|ft/i.test(m[2]) ? Math.round(n * 0.3 * 10) / 10 : n;
}

export type OpcoesCaminho = {
  grade: Dim;
  tam?: number;
  regra?: RegraDiagonal;
  /** Células onde o token não pode estar em momento algum (paredes, criaturas hostis). */
  bloqueadas?: ReadonlySet<string>;
  /** Terreno difícil: cada célula entrada custa o dobro. */
  dificeis?: ReadonlySet<string>;
  /** Custo máximo em células (corta a busca). */
  limite?: number;
};

const VIZ: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * Custo mínimo (em células) para cada origem alcançável a partir de `inicio`. Cada passo custa 1 (2 em terreno difícil);
 * diagonal custa 1 na regra do livro, 1,5 em "5-10-5" (média da alternância) e √2 na euclidiana. Dijkstra simples
 * (a grade é pequena). O terreno difícil de um token grande vale se QUALQUER célula da nova pegada for difícil.
 */
export function custosDeMovimento(inicio: Cel, o: OpcoesCaminho): Map<string, number> {
  const tam = o.tam ?? 1;
  const diag = o.regra === "euclidiana" ? Math.SQRT2 : o.regra === "5-10-5" ? 1.5 : 1;
  const limite = o.limite ?? Infinity;
  const custo = new Map<string, number>([[chave(inicio), 0]]);
  const fila: { c: Cel; custo: number }[] = [{ c: inicio, custo: 0 }];
  while (fila.length) {
    fila.sort((a, b) => a.custo - b.custo);
    const atual = fila.shift()!;
    if (atual.custo > (custo.get(chave(atual.c)) ?? Infinity)) continue;
    for (const [dc, dr] of VIZ) {
      const n = { col: atual.c.col + dc, row: atual.c.row + dr };
      if (!cabeNaGrade(n, tam, o.grade)) continue;
      const celulas = pegada(n, tam);
      if (o.bloqueadas && celulas.some((x) => o.bloqueadas!.has(chave(x)))) continue;
      const base = dc !== 0 && dr !== 0 ? diag : 1;
      const dificil = !!o.dificeis && celulas.some((x) => o.dificeis!.has(chave(x)));
      const novo = atual.custo + base * (dificil ? 2 : 1);
      if (novo > limite + 1e-9) continue;
      if (novo < (custo.get(chave(n)) ?? Infinity) - 1e-9) {
        custo.set(chave(n), novo);
        fila.push({ c: n, custo: novo });
      }
    }
  }
  return custo;
}

/** Células onde o token pode PARAR com o movimento restante (`metros`), já sem as ocupadas por outros tokens. */
export function alcanceDeMovimento(inicio: Cel, metros: number, o: OpcoesCaminho & { ocupadas?: ReadonlySet<string>; metrosPorCelula?: number }): Map<string, number> {
  const porCel = o.metrosPorCelula ?? METROS_POR_CELULA;
  const limite = Math.floor((metros / porCel) * 1e6) / 1e6;
  const todos = custosDeMovimento(inicio, { ...o, limite });
  const out = new Map<string, number>();
  for (const [k, v] of todos) {
    if (k === chave(inicio)) continue;
    if (o.ocupadas && pegada(deChave(k), o.tam ?? 1).some((x) => o.ocupadas!.has(chave(x)))) continue;
    out.set(k, v);
  }
  return out;
}

/** Células ocupadas por um conjunto de tokens (cada um com pegada `tam`). */
export function celulasOcupadas(tokens: readonly { pos: Cel | null; tam?: number }[], ignorar?: number): Set<string> {
  const s = new Set<string>();
  tokens.forEach((t, i) => { if (t.pos && i !== ignorar) for (const c of pegada(t.pos, t.tam ?? 1)) s.add(chave(c)); });
  return s;
}
