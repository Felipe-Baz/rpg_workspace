import test from "node:test";
import assert from "node:assert/strict";
import { alcanceDeMovimento, cabeNaGrade, celulasOcupadas, chave, custosDeMovimento, deslocamentoEmMetros, distanciaCelulas, distanciaEntrePegadas, distanciaMetros, pegada, tamanhoEmCelulas } from "./grade.ts";

const G = { colunas: 10, linhas: 10 };

test("distância: livro, 5-10-5 e euclidiana", () => {
  const a = { col: 0, row: 0 };
  assert.equal(distanciaCelulas(a, { col: 3, row: 0 }), 3);
  assert.equal(distanciaCelulas(a, { col: 3, row: 3 }), 3); // livro: diagonal vale 1
  assert.equal(distanciaCelulas(a, { col: 3, row: 3 }, "5-10-5"), 4); // 1 + 2 + 1
  assert.equal(distanciaCelulas(a, { col: 4, row: 4 }, "5-10-5"), 6); // 1+2+1+2
  assert.equal(distanciaCelulas(a, { col: 3, row: 4 }, "euclidiana"), 5);
  assert.equal(distanciaMetros(a, { col: 4, row: 0 }), 6); // 4 × 1,5 m
});

test("tamanhos e pegadas", () => {
  assert.equal(tamanhoEmCelulas("Médio"), 1);
  assert.equal(tamanhoEmCelulas("Grande"), 2);
  assert.equal(tamanhoEmCelulas("Imenso"), 4);
  assert.deepEqual(pegada({ col: 2, row: 3 }, 2).map(chave), ["2,3", "3,3", "2,4", "3,4"]);
  assert.equal(cabeNaGrade({ col: 9, row: 0 }, 2, G), false);
  assert.equal(cabeNaGrade({ col: 8, row: 8 }, 2, G), true);
  // adjacente = 1 célula entre pegadas; um Grande ao lado de um Médio
  assert.equal(distanciaEntrePegadas({ col: 0, row: 0 }, 2, { col: 2, row: 0 }, 1), 1);
});

test("deslocamento em metros a partir do texto", () => {
  assert.equal(deslocamentoEmMetros("9 m"), 9);
  assert.equal(deslocamentoEmMetros("9 m, voo 18 m"), 9);
  assert.equal(deslocamentoEmMetros("4,5 m"), 4.5);
  assert.equal(deslocamentoEmMetros("30 pés"), 9);
  assert.equal(deslocamentoEmMetros("—"), 0);
});

test("alcance de movimento: 9 m = 6 células em campo aberto", () => {
  const r = alcanceDeMovimento({ col: 5, row: 5 }, 9, { grade: G });
  assert.equal(r.get("5,0"), 5); // reto: 5 células
  assert.equal(r.get("9,9"), 4); // diagonal vale 1 na regra do livro
  assert.equal(r.get("5,5"), undefined); // a própria célula não conta
  assert.ok([...r.values()].every((v) => v <= 6));
});

test("terreno difícil dobra o custo e bloqueios forçam o desvio", () => {
  const dificeis = new Set(["1,0", "2,0"]);
  const c = custosDeMovimento({ col: 0, row: 0 }, { grade: G, dificeis, limite: 10 });
  // reto pelo difícil custaria 2+2+1 = 5; contornando na diagonal (livro) chega com 3
  assert.equal(c.get("3,0"), 3);
  const parede = new Set(["1,0", "1,1", "1,2"]);
  const d = custosDeMovimento({ col: 0, row: 0 }, { grade: { colunas: 3, linhas: 3 }, bloqueadas: parede, limite: 20 });
  assert.equal(d.has("2,0"), false); // a parede fecha a coluna inteira
  const aberta = custosDeMovimento({ col: 0, row: 0 }, { grade: G, bloqueadas: new Set(["1,0", "1,1"]), limite: 20 });
  assert.equal(aberta.get("2,0"), 4); // desvia por baixo da parede curta: (0,1) (1,2) (2,1) (2,0)
});

test("ocupadas não aceitam parada, mas dá para passar; token grande precisa caber", () => {
  const ocupadas = new Set(["2,0"]);
  const r = alcanceDeMovimento({ col: 0, row: 0 }, 6, { grade: G, ocupadas });
  assert.equal(r.has("2,0"), false);
  assert.equal(r.has("3,0"), true);
  const grande = alcanceDeMovimento({ col: 0, row: 0 }, 30, { grade: { colunas: 4, linhas: 4 }, tam: 2 });
  assert.equal(grande.has("3,3"), false); // 2×2 não cabe com o canto na última célula
  assert.equal(grande.has("2,2"), true);
});

test("células ocupadas por tokens de vários tamanhos", () => {
  const s = celulasOcupadas([{ pos: { col: 0, row: 0 }, tam: 2 }, { pos: { col: 5, row: 5 } }, { pos: null }]);
  assert.deepEqual([...s].sort(), ["0,0", "0,1", "1,0", "1,1", "5,5"]);
  assert.equal(celulasOcupadas([{ pos: { col: 0, row: 0 } }, { pos: { col: 1, row: 1 } }], 0).has("0,0"), false); // ignora o próprio
});
