import test from "node:test";
import assert from "node:assert/strict";
import { alvosDoPasso, condicaoExtraVale, expressaoCritica, gatilhoCompostoDispara, gatilhoDispara, preverMacro, resolverTexto, salvaguardaPassou, validarGatilho, validarMacro } from "./automacao.ts";
import type { Combatente, SegredoCombatente } from "./tipos.ts";

const comb = (id: string, tipo: Combatente["tipo"], extra: Partial<Combatente> = {}): Combatente => ({ id, tipo, nome: id, iniciativa: 1, desempate: 0, pos: null, condicoes: [], faixa: "ileso", visivel: true, derrotado: false, surpreso: false, ...extra });
const seg = (pvAtual: number, pvMax: number): SegredoCombatente => ({ id: "x", pvAtual, pvMax, pvTemp: 0, ca: 10, notas: "" });
const id = () => "novo-id";

test("regra da casa: crítico dobra os dados (livro) ou vale o máximo + rolagem", () => {
  assert.equal(expressaoCritica("2d6+3", false), "2d6+3");
  assert.equal(expressaoCritica("2d6+3", true), "4d6+3");
  assert.equal(expressaoCritica("2d6+3", true, { criticoMaximo: true }), "12+2d6+3");
  assert.equal(expressaoCritica("1d8+1d6", true, { criticoMaximo: true }), "14+1d8+1d6");
});

test("regra da casa: 20 e 1 naturais na salvaguarda só valem quando ligada", () => {
  assert.equal(salvaguardaPassou(20, 8, 15), false);
  assert.equal(salvaguardaPassou(20, 8, 15, { salvaguardaNaturais: true }), true);
  assert.equal(salvaguardaPassou(1, 25, 15, { salvaguardaNaturais: true }), false);
  assert.equal(salvaguardaPassou(12, 15, 15), true);
});

test("parâmetros das macros", () => {
  assert.equal(resolverTexto("{dano}d6 de fogo, CD {cd}, {nada}", { dano: "8", cd: "15" }), "8d6 de fogo, CD 15, {nada}");
});

test("importar macro: válida ganha id novo; passo ruim invalida tudo", () => {
  const ok = validarMacro({ nome: "Explosão do dragão", parametros: [{ id: "dano", rotulo: "Dados", padrao: "12" }], passos: [
    { tipo: "dano", alvo: "jogadores", dado: "{dano}d6", tipoDano: "fogo", salvaguarda: { atributo: "des", cd: "{cd}", aoSucesso: "metade" } },
    { tipo: "zona", nome: "Chamas", forma: "esfera", metros: 6, rodadas: 3 }, { tipo: "mensagem", texto: "O dragão ruge!" },
  ] }, id);
  assert.equal(ok?.id, "novo-id");
  assert.equal(ok?.passos.length, 3);
  assert.equal(validarMacro({ nome: "x", passos: [{ tipo: "dano", alvo: "alguem", dado: "1d6", tipoDano: "" }] }, id), null);
  assert.equal(validarMacro({ nome: "x", passos: [] }, id), null);
  assert.equal(validarMacro({ nome: "", passos: [{ tipo: "mensagem", texto: "a" }] }, id), null);
  assert.equal(validarMacro({ nome: "x", parametros: [{ id: "a b" }], passos: [{ tipo: "mensagem", texto: "a" }] }, id), null);
  assert.equal(validarMacro({ nome: "x", passos: [{ tipo: "dano", alvo: "todos", dado: "1d6", tipoDano: "", salvaguarda: { atributo: "xx", cd: "10", aoSucesso: "nada" } }] }, id), null);
  assert.equal(validarMacro("lixo", id), null);
});

