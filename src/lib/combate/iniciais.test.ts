import test from "node:test";
import assert from "node:assert/strict";
import { jogadoresIniciais } from "./iniciais.ts";

test("só entram os jogadores que já assumiram um personagem", () => {
  const r = jogadoresIniciais({ jogadores: [{ uid: "a", nome: "Ana", personagem: "Aria" }, { nome: "Sem conta", personagem: "Fantasma" }, { uid: "b", nome: "Beto", personagem: "" }] });
  assert.deepEqual(r.map((c) => [c.nome, c.uid, c.tipo]), [["Aria", "a", "jogador"], ["Beto", "b", "jogador"]]);
  assert.ok(r.every((c) => c.iniciativa === null));
});
