import test from "node:test";
import assert from "node:assert/strict";
import { ameacasAoSair, danoFinal, defesasDoMonstro, modoDoAtaque, pontosLendarios, recargaMinima, recarregar, reinicioDoTurno, resolverAtaque, usosPorDia } from "./acoes.ts";

const base = { condicoesAtacante: [], condicoesAlvo: [], distancia: false, adjacente: true };

test("vantagem e desvantagem: fontes, anulação e explicação", () => {
  assert.equal(modoDoAtaque(base).modo, null);
  const caido = modoDoAtaque({ ...base, condicoesAlvo: ["caido"] });
  assert.equal(caido.modo, "v"); // caído a 1,5 m: vantagem
  assert.ok(caido.vantagens[0].includes("1,5 m"));
  assert.equal(modoDoAtaque({ ...base, adjacente: false, distancia: true, condicoesAlvo: ["caido"] }).modo, "d"); // caído, de longe
  assert.equal(modoDoAtaque({ ...base, condicoesAtacante: ["envenenado"] }).modo, "d");
  assert.equal(modoDoAtaque({ ...base, condicoesAtacante: ["envenenado"], condicoesAlvo: ["cego"] }).modo, null); // se anulam
  assert.equal(modoDoAtaque({ ...base, efeitosAlvo: ["esquivando"] }).modo, "d");
  assert.equal(modoDoAtaque({ ...base, distancia: true, hostilAdjacenteAoAtacante: true }).modo, "d");
  assert.equal(modoDoAtaque({ ...base, hostilAdjacenteAoAtacante: true }).modo, null); // corpo a corpo não sofre
  assert.equal(modoDoAtaque({ ...base, condicoesAlvo: ["invisivel"] }).modo, "d");
});

test("paralisado ou inconsciente: vantagem e crítico a 1,5 m, só vantagem de longe", () => {
  const perto = modoDoAtaque({ ...base, condicoesAlvo: ["paralisado"] });
  assert.equal(perto.modo, "v");
  assert.equal(perto.critAuto, true);
  const longe = modoDoAtaque({ ...base, adjacente: false, distancia: true, condicoesAlvo: ["paralisado"] });
  assert.equal(longe.modo, "v");
  assert.equal(longe.critAuto, false);
});

test("acerto, erro e crítico", () => {
  assert.deepEqual(resolverAtaque({ naturais: [12], modo: null, bonus: 3, ca: 15 }), { natural: 12, total: 15, acerto: true, critico: false, falhaCritica: false });
  assert.equal(resolverAtaque({ naturais: [11], modo: null, bonus: 3, ca: 15 }).acerto, false);
  assert.equal(resolverAtaque({ naturais: [20], modo: null, bonus: -5, ca: 30 }).critico, true); // 20 natural sempre acerta
  assert.equal(resolverAtaque({ naturais: [1], modo: null, bonus: 20, ca: 5 }).acerto, false); // 1 natural sempre erra
  assert.equal(resolverAtaque({ naturais: [3, 17], modo: "v", bonus: 0, ca: 15 }).natural, 17);
  assert.equal(resolverAtaque({ naturais: [3, 17], modo: "d", bonus: 0, ca: 15 }).natural, 3);
  assert.equal(resolverAtaque({ naturais: [14], modo: null, bonus: 3, ca: 15, critAuto: true }).critico, true); // paralisado a 1,5 m
});

test("defesas do monstro a partir do texto do livro", () => {
  const r = defesasDoMonstro({ resistencias: "frio, fogo, elétrico; concussão, cortante e perfurante de ataques não-mágicos", imunidades: "veneno", vulnerabilidades: "radiante" });
  assert.ok(["frio", "fogo", "elétrico"].every((t) => r.defesas.resistencias.includes(t)));
  assert.ok(!r.defesas.resistencias.includes("cortante")); // condicional: fica só como texto
  assert.equal(r.condicionais.length, 1);
  assert.deepEqual(r.defesas.imunidades, ["veneno"]);
  assert.deepEqual(r.defesas.vulnerabilidades, ["radiante"]);
  assert.deepEqual(defesasDoMonstro({}).defesas, { resistencias: [], vulnerabilidades: [], imunidades: [] });
});

