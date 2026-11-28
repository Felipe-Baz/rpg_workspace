import test from "node:test";
import assert from "node:assert/strict";
import { avaliarEncontro, multiplicador, XP_POR_ND } from "./encontro.ts";
import { bonusPorND, filtrarMonstros, lerDadoDeVida, pvDoMonstro, validarMonstro, type Monstro } from "./monstros.ts";
import catalogo from "../../../data/dnd5e/mm/monstros.json" with { type: "json" };

const lista = catalogo as unknown as Monstro[];

test("multiplicador pelo número de monstros e tamanho do grupo", () => {
  assert.equal(multiplicador(1, 4), 1);
  assert.equal(multiplicador(2, 4), 1.5);
  assert.equal(multiplicador(4, 4), 2);
  assert.equal(multiplicador(8, 4), 2.5);
  assert.equal(multiplicador(12, 4), 3);
  assert.equal(multiplicador(15, 4), 4);
  assert.equal(multiplicador(1, 2), 1.5); // grupo pequeno sobe um degrau
  assert.equal(multiplicador(1, 6), 0.5); // grupo grande desce um
  assert.equal(multiplicador(0, 4), 0);
});

test("4 goblins (ND 1/4) contra 4 personagens de nível 3: 200 XP × 2 = 400, fácil", () => {
  const r = avaliarEncontro([50, 50, 50, 50], [3, 3, 3, 3]);
  assert.equal(r.xpBruto, 200);
  assert.equal(r.xpAjustado, 400);
  assert.deepEqual(r.limiares, { facil: 300, media: 600, dificil: 900, mortal: 1600 });
  assert.equal(r.dificuldade, "facil");
  assert.equal(r.xpPorPersonagem, 50);
});

test("dificuldades nos limiares", () => {
  const n = [1, 1, 1, 1]; // fácil 100, média 200, difícil 300, mortal 400
  assert.equal(avaliarEncontro([25], n).dificuldade, "trivial");
  assert.equal(avaliarEncontro([100], n).dificuldade, "facil");
  assert.equal(avaliarEncontro([200], n).dificuldade, "media");
  assert.equal(avaliarEncontro([300], n).dificuldade, "dificil");
  assert.equal(avaliarEncontro([400], n).dificuldade, "mortal");
  assert.equal(avaliarEncontro([], n).dificuldade, "trivial");
});

test("catálogo: todo monstro tem o mínimo para jogar e o XP bate com o ND", () => {
  assert.ok(lista.length >= 400);
  const ids = new Set<string>();
  const problemas: string[] = [];
  for (const m of lista) {
    assert.ok(!ids.has(m.id), `id repetido: ${m.id}`);
    ids.add(m.id);
    assert.ok(m.nome && m.pv > 0 && m.ca > 0 && m.nd, `incompleto: ${m.id}`);
    if (XP_POR_ND[m.nd] !== undefined && m.xp !== XP_POR_ND[m.nd] && !(m.nd === "0" && m.xp === 0)) problemas.push(`${m.nome}: XP ${m.xp} ≠ ${XP_POR_ND[m.nd]} (ND ${m.nd})`);
    for (const a of m.ataques) assert.ok(lerDadoDeVida(a.dano) || /^\d+$/.test(a.dano), `dano ilegível em ${m.nome}: ${a.dano}`);
  }
  assert.ok(problemas.length <= 5, `muitas divergências de XP:\n${problemas.join("\n")}`);
  const pv = lista.flatMap((m) => validarMonstro(m, XP_POR_ND).filter((x) => x.startsWith("PV")));
  assert.ok(pv.length <= 10, `PV × dado de vida divergente demais:\n${pv.join("\n")}`);
});

test("busca sem acento e filtros", () => {
  assert.ok(filtrarMonstros(lista, { busca: "goblin" }).some((m) => m.id === "goblin"));
  assert.ok(filtrarMonstros(lista, { busca: "ABOLETE" }).some((m) => m.id === "abolete"));
  const f = filtrarMonstros(lista, { ndMax: 0.25, tipo: "Humanoide" });
  assert.ok(f.length > 0 && f.every((m) => m.ndNum <= 0.25 && m.tipo.startsWith("Humanoide")));
});

test("PV por média ou rolagem do dado de vida", () => {
  const gob = lista.find((m) => m.id === "goblin")!;
  assert.equal(pvDoMonstro(gob, "media"), 7);
  assert.equal(pvDoMonstro(gob, "rolagem", () => 0), 2); // 2d6 mínimo
  assert.equal(pvDoMonstro(gob, "rolagem", () => 0.999), 12);
  assert.deepEqual(lerDadoDeVida("18d10+36"), { n: 18, faces: 10, bonus: 36 });
  assert.equal(bonusPorND(0.25), 2);
  assert.equal(bonusPorND(10), 4);
  assert.equal(bonusPorND(30), 9);
});
