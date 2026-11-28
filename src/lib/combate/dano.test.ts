import test from "node:test";
import assert from "node:assert/strict";
import { planejarDano } from "./dano.ts";

const seg = { pvAtual: 10, pvMax: 10, pvTemp: 0 };

test("dano comum e derrubada a 0 PV", () => {
  const p = planejarDano(seg, undefined, 4, "cortante");
  assert.deepEqual(p.novo, { pvAtual: 6, pvTemp: 0 });
  assert.equal(p.derrotado, false);
  assert.equal(p.faixa, "ferido");
  const q = planejarDano(seg, undefined, 99, "cortante");
  assert.equal(q.novo.pvAtual, 0);
  assert.equal(q.derrotado, true);
  assert.equal(q.faixa, "derrotado");
});

test("defesas do bestiário aplicadas ao dano", () => {
  const esqueleto = { vulnerabilidades: "concussão", imunidades: "veneno", resistencias: "fogo" };
  assert.equal(planejarDano(seg, esqueleto, 4, "concussão").final, 8);
  assert.equal(planejarDano(seg, esqueleto, 7, "veneno").novo.pvAtual, 10);
  assert.equal(planejarDano(seg, esqueleto, 7, "fogo").final, 3);
});

test("resistência condicional (não-mágico) é só um aviso", () => {
  const p = planejarDano(seg, { resistencias: "concussão, cortante e perfurante de ataques não-mágicos" }, 6, "cortante");
  assert.equal(p.final, 6);
  assert.ok(p.texto.some((t) => t.includes("Confira")));
});

test("PV temporário absorve primeiro", () => {
  assert.deepEqual(planejarDano({ ...seg, pvTemp: 5 }, undefined, 8, "fogo").novo, { pvAtual: 7, pvTemp: 0 });
});
