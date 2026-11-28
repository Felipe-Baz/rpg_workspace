import test from "node:test";
import assert from "node:assert/strict";
import { TESOURO_INDIVIDUAL, TESOURO_MONTE, dividirMoedas, dividirXp, faixaDeND, moedasVazias, resumirCombate, rolarMonte, rolarTesouroIndividual, somarMoedas, temMoedas, textoDoResumo } from "./recompensas.ts";
import { rolar } from "../../dados.ts";

test("XP dividido entre os presentes: 4 goblins (50 XP cada) para 4 jogadores", () => {
  const r = dividirXp(200, [1, 2, 3, 4].map((n) => ({ id: `j${n}`, peso: 1 })));
  assert.deepEqual(Object.values(r), [50, 50, 50, 50]);
  assert.equal(Object.values(dividirXp(201, [{ id: "a", peso: 1 }, { id: "b", peso: 1 }, { id: "c", peso: 1 }])).reduce((a, b) => a + b, 0), 201);
  assert.deepEqual(dividirXp(300, [{ id: "a", peso: 2 }, { id: "b", peso: 1 }]), { a: 200, b: 100 }); // pesos
  assert.deepEqual(dividirXp(100, []), {});
});

test("moedas: soma e divisão tipo a tipo com sobra para os primeiros", () => {
  const m = { pc: 10, pp: 3, pe: 0, po: 7, pl: 1 };
  const d = dividirMoedas(m, 3);
  assert.equal(d.length, 3);
  for (const k of ["pc", "pp", "pe", "po", "pl"] as const) assert.equal(d.reduce((s, x) => s + x[k], 0), m[k]);
  assert.deepEqual(d[0], { pc: 4, pp: 1, pe: 0, po: 3, pl: 1 });
  assert.deepEqual(dividirMoedas(m, 0), []);
  assert.deepEqual(somarMoedas(moedasVazias(), { po: 5, pc: 2 }), { pc: 2, pp: 0, pe: 0, po: 5, pl: 0 });
  assert.equal(temMoedas(moedasVazias()), false);
});

test("faixas de ND", () => {
  assert.deepEqual([0, 4, 5, 10, 11, 16, 17, 30].map(faixaDeND), ["0-4", "0-4", "5-10", "5-10", "11-16", "11-16", "17+", "17+"]);
});

test("tabelas de tesouro: cada uma cobre o d100 inteiro, em ordem, e as expressões de dado são válidas", () => {
  for (const [faixa, linhas] of Object.entries(TESOURO_INDIVIDUAL)) {
    assert.equal(linhas.at(-1)!.ate, 100, faixa);
    assert.ok(linhas.every((l, i) => i === 0 || l.ate > linhas[i - 1].ate), faixa);
    for (const l of linhas) for (const parte of l.partes) assert.ok(rolar(parte.dado, () => 0.5), `${faixa}: ${parte.dado}`);
  }
  for (const [faixa, partes] of Object.entries(TESOURO_MONTE)) for (const parte of partes) assert.ok(rolar(parte.dado, () => 0.5), `${faixa}: ${parte.dado}`);
});

test("tesouro individual com rng determinístico", () => {
  // rng 0 → d100 = 1 → 1ª linha; dados no mínimo: 5d6 = 5 PC
  const a = rolarTesouroIndividual(2, () => 0);
  assert.deepEqual(a.moedas, { pc: 5, pp: 0, pe: 0, po: 0, pl: 0 });
  // rng 0.999 → d100 = 100: última linha do ND 0–4 = 1d6 PL (máximo 6)
  assert.deepEqual(rolarTesouroIndividual(2, () => 0.999).moedas, { pc: 0, pp: 0, pe: 0, po: 0, pl: 6 });
  // ND 5–10, 1ª linha: 4d6×100 PC (mín. 400) + 1d6×10 PE (mín. 10)
  assert.deepEqual(rolarTesouroIndividual(7, () => 0).moedas, { pc: 400, pp: 0, pe: 10, po: 0, pl: 0 });
});

test("monte de tesouro: moedas pelo ND", () => {
  assert.deepEqual(rolarMonte(3, () => 0).moedas, { pc: 600, pp: 300, pe: 0, po: 20, pl: 0 }); // 6d6×100, 3d6×100, 2d6×10 no mínimo
  assert.ok(rolarMonte(20, () => 0.5).moedas.po > 0);
});

test("resumo do combate soma o dano causado e o sofrido (ignora o desfeito)", () => {
  const r = resumirCombate({
    rodadas: 3, derrotados: ["Goblin 1", "Goblin 2"], xp: 100,
    eventos: [
      { tipo: "dano", valor: 7, contra: "inimigos" }, { tipo: "dano", valor: 5, contra: "jogadores" },
      { tipo: "dano", valor: 9, contra: "inimigos", desfeito: true }, { tipo: "info" }, { tipo: "cura", valor: 4, contra: "jogadores" },
    ],
  });
  assert.deepEqual(r, { rodadas: 3, derrotados: ["Goblin 1", "Goblin 2"], danoCausado: 7, danoSofrido: 5, xp: 100 });
  assert.match(textoDoResumo(r, { xpPorJogador: "50 cada", moedas: "10 PO" }), /3 rodada\(s\).*Goblin 1, Goblin 2[\s\S]*50 cada[\s\S]*10 PO/);
});