test("dano final com imunidade, resistência e vulnerabilidade", () => {
  const d = { resistencias: ["fogo"], vulnerabilidades: ["radiante"], imunidades: ["veneno"] };
  assert.equal(danoFinal(9, "veneno", d).final, 0);
  assert.equal(danoFinal(9, "fogo", d).final, 4);
  assert.equal(danoFinal(9, "radiante", d).final, 18);
  assert.equal(danoFinal(9, "cortante", d).final, 9);
  assert.equal(danoFinal(9, undefined, d).final, 9);
  assert.equal(danoFinal(10, "fogo", { resistencias: ["fogo"], vulnerabilidades: ["fogo"], imunidades: [] }).final, 10); // se anulam
});

test("ataque de oportunidade: só quando sai do alcance de um hostil", () => {
  const h = [{ id: "g", pos: { col: 3, row: 3 } }];
  assert.deepEqual(ameacasAoSair({ col: 2, row: 3 }, { col: 0, row: 3 }, 1, h), ["g"]); // adjacente → longe
  assert.deepEqual(ameacasAoSair({ col: 2, row: 3 }, { col: 3, row: 2 }, 1, h), []); // continua adjacente
  assert.deepEqual(ameacasAoSair({ col: 0, row: 0 }, { col: 1, row: 0 }, 1, h), []); // nunca esteve adjacente
});

test("recarga, usos por dia e ações lendárias", () => {
  assert.equal(recargaMinima("Sopro de Fogo (Recarga 5–6)"), 5);
  assert.equal(recargaMinima("Mordida"), null);
  assert.equal(usosPorDia("Escravizar (3/Dia)"), 3);
  assert.equal(pontosLendarios("O abolete pode realizar 3 ações lendárias, escolhidas dentre as opções abaixo."), 3);
  assert.equal(pontosLendarios("O dragão pode realizar 2 ações lendárias."), 2);
  const acoes = [{ nome: "Sopro (Recarga 5–6)" }, { nome: "Mordida" }];
  assert.deepEqual(recarregar({ "Sopro (Recarga 5–6)": 1 }, acoes, () => 0.9).gastos, {}); // d6 = 6 recarrega
  assert.deepEqual(recarregar({ "Sopro (Recarga 5–6)": 1 }, acoes, () => 0.1).gastos, { "Sopro (Recarga 5–6)": 1 }); // d6 = 1 não
  assert.deepEqual(recarregar({}, acoes, () => 0.9).recarregadas, []); // não estava gasta
});

test("início do turno zera economia, efeitos e movimento", () => {
  assert.deepEqual(reinicioDoTurno(), { economia: { acao: false, bonus: false, reacao: false }, efeitos: [], movUsado: 0, movExtra: 0 });
});

test("ataques múltiplos: sequência sugerida pelo texto do livro", async () => {
  const { planoAtaquesMultiplos } = await import("./acoes.ts");
  const a = (nome: string, alcance = "alcance 1,5 m") => ({ nome, alcance });
  const nomes = (p: { nome: string }[]) => p.map((x) => x.nome).join("+");
  assert.equal(nomes(planoAtaquesMultiplos("O troglodita realiza três ataques: um com sua mordida e dois com suas garras.", [a("Mordida"), a("Garra")])), "Mordida+Garra+Garra");
  assert.equal(nomes(planoAtaquesMultiplos("O dretch realiza dois ataques: um com sua mordida e um com suas garras.", [a("Mordida"), a("Garras")])), "Mordida+Garras");
  assert.equal(nomes(planoAtaquesMultiplos("O bidrone realiza dois ataques de punho ou dois ataques de azagaia.", [a("Punho"), a("Azagaia", "distância 9/36 m")])), "Punho+Punho");
  assert.equal(nomes(planoAtaquesMultiplos("O rufião realiza dois ataques corpo-a-corpo.", [a("Maça"), a("Besta Pesada", "distância 30/120 m")])), "Maça+Maça");
  assert.equal(nomes(planoAtaquesMultiplos("O drow realiza dois ataques de espada curta.", [a("Espada Curta"), a("Besta de Mão", "distância")])), "Espada Curta+Espada Curta");
  assert.deepEqual(planoAtaquesMultiplos("Texto sem número.", [a("Mordida")]), []);
});
