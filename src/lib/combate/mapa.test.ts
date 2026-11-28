import test from "node:test";
import assert from "node:assert/strict";
import { gradeParaImagem } from "./mapa.ts";

test("grade quadrada acompanha a proporção da imagem", () => {
  assert.deepEqual(gradeParaImagem(20, 2000, 1000), { colunas: 20, linhas: 10 });
  assert.deepEqual(gradeParaImagem(10, 1000, 1000), { colunas: 10, linhas: 10 });
});
test("limites e imagem inválida", () => {
  assert.equal(gradeParaImagem(500, 100, 100).colunas, 60);
  assert.equal(gradeParaImagem(1, 100, 100).colunas, 6);
  assert.deepEqual(gradeParaImagem(20, 0, 0), { colunas: 20, linhas: 12 });
});