test("alvos do passo: derrotados e objetos ficam de fora", () => {
  const c = [comb("a", "jogador"), comb("b", "monstro"), comb("c", "monstro", { derrotado: true }), comb("o", "objeto"), comb("n", "npc")];
  assert.deepEqual(alvosDoPasso("inimigos", c, null).map((x) => x.id), ["b", "n"]);
  assert.deepEqual(alvosDoPasso("jogadores", c, null).map((x) => x.id), ["a"]);
  assert.deepEqual(alvosDoPasso("todos", c, null).map((x) => x.id), ["a", "b", "n"]);
  assert.deepEqual(alvosDoPasso("selecionado", c, "b").map((x) => x.id), ["b"]);
  assert.deepEqual(alvosDoPasso("selecionado", c, null), []);
  assert.deepEqual(alvosDoPasso("selecionado", c, "c"), []); // derrotado
});

test("gatilhos: quando dispara", () => {
  const combatentes = [comb("a", "jogador"), comb("chefe", "monstro", { nome: "Dragão Vermelho" }), comb("g", "monstro", { derrotado: true })];
  const ctx = { combatentes, segredos: { chefe: seg(40, 100) } };
  const ev = (evento: string, dados: Record<string, unknown>) => ({ evento, dados }) as never;
  assert.equal(gatilhoDispara({ tipo: "combate-inicia" }, ev("combate.iniciado", {}), ctx), true);
  assert.equal(gatilhoDispara({ tipo: "rodada", n: 3 }, ev("rodada.avancada", { rodada: 3 }), ctx), true);
  assert.equal(gatilhoDispara({ tipo: "rodada", n: 3 }, ev("rodada.avancada", { rodada: 2 }), ctx), false);
  assert.equal(gatilhoDispara({ tipo: "rodada", n: null }, ev("rodada.avancada", { rodada: 7 }), ctx), true);
  assert.equal(gatilhoDispara({ tipo: "turno-de", nome: "dragao" }, ev("turno.iniciado", { combatente: { nome: "Dragão Vermelho" } }), ctx), true); // sem acento e parcial
  assert.equal(gatilhoDispara({ tipo: "derrotado", nome: "" }, ev("combatente.derrotado", { combatente: { nome: "Goblin" } }), ctx), true);
  assert.equal(gatilhoDispara({ tipo: "derrotado", nome: "dragão" }, ev("combatente.derrotado", { combatente: { nome: "Goblin" } }), ctx), false);
  assert.equal(gatilhoDispara({ tipo: "vida-abaixo", nome: "dragão", pct: 50 }, ev("dano.aplicado", { alvo: { id: "chefe", nome: "Dragão Vermelho" } }), ctx), true); // 40% < 50%
  assert.equal(gatilhoDispara({ tipo: "vida-abaixo", nome: "dragão", pct: 30 }, ev("dano.aplicado", { alvo: { id: "chefe", nome: "Dragão Vermelho" } }), ctx), false);
  assert.equal(gatilhoDispara({ tipo: "todos-inimigos-derrotados" }, ev("combatente.derrotado", {}), ctx), false); // o chefe ainda vive
  assert.equal(gatilhoDispara({ tipo: "todos-inimigos-derrotados" }, ev("combatente.derrotado", {}), { ...ctx, combatentes: [comb("g", "monstro", { derrotado: true })] }), true);
});

test("importar gatilho", () => {
  const g = validarGatilho({ nome: "Reforços", quando: { tipo: "vida-abaixo", nome: "chefe", pct: 50 }, entao: { tipo: "reforcos", monstroId: "goblin", qtd: 4 }, umaVez: true }, id);
  assert.deepEqual(g && { q: g.quando.tipo, e: g.entao.tipo, u: g.umaVez, a: g.ativo }, { q: "vida-abaixo", e: "reforcos", u: true, a: true });
  assert.equal(validarGatilho({ nome: "x", quando: { tipo: "vida-abaixo", nome: "c", pct: 500 }, entao: { tipo: "mensagem", texto: "a" } }, id), null);
  assert.equal(validarGatilho({ nome: "x", quando: { tipo: "combate-inicia" }, entao: { tipo: "reforcos", monstroId: "g", qtd: 99 } }, id), null);
  assert.equal(validarGatilho({ nome: "", quando: { tipo: "combate-inicia" }, entao: { tipo: "mensagem", texto: "a" } }, id), null);
});

