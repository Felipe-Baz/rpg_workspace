import test from "node:test";
import assert from "node:assert/strict";
import { alternarPorta, arestaDoPonto, arestaEntre, arestaValida, bloqueadoEntre, extremosDaAresta, sanearParedes } from "./paredes.ts";

const grade = { colunas: 10, linhas: 6 };

test("arestaDoPonto escolhe a borda mais próxima da célula", () => {
  assert.equal(arestaDoPonto(3.05, 2.5, grade), "v:3,2"); // perto da esquerda
  assert.equal(arestaDoPonto(3.95, 2.5, grade), "v:4,2"); // perto da direita = esquerda da vizinha
  assert.equal(arestaDoPonto(3.5, 2.04, grade), "h:3,2");
  assert.equal(arestaDoPonto(3.5, 2.96, grade), "h:3,3");
  assert.equal(arestaDoPonto(-1, 2, grade), null);
});

test("as bordas do mapa valem, o que passa delas não", () => {
  assert.equal(arestaDoPonto(9.99, 3.5, grade), "v:10,3");
  assert.equal(arestaDoPonto(4.5, 5.99, grade), "h:4,6");
  assert.ok(arestaValida("h:9,6", grade));
  assert.ok(!arestaValida("h:10,0", grade));
  assert.ok(!arestaValida("v:11,0", grade));
  assert.ok(!arestaValida("x:1,1", grade));
});

test("arestaEntre e bloqueadoEntre só olham vizinhas ortogonais", () => {
  assert.equal(arestaEntre({ col: 2, row: 2 }, { col: 3, row: 2 }), "v:3,2");
  assert.equal(arestaEntre({ col: 3, row: 2 }, { col: 2, row: 2 }), "v:3,2");
  assert.equal(arestaEntre({ col: 2, row: 2 }, { col: 2, row: 1 }), "h:2,2");
  assert.equal(arestaEntre({ col: 2, row: 2 }, { col: 3, row: 3 }), null);
  const p = { "v:3,2": "parede", "h:2,2": "porta", "v:5,5": "aberta" } as const;
  assert.ok(bloqueadoEntre({ col: 2, row: 2 }, { col: 3, row: 2 }, p));
  assert.ok(bloqueadoEntre({ col: 2, row: 1 }, { col: 2, row: 2 }, p)); // porta fechada bloqueia
  assert.ok(!bloqueadoEntre({ col: 4, row: 5 }, { col: 5, row: 5 }, p)); // porta aberta deixa passar
  assert.ok(!bloqueadoEntre({ col: 0, row: 0 }, { col: 1, row: 0 }, undefined));
});

test("porta alterna; parede não", () => {
  assert.equal(alternarPorta("porta"), "aberta");
  assert.equal(alternarPorta("aberta"), "porta");
  assert.equal(alternarPorta("parede"), "parede");
});

test("extremos e saneamento", () => {
  assert.deepEqual(extremosDaAresta("h:2,3"), { x1: 2, y1: 3, x2: 3, y2: 3 });
  assert.deepEqual(extremosDaAresta("v:2,3"), { x1: 2, y1: 3, x2: 2, y2: 4 });
  assert.deepEqual(sanearParedes({ "h:1,1": "parede", "h:99,1": "parede", "v:1,1": "lava", "lixo": "porta" }, grade), { "h:1,1": "parede" });
  assert.deepEqual(sanearParedes(null, grade), {});
});
