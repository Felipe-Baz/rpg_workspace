// Monstro personalizado (homebrew do mestre): normalização/validação do que vem do formulário ou do Firestore.
// Puro e testado. Fica em `mesas/{id}/monstros/{id}`, no mesmo formato do catálogo (`Monstro`).
import { XP_POR_ND } from "./encontro.ts";
import { type AtaqueMonstro, type Atributos6, type Habilidade, type Monstro } from "./monstros.ts";

export const MAX_MONSTROS_PERSONALIZADOS = 200;
export const TAMANHOS: Monstro["tamanho"][] = ["Miúdo", "Pequeno", "Médio", "Grande", "Enorme", "Imenso"];
const ATRS: (keyof Atributos6)[] = ["for", "des", "con", "int", "sab", "car"];

/** "1/2" → 0,5; "3" → 3. `null` se não for um ND do livro. */
export function ndParaNumero(nd: string): number | null {
  if (!(nd in XP_POR_ND)) return null;
  const [a, b] = nd.split("/").map(Number);
  return b ? a / b : a;
}

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const inteiro = (v: unknown, min: number, max: number, padrao: number) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : padrao;
};
const habilidades = (v: unknown, max = 20): Habilidade[] =>
  Array.isArray(v) ? v.slice(0, max).map((h) => ({ nome: texto((h as Habilidade)?.nome, 80), texto: texto((h as Habilidade)?.texto, 2000) })).filter((h) => h.nome) : [];

/**
 * Devolve o monstro limpo (limites, tipos e XP pelo ND) ou `null` quando faltam o nome ou o ND. Nunca confia no `id` de fora:
 * o chamador passa o id (sempre com prefixo `custom-`). Aceita o que já passou por aqui (idempotente).
 */
export function normalizarMonstro(raw: unknown, id: string): Monstro | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const nome = texto(r.nome, 80);
  const nd = texto(r.nd, 5);
  const ndNum = ndParaNumero(nd);
  if (!nome || ndNum === null || !id.startsWith("custom-")) return null;
  const at = (r.atributos ?? {}) as Record<string, unknown>;
  const atributos = Object.fromEntries(ATRS.map((k) => [k, inteiro(at[k], 1, 30, 10)])) as Atributos6;
  const salv = (r.salvaguardas ?? {}) as Record<string, unknown>;
  const salvaguardas: Monstro["salvaguardas"] = {};
  for (const k of ATRS) if (salv[k] !== undefined && salv[k] !== "" && salv[k] !== null) salvaguardas[k] = inteiro(salv[k], -10, 30, 0);
  const per = (r.pericias ?? {}) as Record<string, unknown>;
  const pericias: Record<string, number> = {};
  for (const [k, v] of Object.entries(per).slice(0, 20)) if (k.trim()) pericias[k.trim().slice(0, 40)] = inteiro(v, -10, 30, 0);
  const ataques: AtaqueMonstro[] = (Array.isArray(r.ataques) ? r.ataques : []).slice(0, 20).map((a) => {
    const x = a as Record<string, unknown>;
    return { nome: texto(x.nome, 80), bonus: inteiro(x.bonus, -10, 30, 0), alcance: texto(x.alcance, 60), dano: texto(x.dano, 30), bonusDano: inteiro(x.bonusDano, -20, 60, 0), tipoDano: texto(x.tipoDano, 40) };
  }).filter((a) => a.nome);
  const pvDado = texto(r.pvDado, 20).replace(/\s+/g, "");
  const pv = inteiro(r.pv, 1, 9999, 1);
  const ca = inteiro(r.ca, 0, 40, 10);
  const tam = TAMANHOS.includes(r.tamanho as Monstro["tamanho"]) ? (r.tamanho as Monstro["tamanho"]) : "Médio";
  const m: Monstro = {
    id, nome, tamanho: tam, tipo: texto(r.tipo, 60) || "Monstruosidade", tendencia: texto(r.tendencia, 60), nd, ndNum, xp: XP_POR_ND[nd],
    ca, caTexto: texto(r.caTexto, 60) || String(ca), pv, pvTexto: texto(r.pvTexto, 60) || (pvDado ? `${pv} (${pvDado})` : String(pv)), pvDado,
    deslocamento: texto(r.deslocamento, 80) || "9 m", atributos, salvaguardas, pericias,
    sentidos: texto(r.sentidos, 120), idiomas: texto(r.idiomas, 120) || "—",
    tracos: habilidades(r.tracos), ataques, acoes: habilidades(r.acoes), reacoes: habilidades(r.reacoes), personalizado: true,
  };
  for (const k of ["resistencias", "vulnerabilidades", "imunidades", "imunidadesCondicao"] as const) { const t = texto(r[k], 200); if (t) m[k] = t; }
  const l = r.lendarias as { intro?: unknown; acoes?: unknown } | undefined;
  if (l && Array.isArray(l.acoes) && l.acoes.length) {
    m.lendarias = { intro: texto(l.intro, 1000), acoes: l.acoes.slice(0, 10).map((a) => ({ nome: texto((a as Habilidade).nome, 80), texto: texto((a as Habilidade).texto, 2000), custo: inteiro((a as { custo?: unknown }).custo, 1, 3, 1) })).filter((a) => a.nome) };
    if (!m.lendarias.acoes.length) delete m.lendarias;
  }
  return m;
}

export const novoIdPersonalizado = () => `custom-${crypto.randomUUID()}`;

/** Cópia editável de um monstro (do livro ou da mesa) com id novo. */
export function duplicarMonstro(m: Monstro, id = novoIdPersonalizado()): Monstro {
  const copia = normalizarMonstro({ ...m, nome: `${m.nome} (variante)`, nd: m.nd in XP_POR_ND ? m.nd : "0" }, id);
  return copia ?? { ...m, id, nome: `${m.nome} (variante)`, personalizado: true };
}

/** Monstro em branco para o formulário "Novo". */
export const monstroEmBranco = (id = novoIdPersonalizado()): Monstro => normalizarMonstro({ nome: "Novo monstro", nd: "1/4", ca: 12, pv: 11, pvDado: "2d8+2", atributos: {} }, id)!;
