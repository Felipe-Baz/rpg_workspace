import test from "node:test";
import assert from "node:assert/strict";
import { alcanceDoCombatente, movimentoRestante } from "./alcance.ts";
import type { Combatente } from "./tipos.ts";

const c = (id: string, tipo: Combatente["tipo"], col: number, row: number, extra: Partial<Combatente> = {}): Combatente => ({
  id, tipo, nome: id, iniciativa: 10, desempate: 0, pos: { col, row }, condicoes: [], faixa: "ileso", visivel: true, derrotado: false, surpreso: false, ...extra,
});
const combate = { grade: { colunas: 10, linhas: 3 }, terreno: [] as string[], regra: "livro" as const };

test("jogador não atravessa monstro, mas atravessa aliado, e não para em cima de ninguém", () => {
  const eu = c("eu", "jogador", 0, 1);
  const aliado = c("aliado", "jogador", 1, 1);
  const r1 = alcanceDoCombatente(eu, combate, [eu, aliado], 9);
  assert.equal(r1.has("1,1"), false); // não para em cima do aliado
  assert.equal(r1.has("2,1"), true); // mas passa por ele
  // um muro de monstros na coluna 1 (linhas 0–2) fecha a passagem
  const muro = [c("m0", "monstro", 1, 0), c("m1", "monstro", 1, 1), c("m2", "monstro", 1, 2)];
  const r2 = alcanceDoCombatente(eu, combate, [eu, ...muro], 9);
  assert.equal(r2.has("2,1"), false);
});

test("derrotados não bloqueiam; terreno difícil custa o dobro", () => {
  const eu = c("eu", "jogador", 0, 0);
  const morto = c("m", "monstro", 1, 0, { derrotado: true });
  const r = alcanceDoCombatente(eu, { ...combate, terreno: ["3,0", "3,1", "3,2"] }, [eu, morto], 9); // 6 células de movimento
  assert.equal(r.has("1,0"), true); // pode parar onde há um corpo? não: a célula é livre de ocupantes vivos
  assert.equal(r.get("3,0"), 4); // 1+1+2 (entrar no difícil custa 2)
  assert.equal(r.get("4,0"), 5);
});

test("token Grande precisa de pegada livre e movimento restante", () => {
  const ogro = c("ogro", "monstro", 0, 0, { tam: 2 });
  const r = alcanceDoCombatente(ogro, combate, [ogro], 3); // 2 células
  assert.equal(r.has("2,0"), true);
  assert.equal(r.has("0,2"), false); // 2×2 não cabe com o canto na última linha (3 linhas)
  assert.equal(alcanceDoCombatente(ogro, combate, [ogro], 0).size, 0);
});

test("movimento restante", () => {
  assert.equal(movimentoRestante({ velocidade: 9, movUsado: 4.5 }), 4.5);
  assert.equal(movimentoRestante({ velocidade: 9, movUsado: 12 }), 0);
  assert.equal(movimentoRestante({}), 0);
});

test("zona de terreno difícil dobra o custo do caminho", () => {
  const eu = c("eu", "jogador", 0, 0);
  const zona = { id: "z", nome: "Teia", forma: "cubo" as const, metros: 3, origem: { col: 3, row: 0 }, cor: "#fff", tipo: "terreno" as const, terrenoDificil: true, texto: "", criadaRodada: 1, concentracao: false, auto: false, criadaEm: 0 };
  const sem = alcanceDoCombatente(eu, combate, [eu], 9);
  const com = alcanceDoCombatente(eu, combate, [eu], 9, [zona]);
  assert.ok((com.get("4,0") ?? 99) > (sem.get("4,0") ?? 0)); // o mesmo destino custa mais atravessando a zona
});
