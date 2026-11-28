import test from "node:test";
import assert from "node:assert/strict";
import { duplicarMonstro, monstroEmBranco, ndParaNumero, normalizarMonstro } from "./monstroPersonalizado.ts";
import { XP_POR_ND } from "./encontro.ts";
import { validarMonstro, type Monstro } from "./monstros.ts";
import catalogo from "../../../data/dnd5e/mm/monstros.json" with { type: "json" };

test("ND em fração e inválido", () => {
  assert.equal(ndParaNumero("1/2"), 0.5);
  assert.equal(ndParaNumero("3"), 3);
  assert.equal(ndParaNumero("99"), null);
});

test("normaliza: XP pelo ND, limites, marca personalizado e exige id custom-", () => {
  const m = normalizarMonstro({ nome: "  Ogro de Gelo ", nd: "2", ca: 99, pv: -5, atributos: { for: 40, des: "abc" }, ataques: [{ nome: "Clava", bonus: 6, dano: "2d8", bonusDano: 4, tipoDano: "contundente" }, { nome: "" }] }, "custom-1")!;
  assert.equal(m.nome, "Ogro de Gelo");
  assert.equal(m.xp, 450);
  assert.equal(m.ca, 40);
  assert.equal(m.pv, 1);
  assert.equal(m.atributos.for, 30);
  assert.equal(m.atributos.des, 10);
  assert.equal(m.ataques.length, 1);
  assert.equal(m.personalizado, true);
  assert.deepEqual(validarMonstro(m, XP_POR_ND), []);
  assert.equal(normalizarMonstro({ nome: "x", nd: "2" }, "goblin"), null); // não pode tomar o id do catálogo
  assert.equal(normalizarMonstro({ nome: "", nd: "2" }, "custom-2"), null);
  assert.equal(normalizarMonstro({ nome: "x", nd: "abc" }, "custom-2"), null);
  assert.equal(normalizarMonstro("lixo", "custom-2"), null);
});

test("idempotente e lendárias com custo limitado", () => {
  const a = normalizarMonstro({ nome: "Dragão X", nd: "10", lendarias: { intro: "i", acoes: [{ nome: "Cauda", texto: "t", custo: 9 }] } }, "custom-3")!;
  assert.equal(a.lendarias?.acoes[0].custo, 3);
  assert.deepEqual(normalizarMonstro(a, "custom-3"), a);
});

test("duplica qualquer monstro do catálogo em um monstro válido e independente", () => {
  for (const m of catalogo as unknown as Monstro[]) {
    const c = duplicarMonstro(m, "custom-x");
    assert.equal(c.personalizado, true);
    assert.equal(c.id, "custom-x");
    assert.ok(c.nome.endsWith("(variante)"));
    assert.equal(c.ataques.length, m.ataques.length);
  }
  assert.equal(monstroEmBranco("custom-y").nd, "1/4");
});
