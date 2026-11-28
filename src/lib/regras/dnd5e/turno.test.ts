import test from "node:test";
import assert from "node:assert/strict";
import { faixaDeSaude, ordenarIniciativa, primeiroTurno, proximoTurno, turnoAnterior } from "./turno.ts";
import type { Combatente } from "../../combate/tipos.ts";

const c = (id: string, iniciativa: number | null, extra: Partial<Combatente> = {}): Combatente => ({
  id, tipo: "jogador", nome: id, iniciativa, desempate: 0, pos: null, condicoes: [], faixa: "ileso", visivel: true, derrotado: false, surpreso: false, ...extra,
});

test("ordena por iniciativa, desempata por Destreza e deixa sem iniciativa no fim", () => {
  const o = ordenarIniciativa([c("a", 10), c("b", 15), c("c", 10, { desempate: 3 }), c("d", null)]);
  assert.deepEqual(o.map((x) => x.id), ["b", "c", "a", "d"]);
});

test("primeiro turno ignora derrotados e quem não rolou", () => {
  const o = [c("a", 20, { derrotado: true }), c("b", 12), c("c", null)];
  assert.deepEqual(primeiroTurno(o), { turnoId: "b", rodada: 1 });
  assert.deepEqual(primeiroTurno([]), { turnoId: null, rodada: 1 });
});

test("próximo turno avança e dá a volta aumentando a rodada", () => {
  const o = [c("a", 20), c("b", 15), c("x", 10, { derrotado: true }), c("c", 5)];
  let t = primeiroTurno(o);
  t = proximoTurno(o, t); assert.deepEqual(t, { turnoId: "b", rodada: 1 });
  t = proximoTurno(o, t); assert.deepEqual(t, { turnoId: "c", rodada: 1 }); // pula o derrotado
  t = proximoTurno(o, t); assert.deepEqual(t, { turnoId: "a", rodada: 2 });
});

test("turno atual removido recomeça do topo sem mudar a rodada", () => {
  assert.deepEqual(proximoTurno([c("a", 9)], { turnoId: "sumiu", rodada: 3 }), { turnoId: "a", rodada: 3 });
});

test("turno anterior desfaz o avanço e não passa do começo", () => {
  const o = [c("a", 20), c("b", 15)];
  assert.deepEqual(turnoAnterior(o, { turnoId: "b", rodada: 1 }), { turnoId: "a", rodada: 1 });
  assert.deepEqual(turnoAnterior(o, { turnoId: "a", rodada: 2 }), { turnoId: "b", rodada: 1 });
  assert.deepEqual(turnoAnterior(o, { turnoId: "a", rodada: 1 }), { turnoId: "a", rodada: 1 });
});

test("faixa de saúde", () => {
  assert.equal(faixaDeSaude(10, 10), "ileso");
  assert.equal(faixaDeSaude(7, 10), "ferido");
  assert.equal(faixaDeSaude(4, 10), "grave");
  assert.equal(faixaDeSaude(1, 10), "morrendo");
  assert.equal(faixaDeSaude(0, 10), "derrotado");
  assert.equal(faixaDeSaude(0, 0), "ileso");
});

import { curaSimples, danoSimples } from "./turno.ts";

test("dano simples: PV temporário absorve e o PV não fica negativo", () => {
  assert.deepEqual(danoSimples({ pvAtual: 10, pvMax: 10, pvTemp: 4 }, 6), { pvTemp: 0, pvAtual: 8 });
  assert.deepEqual(danoSimples({ pvAtual: 3, pvMax: 10, pvTemp: 0 }, 9), { pvTemp: 0, pvAtual: 0 });
});

test("cura simples respeita o máximo", () => {
  assert.deepEqual(curaSimples({ pvAtual: 8, pvMax: 10, pvTemp: 0 }, 9), { pvAtual: 10 });
});
