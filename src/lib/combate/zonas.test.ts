import test from "node:test";
import assert from "node:assert/strict";
import { ZONAS_MAGIA, areaDaZonaConhecida, corDoDano, terrenoDificilTotal, zonaContem, zonaDaMagia, zonaExpirou, zonasEm, zonasEntradas, celulasDaZona } from "./zonas.ts";
import type { Zona } from "./tipos.ts";
import magias from "../../data/dnd5e/phb/magias.json" with { type: "json" };

const G = { colunas: 30, linhas: 30 };
const z = (extra: Partial<Zona> = {}): Zona => ({ id: "z1", nome: "Névoa", forma: "esfera", metros: 6, origem: { col: 10, row: 10 }, cor: "#999", tipo: "obscurece", terrenoDificil: false, texto: "", criadaRodada: 1, concentracao: true, auto: false, criadaEm: 0, ...extra });

test("toda zona conhecida aponta para uma magia que existe no catálogo e usa uma forma válida", () => {
  const ids = new Set((magias as { id: string }[]).map((m) => m.id));
  for (const [id, m] of Object.entries(ZONAS_MAGIA)) {
    assert.ok(ids.has(id), `magia inexistente: ${id}`);
    assert.ok(["esfera", "cilindro", "cubo", "cone", "linha"].includes(m.forma));
    assert.ok(m.metros > 0 && m.nome && m.texto);
  }
  assert.deepEqual(areaDaZonaConhecida("espiritos-guardioes"), { forma: "esfera", metros: 4.5, origem: "conjurador" });
  assert.equal(areaDaZonaConhecida("bola-de-fogo"), null);
});

test("zona criada a partir da magia: duração, concentração e dono", () => {
  const n = zonaDaMagia("muralha-de-fogo", { origem: { col: 5, row: 5 }, direcao: { col: 5, row: 0 }, donoId: "c1", cd: 15, rodada: 3, concentracao: true })!;
  assert.equal(n.expiraRodada, 13); // 1 minuto = 10 rodadas
  assert.equal(n.donoId, "c1");
  assert.equal(n.gatilho?.dano?.tipo, "fogo");
  assert.equal(n.cd, 15);
  assert.equal(zonaDaMagia("nao-existe", { origem: { col: 0, row: 0 }, rodada: 1, concentracao: false }), null);
  assert.equal(zonaDaMagia("teia", { origem: { col: 0, row: 0 }, rodada: 1, concentracao: true })!.terrenoDificil, true);
});

test("quem está dentro e quem entrou", () => {
  const zonas = [z()];
  assert.deepEqual(zonasEm(zonas, G, { col: 10, row: 10 }), ["z1"]);
  assert.deepEqual(zonasEm(zonas, G, { col: 20, row: 20 }), []);
  assert.equal(zonasEntradas(zonas, G, { col: 20, row: 10 }, { col: 12, row: 10 }).length, 1); // entrou
  assert.equal(zonasEntradas(zonas, G, { col: 9, row: 10 }, { col: 12, row: 10 }).length, 0); // já estava dentro
  assert.equal(zonasEntradas(zonas, G, { col: 20, row: 10 }, { col: 22, row: 10 }).length, 0); // continua fora
  // token grande: basta uma célula da pegada
  assert.equal(zonaContem(celulasDaZona(zonas[0], G), { col: 14, row: 10 }, 2), true);
});

test("expiração por rodada", () => {
  assert.equal(zonaExpirou({ expiraRodada: 13 }, 12), false);
  assert.equal(zonaExpirou({ expiraRodada: 13 }, 13), true);
  assert.equal(zonaExpirou({}, 99), false); // sem prazo: só some com a concentração ou à mão
});

test("terreno difícil soma o marcado e o das zonas", () => {
  const s = terrenoDificilTotal(["0,0"], [z({ terrenoDificil: true, metros: 1.5 }), z({ id: "z2", terrenoDificil: false, origem: { col: 25, row: 25 } })], G);
  assert.ok(s.has("0,0") && s.has("10,10"));
  assert.equal(s.has("25,25"), false);
});

test("cores por tipo de dano", () => {
  assert.equal(corDoDano("fogo"), "#f97316");
  assert.equal(corDoDano("Elétrico"), "#facc15");
  assert.equal(corDoDano("cura"), "#4ade80");
  assert.equal(corDoDano("desconhecido"), "#e5e7eb");
  assert.equal(corDoDano(undefined), "#e5e7eb");
});
