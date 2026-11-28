// Ações do turno e resolução de ataques no combate (Fase 4): economia de ação, ações padrão, vantagem/desvantagem explicada,
// acerto/erro/crítico, dano com defesas de monstro, ataque de oportunidade, recarga, usos por dia e ações lendárias.
// Puro e testado; a interface e o Firestore ficam em components/combate e lib/combate.

import { condicaoDe, TIPOS_DE_DANO, type Defesas } from "./combate.ts";
import { distanciaEntrePegadas, type Cel } from "./grade.ts";

// ============================ economia ============================
/** `true` = já gasto neste turno. A reação reinicia no início do PRÓPRIO turno. */
export type Economia = { acao: boolean; bonus: boolean; reacao: boolean };
export const ECONOMIA_NOVA: Economia = { acao: false, bonus: false, reacao: false };

export type AcaoPadrao = { id: string; nome: string; custo: "acao" | "bonus"; resumo: string; /** efeito que dura até o início do próximo turno do combatente */ efeito?: "correndo" | "desengajando" | "esquivando" };
export const ACOES_PADRAO: AcaoPadrao[] = [
  { id: "correr", nome: "Correr", custo: "acao", efeito: "correndo", resumo: "Ganha movimento extra igual ao deslocamento neste turno." },
  { id: "desengajar", nome: "Desengajar", custo: "acao", efeito: "desengajando", resumo: "Seu movimento não provoca ataques de oportunidade neste turno." },
  { id: "esquivar", nome: "Esquivar", custo: "acao", efeito: "esquivando", resumo: "Ataques contra você têm desvantagem até o início do seu próximo turno." },
  { id: "ajudar", nome: "Ajudar", custo: "acao", resumo: "Dá vantagem a um aliado no próximo teste ou ataque contra a criatura a 1,5 m de você." },
  { id: "esconder", nome: "Esconder", custo: "acao", resumo: "Teste de Destreza (Furtividade) para se esconder." },
  { id: "preparar", nome: "Preparar", custo: "acao", resumo: "Define um gatilho; sua reação dispara a ação quando ele ocorrer." },
  { id: "procurar", nome: "Procurar", custo: "acao", resumo: "Teste de Sabedoria (Percepção ou Investigação) para achar algo." },
  { id: "usar-objeto", nome: "Usar objeto", custo: "acao", resumo: "Usa um objeto além da interação gratuita do turno." },
];
export const ROTULO_EFEITO: Record<string, string> = { correndo: "Correndo", desengajando: "Desengajando", esquivando: "Esquivando" };

/** O que se zera quando o turno de um combatente começa. */
export const reinicioDoTurno = () => ({ economia: { ...ECONOMIA_NOVA }, efeitos: [] as string[], movUsado: 0, movExtra: 0 });

// ============================ vantagem e desvantagem ============================
export type EntradaModo = {
  /** Ids de condição do atacante (quando só se tem isto; com a ficha, use `extras`). */
  condicoesAtacante?: readonly string[];
  /** Motivos já calculados para o atacante (ex.: `modoDaJogada` da ficha: condições, exaustão, armadura, características). */
  extras?: { vantagens?: readonly string[]; desvantagens?: readonly string[] };
  condicoesAlvo: readonly string[];
  /** Efeitos de turno do alvo (esquivando). */
  efeitosAlvo?: readonly string[];
  /** Ataque à distância (não corpo a corpo). */
  distancia: boolean;
  /** Atacante e alvo a 1,5 m um do outro. */
  adjacente: boolean;
  /** Há uma criatura hostil a 1,5 m do atacante (afeta ataques à distância). */
  hostilAdjacenteAoAtacante?: boolean;
};
export type ModoAtaque = { modo: "v" | "d" | null; vantagens: string[]; desvantagens: string[]; /** Acerto a 1,5 m é crítico (alvo paralisado ou inconsciente). */ critAuto: boolean };

