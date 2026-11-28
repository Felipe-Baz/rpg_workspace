import test from "node:test";
import assert from "node:assert/strict";
import { diffCombate, type SnapshotCombate } from "./eventosCombate.ts";
import type { Combate, Combatente, Conjuracao, Evento, Zona } from "./tipos.ts";

const combate = (extra: Partial<Combate> = {}): Combate => ({ id: "c1", status: "ativo", rodada: 1, turnoId: "a", grade: { colunas: 20, linhas: 12 }, criadoEm: 0, ...extra });
const comb = (id: string, extra: Partial<Combatente> = {}): Combatente => ({ id, tipo: id === "a" ? "jogador" : "monstro", nome: id.toUpperCase(), iniciativa: 10, desempate: 0, pos: { col: 0, row: 0 }, condicoes: [], faixa: "ileso", visivel: true, derrotado: false, surpreso: false, ...extra });
const snap = (extra: Partial<SnapshotCombate> = {}): SnapshotCombate => ({ combate: combate(), combatentes: [comb("a"), comb("b")], zonas: [], eventos: [], conjuracoes: [], ...extra });
const nomes = (a: SnapshotCombate | null, d: SnapshotCombate) => diffCombate(a, d).map((e) => e.evento);

test("a primeira leitura só serve de base", () => {
  assert.deepEqual(diffCombate(null, snap()), []);
});

test("início, rodada, turno e fim do combate", () => {
  assert.deepEqual(nomes(snap({ combate: null }), snap()), ["combate.iniciado"]);
  assert.deepEqual(nomes(snap({ combate: combate({ status: "preparando", turnoId: null, rodada: 0 }) }), snap()), ["combate.iniciado", "turno.iniciado"]); // começar: não conta como "rodada avançada"
  assert.deepEqual(nomes(snap(), snap({ combate: combate({ turnoId: "b" }) })), ["turno.iniciado"]);
  assert.deepEqual(nomes(snap({ combate: combate({ turnoId: "b" }) }), snap({ combate: combate({ turnoId: "a", rodada: 2 }) })), ["rodada.avancada", "turno.iniciado"]);
  assert.deepEqual(nomes(snap(), snap({ combate: combate({ status: "encerrado" }) })), ["combate.encerrado"]);
  assert.deepEqual(nomes(snap(), snap({ combate: null })), ["combate.encerrado"]);
  assert.deepEqual(nomes(snap(), snap()), []);
});

test("derrotado, condições e movimento", () => {
  const antes = snap();
  const d1 = diffCombate(antes, snap({ combatentes: [comb("a"), comb("b", { derrotado: true })] }));
  assert.deepEqual(d1.map((e) => e.evento), ["combatente.derrotado"]);
  assert.equal((d1[0].dados.combatente as { nome: string }).nome, "B");
  assert.deepEqual(nomes(antes, snap({ combatentes: [comb("a"), comb("b", { condicoes: ["amedrontado"] })] })), ["condicao.aplicada"]);
  assert.deepEqual(nomes(snap({ combatentes: [comb("a"), comb("b", { condicoes: ["cego"] })] }), antes), ["condicao.removida"]);
  const mov = diffCombate(antes, snap({ combatentes: [comb("a", { pos: { col: 3, row: 0 } }), comb("b")] }));
  assert.deepEqual(mov.map((e) => e.evento), ["token.movido"]);
  assert.deepEqual(mov[0].dados.para, { col: 3, row: 0 });
});

test("zona criada e quem entra nela", () => {
  const z: Zona = { id: "z1", nome: "Muralha de Fogo", forma: "esfera", metros: 3, origem: { col: 10, row: 5 }, cor: "#f00", tipo: "perigo", terrenoDificil: false, texto: "", criadaRodada: 1, concentracao: false, auto: false, criadaEm: 0 };
  const longe = snap({ combatentes: [comb("a", { pos: { col: 0, row: 0 } })], zonas: [z] });
  assert.deepEqual(nomes(snap(), longe), ["zona.criada"]);
  const dentro = snap({ combatentes: [comb("a", { pos: { col: 10, row: 5 } })], zonas: [z] });
  assert.deepEqual(nomes(longe, dentro), ["token.movido", "zona.entrou"]);
  assert.deepEqual(nomes(dentro, snap({ combatentes: [comb("a", { pos: { col: 11, row: 5 } })], zonas: [z] })), ["token.movido"]); // já estava dentro
});

test("dano e cura vêm do registro (sem repetir nem contar o desfeito) e a origem não volta para a extensão", () => {
  const ev = (id: string, extra: Partial<Evento>): Evento => ({ id, em: 0, rodada: 1, tipo: "dano", texto: "", alvoId: "b", valor: 7, tipoDano: "fogo", ...extra });
  const antes = snap({ eventos: [ev("e1", {})] });
  const depois = snap({ eventos: [ev("e3", { tipo: "cura", tipoDano: undefined, valor: 4, alvoId: "a", origem: "extX" }), ev("e2", { valor: 9 }), ev("e1", {}), ev("e0", { desfeito: true })] });
  const r = diffCombate(antes, depois);
  assert.deepEqual(r.map((e) => e.evento), ["dano.aplicado", "cura.aplicada"]);
  assert.deepEqual(r[0].dados, { alvo: { id: "b", nome: "B", tipo: "monstro" }, valor: 9, tipo: "fogo" });
  assert.equal(r[1].origemExtensao, "extX");
});

test("magia conjurada quando a conjuração é aplicada", () => {
  const c: Conjuracao = { id: "k1", de: "a", deUid: "u", magia: "Bola de Fogo", circulo: 3, tipo: "salvaguarda", alvos: [{ id: "b" }], danos: [], concentracao: false, status: "pendente", em: 0 };
  const antes = snap({ conjuracoes: [c] });
  const depois = snap({ conjuracoes: [{ ...c, status: "aplicada" }] });
  const r = diffCombate(antes, depois);
  assert.deepEqual(r.map((e) => e.evento), ["magia.conjurada"]);
  assert.equal(r[0].dados.magia, "Bola de Fogo");
  assert.deepEqual(nomes(depois, depois), []);
});
