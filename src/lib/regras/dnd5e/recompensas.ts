// Recompensas do combate (Fase 7): XP dos derrotados e divisão entre os jogadores, moedas, tesouro do Guia do Mestre por ND
// (individual e monte, só moedas), divisão de moedas e resumo do combate. Puro e testado (com `rng` determinístico).
//
// ATENÇÃO: o repositório só tem o Guia do Mestre em PDF (docs/referencias/guia_do_mestre.pdf), sem o texto das tabelas de tesouro.
// As tabelas abaixo foram transcritas do livro e estão neste arquivo para serem conferidas e corrigidas à mão. As tabelas de gemas,
// obras de arte e itens mágicos dos montes NÃO estão aqui: o mestre as adiciona na tela de recompensas (itens do catálogo ou livres).

import { rolar } from "../../dados.ts";
import { partilhar } from "./magiaCombate.ts";

export type Moeda = "pc" | "pp" | "pe" | "po" | "pl";
export type Moedas = Record<Moeda, number>;
export const MOEDAS: readonly Moeda[] = ["pc", "pp", "pe", "po", "pl"];
export const ROTULO_MOEDA: Record<Moeda, string> = { pc: "PC (cobre)", pp: "PP (prata)", pe: "PE (electro)", po: "PO (ouro)", pl: "PL (platina)" };
export const moedasVazias = (): Moedas => ({ pc: 0, pp: 0, pe: 0, po: 0, pl: 0 });

export const somarMoedas = (a: Moedas, b: Partial<Moedas>): Moedas => ({ pc: a.pc + (b.pc ?? 0), pp: a.pp + (b.pp ?? 0), pe: a.pe + (b.pe ?? 0), po: a.po + (b.po ?? 0), pl: a.pl + (b.pl ?? 0) });
export const temMoedas = (m: Moedas) => MOEDAS.some((k) => m[k] > 0);

/** Divide as moedas em `n` partes iguais, tipo a tipo; a sobra de cada tipo vai para os primeiros. */
export function dividirMoedas(m: Moedas, n: number): Moedas[] {
  if (n <= 0) return [];
  const partes = Array.from({ length: n }, moedasVazias);
  for (const k of MOEDAS) partilhar(m[k], Array(n).fill(1)).forEach((v, i) => { partes[i][k] = v; });
  return partes;
}

// ---------- XP ----------
/** Divide o XP entre os presentes pelos pesos (todos 1 = partes iguais); a sobra vai aos de maior peso. */
export function dividirXp(total: number, participantes: readonly { id: string; peso: number }[]): Record<string, number> {
  const partes = partilhar(total, participantes.map((p) => p.peso));
  return Object.fromEntries(participantes.map((p, i) => [p.id, partes[i]]));
}

// ---------- tesouro por ND ----------
export type FaixaND = "0-4" | "5-10" | "11-16" | "17+";
export const faixaDeND = (nd: number): FaixaND => (nd <= 4 ? "0-4" : nd <= 10 ? "5-10" : nd <= 16 ? "11-16" : "17+");

type ParteMoeda = { dado: string; mult: number; moeda: Moeda };
type Linha = { ate: number; partes: ParteMoeda[] };
const p = (dado: string, mult: number, moeda: Moeda): ParteMoeda => ({ dado, mult, moeda });

/** Tesouro individual (um monstro): d100 até o limite da linha. */
export const TESOURO_INDIVIDUAL: Record<FaixaND, Linha[]> = {
  "0-4": [
    { ate: 30, partes: [p("5d6", 1, "pc")] }, { ate: 60, partes: [p("4d6", 1, "pp")] }, { ate: 70, partes: [p("3d6", 1, "pe")] },
    { ate: 95, partes: [p("3d6", 1, "po")] }, { ate: 100, partes: [p("1d6", 1, "pl")] },
  ],
  "5-10": [
    { ate: 30, partes: [p("4d6", 100, "pc"), p("1d6", 10, "pe")] }, { ate: 60, partes: [p("6d6", 10, "pp"), p("2d6", 10, "po")] },
    { ate: 70, partes: [p("3d6", 10, "pe"), p("2d6", 10, "po")] }, { ate: 95, partes: [p("4d6", 10, "po")] }, { ate: 100, partes: [p("2d6", 10, "po"), p("3d6", 1, "pl")] },
  ],
  "11-16": [
    { ate: 20, partes: [p("4d6", 100, "pp"), p("1d6", 100, "po")] }, { ate: 35, partes: [p("1d6", 100, "pe"), p("1d6", 100, "po")] },
    { ate: 75, partes: [p("2d6", 100, "po"), p("1d6", 10, "pl")] }, { ate: 100, partes: [p("2d6", 100, "po"), p("2d6", 10, "pl")] },
  ],
  "17+": [
    { ate: 15, partes: [p("2d6", 1000, "pe"), p("8d6", 100, "po")] }, { ate: 55, partes: [p("1d6", 1000, "po"), p("1d6", 100, "pl")] },
    { ate: 100, partes: [p("1d6", 1000, "po"), p("2d6", 100, "pl")] },
  ],
};

