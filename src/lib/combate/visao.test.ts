import test from "node:test";
import assert from "node:assert/strict";
import { celulasVisiveis, faixas, somarExplorado, tokenAparece } from "./visao.ts";
import type { Paredes } from "./paredes.ts";

const grade = { colunas: 12, linhas: 8 };
// Sala à esquerda (cols 0..4, rows 0..4) cercada; porta na borda direita (v:5,2); resto do mapa fora da sala.
function sala(porta: "porta" | "aberta"): Paredes {
  const p: Paredes = {};
  for (let c = 0; c < 5; c++) { p[`h:${c},0`] = "parede"; p[`h:${c},5`] = "parede"; }
  for (let r = 0; r < 5; r++) { p[`v:0,${r}`] = "parede"; p[`v:5,${r}`] = r === 2 ? porta : "parede"; }
  return p;
}
const origem = { x: 1.5, y: 2.5 };

test("sem paredes enxerga tudo", () => {
  assert.equal(celulasVisiveis([origem], grade, undefined).size, 12 * 8);
});

test("dentro da sala vê a sala toda e nada de fora com a porta fechada", () => {
  const v = celulasVisiveis([origem], grade, sala("porta"));
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) assert.ok(v.has(`${c},${r}`), `sala ${c},${r}`);
  assert.ok(!v.has("8,2") && !v.has("6,2") && !v.has("5,6"));
});

test("porta aberta mostra só o que passa pelo vão", () => {
  const v = celulasVisiveis([origem], grade, sala("aberta"));
  assert.ok(v.has("6,2") && v.has("9,2")); // em frente à porta
  assert.ok(!v.has("6,7") && !v.has("6,6")); // lateral, escondido pela parede
});

test("explorado acumula e mantém a referência se nada mudou", () => {
  const a = new Set(["1,1"]);
  assert.equal(somarExplorado(a, new Set(["1,1"])), a);
  assert.deepEqual([...somarExplorado(a, new Set(["2,2"]))].sort(), ["1,1", "2,2"]);
});

test("faixas juntam células contíguas", () => {
  const f = faixas({ colunas: 5, linhas: 2 }, (k) => ["0,0", "1,0", "3,0", "2,1"].includes(k));
  assert.deepEqual(f, [{ col: 0, row: 0, larg: 2 }, { col: 3, row: 0, larg: 1 }, { col: 2, row: 1, larg: 1 }]);
});

test("token inimigo só aparece em célula visível; jogador sempre", () => {
  const vis = new Set(["3,3"]);
  assert.ok(tokenAparece({ pos: { col: 3, row: 3 }, tipo: "monstro" }, vis));
  assert.ok(!tokenAparece({ pos: { col: 4, row: 3 }, tipo: "monstro" }, vis));
  assert.ok(tokenAparece({ pos: { col: 4, row: 3 }, tipo: "jogador" }, vis));
  assert.ok(tokenAparece({ pos: { col: 2, row: 2 }, tam: 2, tipo: "monstro" }, vis)); // pegada 2×2 toca 3,3
});
