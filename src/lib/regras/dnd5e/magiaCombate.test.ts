import test from "node:test";
import assert from "node:assert/strict";
import { aoSucessoDaMagia, bonusSalvaguardaMonstro, conferirDivisao, danoPorSalvaguarda, repartir, sucessoNaSalvaguarda } from "./magiaCombate.ts";

test("salvaguarda: sucesso na CD e dano cheio, metade ou nada", () => {
  assert.equal(sucessoNaSalvaguarda(14, 14), true);
  assert.equal(sucessoNaSalvaguarda(13, 14), false);
  assert.equal(danoPorSalvaguarda(28, false, "metade"), 28);
  assert.equal(danoPorSalvaguarda(27, true, "metade"), 13); // arredonda para baixo
  assert.equal(danoPorSalvaguarda(27, true, "nada"), 0);
});

test("a descrição decide metade ou nada", () => {
  assert.equal(aoSucessoDaMagia("sofre 8d6 se falhar, ou metade desse dano se obtiver sucesso.", true), "metade");
  assert.equal(aoSucessoDaMagia("o alvo fica paralisado", false), "nada");
  assert.equal(aoSucessoDaMagia("metade do dano", false), "nada"); // sem dano não há o que dividir
});

test("divisão do total entre alvos", () => {
  assert.deepEqual(repartir(20, 2), [10, 10]);
  assert.deepEqual(repartir(7, 3), [3, 2, 2]);
  assert.deepEqual(repartir(700, 5), [140, 140, 140, 140, 140]); // Cura Completa em Massa
  assert.deepEqual(repartir(5, 0), []);
  assert.deepEqual(conferirDivisao(20, [5, 15]), { ok: true, resto: 0 });
  assert.deepEqual(conferirDivisao(20, [5, 10]), { ok: false, resto: 5 });
  assert.deepEqual(conferirDivisao(20, [15, 10]), { ok: false, resto: -5 });
});

test("salvaguarda de monstro: valor do livro ou o modificador", () => {
  const m = { atributos: { des: 14, con: 8 }, salvaguardas: { con: 3 } };
  assert.equal(bonusSalvaguardaMonstro(m, "des"), 2);
  assert.equal(bonusSalvaguardaMonstro(m, "con"), 3);
  assert.equal(bonusSalvaguardaMonstro(m, "sab"), 0);
});

import { partilhar } from "./magiaCombate.ts";

test("partilhar o dano de vários dardos em proporção aos alvos", () => {
  assert.deepEqual(partilhar(15, [2, 1]), [10, 5]); // 3 dardos: 2 num alvo, 1 em outro
  assert.deepEqual(partilhar(10, [1, 1, 1]), [4, 3, 3]); // a sobra vai ao primeiro
  assert.equal(partilhar(17, [3, 3, 2]).reduce((a, b) => a + b, 0), 17);
  assert.deepEqual(partilhar(9, []), []);
  assert.deepEqual(partilhar(9, [0, 0]), [0, 0]);
});

test("CONDICAO_POR_MAGIA só cita magias do catálogo, com salvaguarda, e condições que existem", async () => {
  const { CONDICAO_POR_MAGIA } = await import("./magiaCombate.ts");
  const { CONDICOES } = await import("./combate.ts");
  const cat = (await import("../../../data/dnd5e/phb/magias.json", { with: { type: "json" } })).default as unknown as { id: string; mecanica?: { salvaguarda?: string } }[];
  for (const [id, conds] of Object.entries(CONDICAO_POR_MAGIA)) {
    const m = cat.find((x) => x.id === id);
    assert.ok(m, `magia ${id} não existe no catálogo`);
    assert.ok(m.mecanica?.salvaguarda, `${id} não tem salvaguarda`);
    for (const c of conds) assert.ok(CONDICOES.some((k) => k.id === c), `condição ${c} inválida em ${id}`);
  }
});