/** Combina as fontes de vantagem e desvantagem; qualquer vantagem com qualquer desvantagem se anulam (regra do livro). */
export function modoDoAtaque(e: EntradaModo): ModoAtaque {
  const vant: string[] = [];
  const desv: string[] = [];
  let critAuto = false;
  vant.push(...(e.extras?.vantagens ?? []));
  desv.push(...(e.extras?.desvantagens ?? []));
  for (const id of e.condicoesAtacante ?? []) {
    const c = condicaoDe(id);
    if (c?.efeitos.ataqueDesv) desv.push(`atacante ${c.nome.toLowerCase()}`);
    if (c?.efeitos.ataqueVant) vant.push(`atacante ${c.nome.toLowerCase()}`);
  }
  for (const id of e.condicoesAlvo) {
    const c = condicaoDe(id);
    if (!c) continue;
    const ef = c.efeitos;
    if (ef.contraVant === true) vant.push(`alvo ${c.nome.toLowerCase()}`);
    if (ef.contraVant === "proximo") (e.adjacente ? vant : desv).push(e.adjacente ? `alvo ${c.nome.toLowerCase()} a 1,5 m` : `alvo ${c.nome.toLowerCase()}, de longe`);
    if (ef.contraDesv) desv.push(`alvo ${c.nome.toLowerCase()}`);
    if (ef.critProximo && e.adjacente) critAuto = true;
  }
  if (e.efeitosAlvo?.includes("esquivando")) desv.push("alvo esquivando");
  if (e.distancia && e.hostilAdjacenteAoAtacante) desv.push("ataque à distância com hostil a 1,5 m");
  const modo = vant.length && desv.length ? null : vant.length ? "v" : desv.length ? "d" : null;
  return { modo, vantagens: [...new Set(vant)], desvantagens: [...new Set(desv)], critAuto };
}

// ============================ acerto ============================
export type ResultadoAtaque = { natural: number; total: number; acerto: boolean; critico: boolean; falhaCritica: boolean };

/** `naturais` = d20 rolados (dois com vantagem ou desvantagem). 20 natural sempre acerta e é crítico; 1 natural sempre erra. */
export function resolverAtaque(o: { naturais: readonly number[]; modo: "v" | "d" | null; bonus: number; ca: number; critAuto?: boolean }): ResultadoAtaque {
  const [a, b = a] = o.naturais;
  const natural = o.modo === "v" ? Math.max(a, b) : o.modo === "d" ? Math.min(a, b) : a;
  const total = natural + o.bonus;
  const falhaCritica = natural === 1;
  const acerto = natural === 20 || (!falhaCritica && total >= o.ca);
  return { natural, total, acerto, critico: acerto && (natural === 20 || !!o.critAuto), falhaCritica };
}

// ============================ dano ============================
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const ALIAS: Record<string, string> = { contundente: "concussão", eletrico: "elétrico", "eletrico ": "elétrico" };

/** Tipos de dano citados num trecho ("ácido, elétrico e fogo"). */
function tiposEm(trecho: string): string[] {
  const t = norm(trecho);
  const achados = TIPOS_DE_DANO.filter((d) => t.includes(norm(d)));
  for (const [apelido, real] of Object.entries(ALIAS)) if (t.includes(apelido.trim()) && !achados.includes(real)) achados.push(real);
  return achados;
}

/** Defesas de um monstro a partir do texto do livro. Trechos "de ataques não-mágicos…" não viram defesa automática: vão em `condicionais`. */
export function defesasDoMonstro(m: { resistencias?: string; vulnerabilidades?: string; imunidades?: string }): { defesas: Defesas; condicionais: string[] } {
  const condicionais: string[] = [];
  const ler = (txt: string | undefined) => {
    const tipos: string[] = [];
    for (const seg of (txt ?? "").split(";")) {
      if (/n[aã]o-?\s?m[aá]gic|prata|adamant/i.test(seg)) { if (seg.trim()) condicionais.push(seg.trim()); continue; }
      tipos.push(...tiposEm(seg));
    }
    return tipos;
  };
  return { defesas: { resistencias: ler(m.resistencias), vulnerabilidades: ler(m.vulnerabilidades), imunidades: ler(m.imunidades) }, condicionais };
}

const tem = (lista: readonly string[], tipo: string) => lista.some((x) => norm(x) === norm(tipo));

/** Dano depois das defesas: imunidade zera; resistência metade (arredonda para baixo); vulnerabilidade dobra; as duas juntas se anulam. */
export function danoFinal(valor: number, tipo: string | undefined, d: Defesas): { final: number; texto: string[] } {
  let v = Math.max(0, Math.floor(valor));
  const texto: string[] = [];
  if (!tipo) return { final: v, texto };
  if (tem(d.imunidades, tipo)) return { final: 0, texto: [`Imune a ${tipo}: dano 0.`] };
  const res = tem(d.resistencias, tipo);
  const vul = tem(d.vulnerabilidades, tipo);
  if (res && !vul) { v = Math.floor(v / 2); texto.push(`Resistência a ${tipo}: pela metade (${v}).`); }
  if (vul && !res) { v *= 2; texto.push(`Vulnerável a ${tipo}: dobrado (${v}).`); }
  return { final: v, texto };
}

// ============================ oportunidade ============================
export type Ameaca = { id: string; pos: Cel; tam?: number };

