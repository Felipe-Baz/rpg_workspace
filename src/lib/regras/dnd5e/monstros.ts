// Bestiário (Manual dos Monstros): tipos, busca e números derivados. O catálogo estático é gerado por
// `scripts/dnd5e/gerar-monstros.mjs` em `src/data/dnd5e/mm/monstros.json`; o combate só guarda o `monstroId`.
// Puro (a carga do JSON é dinâmica em `carregarMonstros`).

export type Atributos6 = { for: number; des: number; con: number; int: number; sab: number; car: number };
export type AtaqueMonstro = { nome: string; bonus: number; alcance: string; dano: string; bonusDano: number; tipoDano: string };
export type Habilidade = { nome: string; texto: string };

export type Monstro = {
  id: string;
  nome: string;
  tamanho: "Miúdo" | "Pequeno" | "Médio" | "Grande" | "Enorme" | "Imenso";
  tipo: string;
  tendencia: string;
  nd: string;
  ndNum: number;
  xp: number;
  ca: number;
  caTexto: string;
  pv: number;
  pvTexto: string;
  /** Dado de vida do livro ("18d10+36"); vazio quando o texto original não traz. */
  pvDado: string;
  deslocamento: string;
  atributos: Atributos6;
  salvaguardas: Partial<Record<keyof Atributos6, number>>;
  pericias: Record<string, number>;
  resistencias?: string;
  vulnerabilidades?: string;
  imunidades?: string;
  imunidadesCondicao?: string;
  sentidos: string;
  idiomas: string;
  tracos: Habilidade[];
  ataques: AtaqueMonstro[];
  acoes: Habilidade[];
  reacoes: Habilidade[];
  lendarias?: { intro: string; acoes: (Habilidade & { custo: number })[] };
  /** Monstro criado/duplicado pelo mestre (fica na mesa). */
  personalizado?: boolean;
};

let cache: Promise<Monstro[]> | undefined;
/** Carrega o catálogo só na primeira chamada (≈700 KB; não pesa nas telas que não usam o bestiário). */
export function carregarMonstros(): Promise<Monstro[]> {
  cache ??= import("../../../data/dnd5e/mm/monstros.json").then((m) => (m.default ?? m) as unknown as Monstro[]);
  return cache;
}

export const modAtributo = (valor: number) => Math.floor((valor - 10) / 2);
export const comSinal = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

/** Bônus de proficiência pelo ND (tabela do Guia do Mestre). */
export function bonusPorND(nd: number): number {
  if (nd < 5) return 2;
  if (nd < 9) return 3;
  if (nd < 13) return 4;
  if (nd < 17) return 5;
  if (nd < 21) return 6;
  if (nd < 25) return 7;
  if (nd < 29) return 8;
  return 9;
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export type FiltroMonstros = { busca?: string; ndMin?: number; ndMax?: number; tipo?: string; tamanho?: string };

/** Busca por nome (sem acento, qualquer parte) e filtros de ND, tipo e tamanho. Ordem: ND e nome. */
export function filtrarMonstros(lista: readonly Monstro[], f: FiltroMonstros): Monstro[] {
  const q = semAcento(f.busca ?? "").trim();
  return lista
    .filter((m) => (!q || semAcento(m.nome).includes(q)) && (f.ndMin === undefined || m.ndNum >= f.ndMin) && (f.ndMax === undefined || m.ndNum <= f.ndMax)
      && (!f.tipo || m.tipo.split(/[\s(]/)[0] === f.tipo) && (!f.tamanho || m.tamanho === f.tamanho))
    .sort((a, b) => a.ndNum - b.ndNum || a.nome.localeCompare(b.nome, "pt"));
}

/** "18d10+36" → { n, faces, bonus }. */
export function lerDadoDeVida(dado: string): { n: number; faces: number; bonus: number } | null {
  const m = /^(\d+)d(\d+)(?:([+\-–−])(\d+))?$/.exec(dado.replace(/\s+/g, ""));
  if (!m) return null;
  return { n: Number(m[1]), faces: Number(m[2]), bonus: m[4] ? (m[3] === "+" ? 1 : -1) * Number(m[4]) : 0 };
}

/** PV do combatente: média do livro ou rolagem do dado de vida (`rng` devolve [0,1)). Mínimo 1. */
export function pvDoMonstro(m: Pick<Monstro, "pv" | "pvDado">, modo: "media" | "rolagem", rng: () => number = Math.random): number {
  const d = lerDadoDeVida(m.pvDado);
  if (modo === "media" || !d) return m.pv;
  let total = d.bonus;
  for (let i = 0; i < d.n; i++) total += 1 + Math.floor(rng() * d.faces);
  return Math.max(1, total);
}

/** Bônus de iniciativa = modificador de Destreza. */
export const iniciativaDoMonstro = (m: Pick<Monstro, "atributos">) => modAtributo(m.atributos.des);

/** Tipos de criatura presentes (primeira palavra), para o filtro. */
export const tiposDe = (lista: readonly Monstro[]) => [...new Set(lista.map((m) => m.tipo.split(/[\s(]/)[0]))].sort((a, b) => a.localeCompare(b, "pt"));

/**
 * Confere a consistência interna do catálogo (ND × XP, PV × dado de vida, atributos) e devolve as divergências.
 * Divergências são do próprio livro ou da conversão do PDF: servem de relatório, não de erro.
 */
export function validarMonstro(m: Monstro, xpPorND: Record<string, number>): string[] {
  const out: string[] = [];
  if (xpPorND[m.nd] !== undefined && m.xp !== xpPorND[m.nd]) out.push(`XP ${m.xp} difere do esperado para ND ${m.nd} (${xpPorND[m.nd]})`);
  const d = lerDadoDeVida(m.pvDado);
  if (d) {
    const media = Math.floor((d.n * (d.faces + 1)) / 2) + d.bonus;
    if (Math.abs(media - m.pv) > 1) out.push(`PV ${m.pv} difere da média do dado ${m.pvDado} (${media})`);
  }
  for (const [k, v] of Object.entries(m.atributos)) if (!(v >= 1 && v <= 30)) out.push(`atributo ${k} fora de 1–30 (${v})`);
  return out;
}
