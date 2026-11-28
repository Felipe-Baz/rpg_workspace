import test from "node:test";
import assert from "node:assert/strict";
import { alcanceDaMagia, celulasDaArea, noAlcance, origemDaArea, tokensNaArea } from "./area.ts";
import { chave } from "./grade.ts";

const G = { colunas: 30, linhas: 30 };
const o = { col: 15, row: 15 };

test("esfera de 6 m (4 células de raio): círculo centrado, simétrico e limitado à grade", () => {
  const s = celulasDaArea({ forma: "esfera", metros: 6, origem: o }, G);
  assert.ok(s.has(chave(o)) && s.has("19,15") && s.has("15,11") && s.has("17,17") && !s.has("18,18")); // 3,3 fica a 4,24 > 4
  assert.equal(s.has("20,15"), false);
  assert.equal(s.size, 49); // círculo de raio 4 em células (π·16 ≈ 50)
  const canto = celulasDaArea({ forma: "esfera", metros: 6, origem: { col: 0, row: 0 } }, G);
  assert.ok([...canto].every((k) => { const [c, r] = k.split(",").map(Number); return c >= 0 && r >= 0; }));
});

test("cubo de 3 m = 2×2 células; de 6 m = 4×4", () => {
  assert.equal(celulasDaArea({ forma: "cubo", metros: 3, origem: o }, G).size, 4);
  assert.equal(celulasDaArea({ forma: "cubo", metros: 6, origem: o }, G).size, 16);
  assert.equal(celulasDaArea({ forma: "cubo", metros: 4.5, origem: o }, G).has(chave(o)), true);
});

test("cone de 18 m (12 células): parte do conjurador, alarga com a distância, não inclui a origem", () => {
  const c = celulasDaArea({ forma: "cone", metros: 18, origem: o, direcao: { col: 25, row: 15 } }, G);
  assert.equal(c.has(chave(o)), false);
  assert.ok(c.has("16,15") && c.has("27,15"));
  assert.equal(c.has("28,15"), false); // além de 12 células
  assert.equal(c.has("16,16"), false); // estreito perto da origem (largura = distância)
  assert.ok(c.has("27,18") || c.has("27,19")); // largo no fim
  assert.equal(c.has("14,15"), false); // atrás do conjurador
});

test("linha de 18 m: 1 célula de largura, na direção escolhida (inclusive diagonal)", () => {
  const l = celulasDaArea({ forma: "linha", metros: 6, origem: o, direcao: { col: 15, row: 5 } }, G);
  assert.deepEqual([...l].sort(), ["15,11", "15,12", "15,13", "15,14"].sort());
  const d = celulasDaArea({ forma: "linha", metros: 6, origem: o, direcao: { col: 25, row: 25 } }, G);
  assert.ok(d.has("16,16") && d.has("17,17") && !d.has("16,15"));
});

test("origem da área e alcance da magia", () => {
  assert.equal(origemDaArea("cone", "Pessoal (cone de 18 metros)"), "conjurador");
  assert.equal(origemDaArea("esfera", "Pessoal (3 metros de raio)"), "conjurador");
  assert.equal(origemDaArea("esfera", "45 metros"), "ponto");
  assert.deepEqual(alcanceDaMagia("45 metros"), { tipo: "metros", metros: 45 });
  assert.deepEqual(alcanceDaMagia("1,5 quilômetro"), { tipo: "metros", metros: 1500 });
  assert.equal(alcanceDaMagia("Toque").metros, 1.5);
  assert.equal(alcanceDaMagia("Pessoal (cubo de 3 metros)").tipo, "pessoal");
  assert.equal(alcanceDaMagia("Visão").metros, Infinity);
  const a = alcanceDaMagia("9 metros");
  assert.equal(noAlcance(a, o, 1, { col: 21, row: 15 }), true); // 6 células = 9 m
  assert.equal(noAlcance(a, o, 1, { col: 22, row: 15 }), false);
  assert.equal(noAlcance(alcanceDaMagia("Pessoal"), o, 1, o), true);
  assert.equal(noAlcance(alcanceDaMagia("Pessoal"), o, 1, { col: 16, row: 15 }), false);
});

test("tokens tocados: qualquer parte ou centro, incluindo tokens grandes", () => {
  const celulas = new Set(["10,10", "11,10"]);
  const tokens = [
    { id: "a", pos: { col: 10, row: 10 } },
    { id: "b", pos: { col: 12, row: 10 } },
    { id: "g", pos: { col: 11, row: 10 }, tam: 2 }, // 2×2: só a célula 11,10 dentro, o centro (11,10) também
    { id: "h", pos: { col: 9, row: 9 }, tam: 2 }, // cobre 9..10 × 9..10: toca 10,10 por um canto; centro = 9,9 (fora)
    { id: "x", pos: null },
  ];
  assert.deepEqual(tokensNaArea(tokens, celulas, "qualquer").sort(), ["a", "g", "h"]);
  assert.deepEqual(tokensNaArea(tokens, celulas, "centro").sort(), ["a", "g"]);
});
