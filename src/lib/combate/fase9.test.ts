import test from "node:test";
import assert from "node:assert/strict";
import { descreverMapa, rotuloCelula, setaParaDelta } from "./acessibilidade.ts";
import { diffCombate, type SnapshotCombate } from "./eventosCombate.ts";
import { macroDeEventos } from "./macroGravada.ts";
import { inicioDaRodada, montarReplay, resumoNarrativo } from "./replay.ts";
import { faseDaTrilha, trilhaValida, urlAudioValida } from "./trilha.ts";
import { celulasDaZona } from "./zonas.ts";
import { ordenarIniciativa } from "../regras/dnd5e/turno.ts";
import type { Combate, Combatente, Evento, SegredoCombatente, Zona } from "./tipos.ts";

const comb = (id: string, tipo: Combatente["tipo"], extra: Partial<Combatente> = {}): Combatente => ({ id, tipo, nome: id, iniciativa: 10, desempate: 0, pos: null, condicoes: [], faixa: "ileso", visivel: true, derrotado: false, surpreso: false, ...extra });
const seg = (pvAtual: number, pvMax: number): SegredoCombatente => ({ id: "x", pvAtual, pvMax, pvTemp: 0, ca: 10, notas: "" });
const ev = (id: string, em: number, extra: Partial<Evento>): Evento => ({ id, em, rodada: 1, tipo: "info", texto: id, ...extra });

// ---------- replay ----------
test("replay: ordem estável, totais acumulados e desfeito não conta", () => {
  const eventos = [
    ev("c", 30, { tipo: "cura", valor: 4, contra: "jogadores", texto: "Cura em Ana", rodada: 2 }),
    ev("a", 10, { tipo: "dano", valor: 10, contra: "inimigos", texto: "Ana acerta o orc" }),
    ev("b", 20, { tipo: "dano", valor: 7, contra: "jogadores", texto: "Orc acerta Ana", desfeito: true }),
  ];
  const r = montarReplay(eventos);
  assert.deepEqual(r.map((p) => p.texto), ["Ana acerta o orc", "Orc acerta Ana", "Cura em Ana"]);
  assert.deepEqual(r[1].acumulado, { danoJogadores: 0, danoInimigos: 10, curaJogadores: 0, curaInimigos: 0 }); // desfeito não soma
  assert.equal(r[2].acumulado.curaJogadores, 4);
  assert.equal(inicioDaRodada(r, 2), 2);
  assert.equal(inicioDaRodada(r, 9), -1);
  // determinismo: qualquer ordem de chegada dá o mesmo resultado
  assert.deepEqual(montarReplay([...eventos].reverse()), r);
});