test("gatilho composto: ou e também", () => {
  const combatentes = [comb("chefe", "monstro", { nome: "Dragão" }), comb("g1", "monstro"), comb("g2", "monstro", { derrotado: true })];
  const ctx = { combatentes, segredos: { chefe: seg(40, 100) }, rodada: 3 };
  const ev = (evento: string, dados: Record<string, unknown>) => ({ evento, dados }) as never;
  const derrota = ev("combatente.derrotado", { combatente: { nome: "Goblin" } });
  // ou: qualquer um dos "quando"
  assert.equal(gatilhoCompostoDispara({ quando: { tipo: "rodada", n: 9 }, ou: [{ tipo: "derrotado", nome: "" }] }, derrota, ctx), true);
  assert.equal(gatilhoCompostoDispara({ quando: { tipo: "rodada", n: 9 } }, derrota, ctx), false);
  // também: todas precisam valer
  assert.equal(gatilhoCompostoDispara({ quando: { tipo: "derrotado", nome: "" }, tambem: [{ tipo: "rodada-minima", n: 3 }, { tipo: "inimigos-vivos-ate", n: 2 }] }, derrota, ctx), true);
  assert.equal(gatilhoCompostoDispara({ quando: { tipo: "derrotado", nome: "" }, tambem: [{ tipo: "rodada-minima", n: 4 }] }, derrota, ctx), false);
  assert.equal(condicaoExtraVale({ tipo: "inimigos-vivos-ate", n: 1 }, ctx), false); // chefe e g1 vivos
  assert.equal(condicaoExtraVale({ tipo: "vida-abaixo", nome: "drag", pct: 50 }, ctx), true);
  assert.equal(condicaoExtraVale({ tipo: "vida-abaixo", nome: "drag", pct: 30 }, ctx), false);
});

test("importar gatilho composto valida ou e também", () => {
  const base = { nome: "x", quando: { tipo: "combate-inicia" }, entao: { tipo: "mensagem", texto: "a" } };
  const g = validarGatilho({ ...base, ou: [{ tipo: "rodada", n: 2 }], tambem: [{ tipo: "rodada-minima", n: 2 }] }, id);
  assert.equal(g?.ou?.length, 1);
  assert.equal(g?.tambem?.[0].tipo, "rodada-minima");
  assert.equal(validarGatilho({ ...base, tambem: [{ tipo: "rodada-minima", n: 0 }] }, id), null);
  assert.equal(validarGatilho({ ...base, ou: [{ tipo: "lixo" }] }, id), null);
  assert.equal(validarGatilho(base, id)?.ou, undefined);
});

test("prévia da macro: alvos, parâmetros e avisos sem aplicar nada", () => {
  const c = [comb("a", "jogador", { nome: "Ana" }), comb("b", "monstro", { nome: "Orc" })];
  const r = preverMacro({ passos: [
    { tipo: "dano", alvo: "inimigos", dado: "{dano}d6", tipoDano: "fogo", salvaguarda: { atributo: "des", cd: "{cd}", aoSucesso: "metade" } },
    { tipo: "condicao", alvo: "selecionado", condicao: "caído", ligar: true },
    { tipo: "zona", nome: "Fogo", forma: "esfera", metros: 6 },
  ] }, { dano: "8" }, c, null);
  assert.match(r.linhas[0], /8d6 fogo em Orc, salvaguarda DES CD \{cd\}/);
  assert.equal(r.avisos.length, 3); // CD sem valor, sem alvo selecionado, zona sem token
  const ok = preverMacro({ passos: [{ tipo: "cura", alvo: "jogadores", dado: "2d4" }] }, {}, c, null);
  assert.deepEqual(ok.avisos, []);
  assert.match(ok.linhas[0], /Cura 2d4 em Ana/);
});