/** Hostis cujo alcance (1,5 m) o movimento abandona: estavam adjacentes na origem e deixam de estar no destino. */
export function ameacasAoSair(origem: Cel, destino: Cel, tamMover: number, hostis: readonly Ameaca[]): string[] {
  return hostis
    .filter((h) => distanciaEntrePegadas(origem, tamMover, h.pos, h.tam ?? 1) <= 1 && distanciaEntrePegadas(destino, tamMover, h.pos, h.tam ?? 1) > 1)
    .map((h) => h.id);
}

// ============================ recarga, usos e lendárias ============================
/** "Sopro de Fogo (Recarga 5–6)" → 5. */
export const recargaMinima = (nome: string): number | null => { const m = /Recarga\s+(\d)/i.exec(nome); return m ? Number(m[1]) : null; };
/** "Escravizar (3/Dia)" → 3. */
export const usosPorDia = (nome: string): number | null => { const m = /\((\d+)\s*\/\s*Dia\)/i.exec(nome); return m ? Number(m[1]) : null; };
/** "…pode realizar 3 ações lendárias…" → 3 (o padrão do livro quando não diz). */
export const pontosLendarios = (intro: string): number => Number(/(\d+)\s+a[cç][oõ]es lend[aá]rias/i.exec(intro)?.[1] ?? 3);

/**
 * No início do turno do monstro: rola 1d6 para cada ação com recarga que está gasta; devolve as que recarregaram.
 * `gastos` = nome da ação → vezes usadas (para recarga, 1 = gasta).
 */
export function recarregar(gastos: Record<string, number>, acoes: readonly { nome: string }[], rng: () => number = Math.random): { gastos: Record<string, number>; recarregadas: { nome: string; dado: number }[] } {
  const novo = { ...gastos };
  const recarregadas: { nome: string; dado: number }[] = [];
  for (const a of acoes) {
    const min = recargaMinima(a.nome);
    if (min === null || !novo[a.nome]) continue;
    const dado = 1 + Math.floor(rng() * 6);
    if (dado >= min) { delete novo[a.nome]; recarregadas.push({ nome: a.nome, dado }); }
  }
  return { gastos: novo, recarregadas };
}

// ---------- Ataques Múltiplos de monstros ----------
const NUMEROS: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5 };
/** "Garras" e "garra" casam (corta o plural final). */
const radical = (s: string) => norm(s).replace(/\s+/g, " ").trim().replace(/s$/, "");

/**
 * Sugere a sequência de ataques de "Ataques Múltiplos" a partir do texto do livro ("dois ataques: um com a mordida e um com as garras").
 * Heurística: conta pelos números escritos, usa só a 1ª alternativa antes de " ou " e, sem nomes no texto, repete o 1º ataque
 * corpo a corpo. É uma **sugestão**: o mestre sempre pode atacar um a um. Devolve [] se não achar o número de ataques.
 */
export function planoAtaquesMultiplos<A extends { nome: string; alcance: string }>(texto: string, ataques: readonly A[]): A[] {
  if (!ataques.length) return [];
  const t = norm(texto).replace(/\([^)]*\)/g, " ");
  const total = (() => { const m = /\brealiza\s+(um|uma|dois|duas|tres|quatro|cinco)\s+ataques?/.exec(t) ?? /\bfaz\s+(um|uma|dois|duas|tres|quatro|cinco)\s+ataques?/.exec(t); return m ? NUMEROS[m[1]] : 0; })();
  if (!total) return [];
  const corte = t.split(/\s+ou\s+/)[0]; // só a 1ª alternativa
  const achados: { a: A; pos: number }[] = [];
  for (const a of ataques) {
    const r = radical(a.nome);
    if (!r) continue;
    const i = corte.indexOf(r); // radical sem o "s" final: casa garra/garras
    if (i >= 0) achados.push({ a, pos: i });
  }
  achados.sort((x, y) => x.pos - y.pos);
  const fallback = ataques.find((a) => !/dist[aâ]ncia/i.test(a.alcance)) ?? ataques[0];
  if (!achados.length) return Array<A>(total).fill(fallback);
  if (achados.length === 1) return Array<A>(total).fill(achados[0].a);
  // vários nomes: cada um leva a quantidade escrita logo antes dele ("um com a mordida e dois com as garras"); sem número, 1
  const plano: A[] = [];
  for (const { a, pos } of achados) {
    const antes = corte.slice(Math.max(0, pos - 22), pos);
    const nums = [...antes.matchAll(/\b(um|uma|dois|duas|tres|quatro|cinco)\b/g)];
    const q = nums.length ? NUMEROS[nums[nums.length - 1][1]] : 1;
    for (let i = 0; i < q; i++) plano.push(a);
  }
  return plano.length === total ? plano : Array<A>(total).fill(achados[0].a);
}