/** Moedas de um monte de tesouro (sem as tabelas de gemas, arte e itens mágicos). */
export const TESOURO_MONTE: Record<FaixaND, ParteMoeda[]> = {
  "0-4": [p("6d6", 100, "pc"), p("3d6", 100, "pp"), p("2d6", 10, "po")],
  "5-10": [p("2d6", 100, "pc"), p("2d6", 1000, "pp"), p("6d6", 100, "po"), p("3d6", 10, "pl")],
  "11-16": [p("4d6", 1000, "po"), p("5d6", 100, "pl")],
  "17+": [p("12d6", 1000, "po"), p("8d6", 1000, "pl")],
};

export type Sorteio = { moedas: Moedas; texto: string };

function rolarPartes(partes: readonly ParteMoeda[], rng: () => number): Sorteio {
  const moedas = moedasVazias();
  const txt: string[] = [];
  for (const x of partes) {
    const total = (rolar(x.dado, rng)?.total ?? 0) * x.mult;
    moedas[x.moeda] += total;
    txt.push(`${total} ${x.moeda.toUpperCase()} (${x.dado}${x.mult > 1 ? `×${x.mult}` : ""})`);
  }
  return { moedas, texto: txt.join(" + ") };
}

/** Tesouro individual de uma criatura de ND `nd`. */
export function rolarTesouroIndividual(nd: number, rng: () => number = Math.random): Sorteio {
  const d = 1 + Math.floor(rng() * 100);
  const linha = TESOURO_INDIVIDUAL[faixaDeND(nd)].find((l) => d <= l.ate) ?? TESOURO_INDIVIDUAL[faixaDeND(nd)].at(-1)!;
  const r = rolarPartes(linha.partes, rng);
  return { ...r, texto: `d100 ${d}: ${r.texto}` };
}

/** Moedas do monte de tesouro para o ND mais alto do encontro. */
export const rolarMonte = (nd: number, rng: () => number = Math.random): Sorteio => rolarPartes(TESOURO_MONTE[faixaDeND(nd)], rng);

// ---------- resumo do combate ----------
export type EventoResumo = { tipo: string; valor?: number; contra?: "jogadores" | "inimigos"; desfeito?: boolean };
export type ResumoCombate = { rodadas: number; derrotados: string[]; danoCausado: number; danoSofrido: number; xp: number };

/** Dano causado (aos inimigos) e sofrido (pelos jogadores), a partir dos eventos de dano não desfeitos. */
export function resumirCombate(o: { rodadas: number; derrotados: readonly string[]; eventos: readonly EventoResumo[]; xp: number }): ResumoCombate {
  let causado = 0;
  let sofrido = 0;
  for (const e of o.eventos) {
    if (e.tipo !== "dano" || e.desfeito || !e.valor) continue;
    if (e.contra === "inimigos") causado += e.valor; else if (e.contra === "jogadores") sofrido += e.valor;
  }
  return { rodadas: o.rodadas, derrotados: [...o.derrotados], danoCausado: causado, danoSofrido: sofrido, xp: o.xp };
}

/** Texto do resumo para as notas da sessão. */
export function textoDoResumo(r: ResumoCombate, extras: { xpPorJogador?: string; moedas?: string } = {}): string {
  return [
    `Combate: ${r.rodadas} rodada(s). Derrotados: ${r.derrotados.length ? r.derrotados.join(", ") : "ninguém"}.`,
    `Dano causado ${r.danoCausado}; dano sofrido ${r.danoSofrido}. XP total ${r.xp}${extras.xpPorJogador ? ` (${extras.xpPorJogador})` : ""}.`,
    extras.moedas ? `Tesouro: ${extras.moedas}.` : "",
  ].filter(Boolean).join("\n");
}
