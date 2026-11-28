import test from "node:test";
import assert from "node:assert/strict";
import { resumoAcaoCombate, validarAcaoCombate } from "./acoesExtensao.ts";

test("ações válidas são normalizadas", () => {
  assert.deepEqual(validarAcaoCombate({ tipo: "mover", combatente: " b1 ", col: 3, row: 4 }), { tipo: "mover", combatente: "b1", col: 3, row: 4 });
  assert.deepEqual(validarAcaoCombate({ tipo: "dano", combatente: "b1", valor: 7, tipoDano: "fogo", extra: 1 }), { tipo: "dano", combatente: "b1", valor: 7, tipoDano: "fogo" });
  assert.deepEqual(validarAcaoCombate({ tipo: "cura", combatente: "a", valor: 5 }), { tipo: "cura", combatente: "a", valor: 5 });
  assert.deepEqual(validarAcaoCombate({ tipo: "condicao", combatente: "a", condicao: "envenenado", ligar: true }), { tipo: "condicao", combatente: "a", condicao: "envenenado", ligar: true });
  assert.deepEqual(validarAcaoCombate({ tipo: "mensagem", texto: "  O chão treme!  " }), { tipo: "mensagem", texto: "O chão treme!" });
  const z = validarAcaoCombate({ tipo: "zona", nome: "Fumaça", forma: "esfera", metros: 6, col: 5, row: 5, cor: "#aabbcc", rodadas: 10, terrenoDificil: true });
  assert.deepEqual(z, { tipo: "zona", nome: "Fumaça", forma: "esfera", metros: 6, col: 5, row: 5, cor: "#aabbcc", rodadas: 10, terrenoDificil: true });
});

test("o que foge do formato é recusado", () => {
  for (const ruim of [
    null, "dano", 3, {}, { tipo: "apagar-tudo" },
    { tipo: "mover", combatente: "b", col: -1, row: 0 }, { tipo: "mover", combatente: "b", col: 1.5, row: 0 }, { tipo: "mover", combatente: "", col: 1, row: 0 },
    { tipo: "dano", combatente: "b", valor: -1 }, { tipo: "dano", combatente: "b", valor: 100000 }, { tipo: "dano", combatente: "b", valor: "7" },
    { tipo: "condicao", combatente: "b", condicao: "x" }, { tipo: "condicao", combatente: "b", condicao: "", ligar: true },
    { tipo: "zona", nome: "x", forma: "triangulo", metros: 6, col: 1, row: 1 }, { tipo: "zona", nome: "x", forma: "esfera", metros: 1000, col: 1, row: 1 },
    { tipo: "zona", nome: "x", forma: "esfera", metros: 6, col: 1, row: 1, rodadas: 0 }, { tipo: "zona", nome: "x", forma: "esfera", metros: 6, col: 1, row: 1, direcaoCol: 1.5, direcaoRow: 1 },
    { tipo: "mensagem", texto: "   " },
  ]) assert.equal(validarAcaoCombate(ruim), null, JSON.stringify(ruim));
  // cor inválida é ignorada, não invalida a ação
  assert.equal((validarAcaoCombate({ tipo: "zona", nome: "x", forma: "cubo", metros: 3, col: 1, row: 1, cor: "vermelho" }) as { cor?: string }).cor, undefined);
});

test("resumo para o registro", () => {
  assert.equal(resumoAcaoCombate({ tipo: "dano", combatente: "Goblin 1", valor: 7, tipoDano: "fogo" }), "7 de dano (fogo) em Goblin 1");
  assert.equal(resumoAcaoCombate({ tipo: "condicao", combatente: "Lia", condicao: "cego", ligar: false }), "remover cego em Lia");
});