test("replay: resumo narrativo por rodada, até um passo", () => {
  const r = montarReplay([ev("a", 1, { tipo: "dano", valor: 5, contra: "inimigos", texto: "x" }), ev("b", 2, { texto: "fim da rodada" }), ev("c", 3, { rodada: 2, tipo: "cura", valor: 3, contra: "jogadores", texto: "y" })]);
  const md = resumoNarrativo(r, "Combate de teste");
  assert.match(md, /# Combate de teste/);
  assert.match(md, /## Rodada 1[\s\S]*## Rodada 2/);
  assert.match(md, /Dano nos inimigos: 5/);
  assert.doesNotMatch(resumoNarrativo(r, "t", 1), /Rodada 2/);
  assert.match(resumoNarrativo([], "Vazio"), /Nada foi registrado/);
});

// ---------- trilha ----------
test("trilha: links válidos e fases pelos eventos", () => {
  assert.equal(urlAudioValida("https://exemplo.com/a.mp3"), true);
  assert.equal(urlAudioValida("/audio/a.mp3"), true);
  assert.equal(urlAudioValida("//evil.com/a.mp3"), false);
  assert.equal(urlAudioValida("http://exemplo.com/a.mp3"), false);
  assert.equal(urlAudioValida("javascript:alert(1)"), false);
  assert.equal(urlAudioValida("https://a b.com"), false);
  assert.deepEqual(trilhaValida({ inicio: "https://x.com/i.mp3", chefe: "lixo", vitoria: 5, chefeId: "boss" }), { inicio: "https://x.com/i.mp3", chefeId: "boss" });

  const cfg = trilhaValida({ inicio: "https://x.com/i.mp3", chefe: "https://x.com/c.mp3", vitoria: "https://x.com/v.mp3", chefeId: "boss" });
  const evento = (e: string, dados: Record<string, unknown> = {}) => ({ evento: e, dados }) as never;
  const ctx = { combatentes: [comb("boss", "monstro"), comb("g", "monstro", { derrotado: true })], segredos: { boss: seg(40, 100) } };
  assert.equal(faseDaTrilha(evento("combate.iniciado"), ctx, cfg, null), "inicio");
  assert.equal(faseDaTrilha(evento("dano.aplicado", { alvo: { id: "boss" } }), ctx, cfg, "inicio"), "chefe");
  assert.equal(faseDaTrilha(evento("dano.aplicado", { alvo: { id: "boss" } }), ctx, cfg, "chefe"), null); // já toca
  assert.equal(faseDaTrilha(evento("dano.aplicado", { alvo: { id: "boss" } }), { ...ctx, segredos: { boss: seg(80, 100) } }, cfg, "inicio"), null);
  assert.equal(faseDaTrilha(evento("dano.aplicado", { alvo: { id: "g" } }), ctx, cfg, null), null);
  assert.equal(faseDaTrilha(evento("combatente.derrotado"), ctx, cfg, "chefe"), null); // o chefe vive
  assert.equal(faseDaTrilha(evento("combatente.derrotado"), { ...ctx, combatentes: [comb("boss", "monstro", { derrotado: true })] }, cfg, "chefe"), "vitoria");
  assert.equal(faseDaTrilha(evento("combate.iniciado"), ctx, { chefe: cfg.chefe }, null), null); // fase sem link não toca
});

// ---------- acessibilidade ----------
test("rótulos de célula e descrição do mapa", () => {
  assert.equal(rotuloCelula({ col: 0, row: 0 }), "A1");
  assert.equal(rotuloCelula({ col: 25, row: 9 }), "Z10");
  assert.equal(rotuloCelula({ col: 26, row: 0 }), "AA1");
  assert.deepEqual(setaParaDelta("ArrowUp"), { col: 0, row: -1 });
  assert.equal(setaParaDelta("a"), null);
  const t = descreverMapa({
    grade: { colunas: 10, linhas: 8 }, turnoId: "ana",
    combatentes: [comb("ana", "jogador", { nome: "Ana", pos: { col: 0, row: 0 } }), comb("orc", "monstro", { nome: "Orc", pos: { col: 3, row: 0 }, condicoes: ["caido"], derrotado: true }), comb("fora", "npc", { pos: null })],
    terreno: new Set(["1,1", "2,2"]),
    zonas: [{ nome: "Névoa", forma: "esfera", metros: 6, origem: { col: 5, row: 5 }, terrenoDificil: true } as Zona],
  });
  assert.match(t, /10 colunas por 8 linhas/);
  assert.match(t, /Ana \(jogador\) em A1, na vez/);
  assert.match(t, /Orc \(inimigo\) em D1, derrotado, condições: caido, a 4,5 m de Ana/);
  assert.doesNotMatch(t, /fora/); // sem posição, fora do mapa
  assert.match(t, /Zona Névoa \(esfera, 6 m\) a partir de F6, terreno difícil/);
  assert.match(t, /2 célula\(s\) de terreno difícil/);
});

// ---------- macro gravada ----------
test("macro gravada: agrupa o mesmo efeito em vários alvos e ignora desfeito e extensões", () => {
  const passos = macroDeEventos([
    ev("1", 1, { tipo: "dano", valor: 12, tipoDano: "fogo", contra: "inimigos" }),
    ev("2", 2, { tipo: "dano", valor: 12, tipoDano: "fogo", contra: "inimigos" }),
    ev("3", 3, { tipo: "dano", valor: 99, contra: "inimigos", desfeito: true }),
    ev("4", 4, { tipo: "cura", valor: 5, contra: "jogadores", origem: "extensao-x" }),
    ev("5", 5, { tipo: "condicao", condicao: "amedrontado", ligar: true, contra: "inimigos" }),
    ev("6", 6, { tipo: "info", texto: "nada" }),
    ev("7", 7, { tipo: "cura", valor: 3, contra: "jogadores" }),
  ]);
  assert.deepEqual(passos, [
    { tipo: "dano", alvo: "inimigos", dado: "12", tipoDano: "fogo" },
    { tipo: "condicao", alvo: "selecionado", condicao: "amedrontado", ligar: true },
    { tipo: "cura", alvo: "selecionado", dado: "3" },
  ]);
  assert.deepEqual(macroDeEventos([]), []);
});

// ---------- carga: 40 tokens e 10 zonas ----------
test("carga: 40 tokens e 10 zonas ficam folgados nas operações puras", () => {
  const grade = { colunas: 40, linhas: 30 };
  const combatentes = Array.from({ length: 40 }, (_, i) => comb(`c${i}`, i % 4 === 0 ? "jogador" : "monstro", { nome: `Token ${i}`, iniciativa: i, pos: { col: i % 40, row: Math.floor(i / 4) } }));
  const zonas = Array.from({ length: 10 }, (_, i) => ({ id: `z${i}`, nome: `Zona ${i}`, forma: "esfera", metros: 9, origem: { col: 4 * i, row: 10 }, cor: "#f00", tipo: "perigo", terrenoDificil: false, texto: "", criadaRodada: 1, concentracao: false, auto: false, criadaEm: 0 }) as Zona);
  const combate = { id: "x", status: "ativo", rodada: 1, turnoId: "c0", grade, criadoEm: 0 } as Combate;
  const snap = (cs: Combatente[]): SnapshotCombate => ({ combate, combatentes: cs, zonas, eventos: [], conjuracoes: [] });
  const antes = snap(combatentes);
  const depois = snap(combatentes.map((c, i) => (i % 2 ? { ...c, pos: { col: c.pos!.col, row: c.pos!.row + 1 } } : c)));

  const inicio = performance.now();
  let celulas = 0;
  for (let i = 0; i < 200; i++) {
    for (const z of zonas) celulas += celulasDaZona(z, grade).size;
    ordenarIniciativa(combatentes);
    diffCombate(antes, depois);
    descreverMapa({ grade, combatentes, zonas, turnoId: "c0" });
  }
  const ms = performance.now() - inicio;
  assert.ok(celulas > 0);
  assert.ok(ms < 3000, `200 ciclos levaram ${Math.round(ms)} ms`);
  // replay de um combate longo também é barato
  const eventos = Array.from({ length: 5000 }, (_, i) => ev(`e${i}`, i, { tipo: "dano", valor: 3, contra: "inimigos", rodada: 1 + Math.floor(i / 100) }));
  const t2 = performance.now();
  montarReplay(eventos);
  assert.ok(performance.now() - t2 < 1000);
});
