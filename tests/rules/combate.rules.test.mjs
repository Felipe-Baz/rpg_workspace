// Testes das regras do Firestore do Tracking de combate. Precisam do emulador: `npm run test:rules`.
import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, test } from "node:test";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where } from "firebase/firestore";

const MESTRE = "mestre";
const JOG = "jog1";
const OUTRO = "jog2";
const FORA = "estranho";
let env;

const mesaBase = (extra = {}) => ({ donoUid: MESTRE, membros: [MESTRE, JOG, OUTRO], sistema: "D&D 5e", extensoesNativas: { "tracking-de-combate": { ativa: true, visivelJogadores: true } }, ...extra });

async function semear(mesa = mesaBase()) {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "mesas/m1"), mesa);
    await setDoc(doc(db, "mesas/m1/combates/c1"), { id: "c1", status: "ativo", rodada: 1 });
    await setDoc(doc(db, "mesas/m1/combates/c1/combatentes/ana"), { id: "ana", nome: "Ana", uid: JOG, visivel: true, pos: { col: 0, row: 0 }, movUsado: 0, economia: {}, efeitos: [] });
    await setDoc(doc(db, "mesas/m1/combates/c1/combatentes/bia"), { id: "bia", nome: "Bia", uid: OUTRO, visivel: true, pos: { col: 1, row: 0 } });
    await setDoc(doc(db, "mesas/m1/combates/c1/combatentes/orc"), { id: "orc", nome: "Orc", visivel: true });
    await setDoc(doc(db, "mesas/m1/combates/c1/combatentes/oculto"), { id: "oculto", nome: "Emboscada", visivel: false });
    await setDoc(doc(db, "mesas/m1/combates/c1/mestre/orc"), { pvAtual: 30, ca: 15 });
    await setDoc(doc(db, "mesas/m1/combates/c1/eventos/e1"), { id: "e1", tipo: "dano", texto: "x" });
    await setDoc(doc(db, "mesas/m1/combates/c1/propostas/p1"), { id: "p1", deUid: JOG, status: "acertou", dano: null });
    await setDoc(doc(db, "mesas/m1/combates/c1/propostas/p2"), { id: "p2", deUid: OUTRO, status: "acertou" });
    await setDoc(doc(db, "mesas/m1/combates/c1/zonas/z1"), { id: "z1", nome: "Névoa" });
    await setDoc(doc(db, "mesas/m1/combates/c1/efeitos/f1"), { id: "f1" });
    await setDoc(doc(db, "mesas/m1/combates/c1/reacoes/r1"), { id: "r1", texto: "Reagir?", uids: [], status: "aberta", respostas: {}, criadaEm: 1 });
    await setDoc(doc(db, "mesas/m1/combates/c1/reacoes/r2"), { id: "r2", texto: "Antiga", uids: [], status: "fechada", respostas: {}, criadaEm: 0 });
    await setDoc(doc(db, "mesas/m1/combates/c1/conjuracoes/j1"), { id: "j1", deUid: JOG, status: "pendente" });
    await setDoc(doc(db, "mesas/m1/macros/mc1"), { id: "mc1", nome: "Explosão" });
    await setDoc(doc(db, "mesas/m1/gatilhos/g1"), { id: "g1", nome: "Reforços" });
    await setDoc(doc(db, "mesas/m1/encontros/en1"), { id: "en1", nome: "Emboscada" });
    await setDoc(doc(db, "mesas/m1/monstros/custom-1"), { nome: "Ogro de Gelo", nd: "2" });
    await setDoc(doc(db, "mesas/m1/bau/grupo"), { moedas: { po: 10 } });
  });
}

const como = (uid) => env.authenticatedContext(uid).firestore();
const C = "mesas/m1/combates/c1";

before(async () => {
  env = await initializeTestEnvironment({ projectId: "rpg-rules-test", firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8089 } });
});
after(async () => { await env?.cleanup(); });
beforeEach(() => semear());

describe("extensão desligada ou sistema errado: tudo fechado, até para o mestre", () => {
  for (const [nome, mesa] of [
    ["extensão desligada", mesaBase({ extensoesNativas: { "tracking-de-combate": { ativa: false } } })],
    ["sem a chave da extensão", mesaBase({ extensoesNativas: {} })],
    ["sistema que não é D&D", mesaBase({ sistema: "Tormenta 20" })],
  ]) {
    test(nome, async () => {
      await semear(mesa);
      const db = como(MESTRE);
      await assertFails(getDoc(doc(db, C)));
      await assertFails(setDoc(doc(db, C), { id: "c1" }));
      await assertFails(getDoc(doc(db, "mesas/m1/macros/mc1")));
      await assertFails(getDoc(doc(db, "mesas/m1/bau/grupo")));
    });
  }
});

describe("mestre", () => {
  test("lê e grava tudo do combate", async () => {
    const db = como(MESTRE);
    await assertSucceeds(getDoc(doc(db, C)));
    await assertSucceeds(getDoc(doc(db, `${C}/mestre/orc`)));
    await assertSucceeds(getDoc(doc(db, `${C}/combatentes/oculto`)));
    await assertSucceeds(getDoc(doc(db, `${C}/eventos/e1`)));
    await assertSucceeds(setDoc(doc(db, `${C}/zonas/z2`), { id: "z2" }));
    await assertSucceeds(setDoc(doc(db, "mesas/m1/macros/mc2"), { id: "mc2" }));
    await assertSucceeds(setDoc(doc(db, "mesas/m1/gatilhos/g2"), { id: "g2" }));
    await assertSucceeds(setDoc(doc(db, "mesas/m1/encontros/en2"), { id: "en2" }));
    await assertSucceeds(setDoc(doc(db, "mesas/m1/monstros/custom-2"), { nome: "Variante", nd: "1" }));
    await assertSucceeds(getDoc(doc(db, "mesas/m1/monstros/custom-1")));
    await assertSucceeds(setDoc(doc(db, "mesas/m1/bau/grupo"), { moedas: { po: 99 } }));
  });
});

describe("jogador: o que lê", () => {
  test("lê o combate, os combatentes visíveis, zonas e efeitos", async () => {
    const db = como(JOG);
    await assertSucceeds(getDoc(doc(db, C)));
    await assertSucceeds(getDoc(doc(db, `${C}/combatentes/orc`)));
    await assertSucceeds(getDoc(doc(db, `${C}/zonas/z1`)));
    await assertSucceeds(getDoc(doc(db, `${C}/efeitos/f1`)));
    await assertSucceeds(getDoc(doc(db, "mesas/m1/bau/grupo")));
  });
  test("não lê combatente oculto (nem em consulta sem o filtro)", async () => {
    const db = como(JOG);
    await assertFails(getDoc(doc(db, `${C}/combatentes/oculto`)));
    await assertFails(getDocs(collection(db, `${C}/combatentes`)));
    await assertSucceeds(getDocs(query(collection(db, `${C}/combatentes`), where("visivel", "==", true))));
  });
  test("não lê PV/CA, registro, macros, gatilhos nem encontros", async () => {
    const db = como(JOG);
    await assertFails(getDoc(doc(db, `${C}/mestre/orc`)));
    await assertFails(getDoc(doc(db, `${C}/eventos/e1`)));
    await assertFails(getDoc(doc(db, "mesas/m1/macros/mc1")));
    await assertFails(getDoc(doc(db, "mesas/m1/gatilhos/g1")));
    await assertFails(getDoc(doc(db, "mesas/m1/encontros/en1")));
    await assertFails(getDoc(doc(db, "mesas/m1/monstros/custom-1")));
    await assertFails(setDoc(doc(db, "mesas/m1/monstros/custom-9"), { nome: "x", nd: "1" }));
  });
  test("só lê as próprias propostas e conjurações", async () => {
    const db = como(JOG);
    await assertSucceeds(getDoc(doc(db, `${C}/propostas/p1`)));
    await assertFails(getDoc(doc(db, `${C}/propostas/p2`)));
    await assertSucceeds(getDoc(doc(db, `${C}/conjuracoes/j1`)));
    await assertFails(getDoc(doc(como(OUTRO), `${C}/conjuracoes/j1`)));
  });
  test("quem não é da mesa não lê nada", async () => {
    const db = como(FORA);
    await assertFails(getDoc(doc(db, C)));
    await assertFails(getDoc(doc(db, `${C}/combatentes/orc`)));
    await assertFails(getDoc(doc(db, `${C}/zonas/z1`)));
  });
  test("com a visibilidade desligada pelo mestre, o jogador não vê o combate", async () => {
    await semear(mesaBase({ extensoesNativas: { "tracking-de-combate": { ativa: true, visivelJogadores: false } } }));
    const db = como(JOG);
    await assertFails(getDoc(doc(db, C)));
    await assertFails(getDoc(doc(db, `${C}/combatentes/orc`)));
    await assertFails(getDoc(doc(db, "mesas/m1/bau/grupo")));
    await assertSucceeds(getDoc(doc(como(MESTRE), C)));
  });
});

describe("jogador: o que escreve", () => {
  test("move só o próprio token e só os campos permitidos", async () => {
    const db = como(JOG);
    await assertSucceeds(updateDoc(doc(db, `${C}/combatentes/ana`), { pos: { col: 1, row: 1 }, movUsado: 3 }));
    await assertFails(updateDoc(doc(db, `${C}/combatentes/ana`), { nome: "Ana Hacker" }));
    await assertFails(updateDoc(doc(db, `${C}/combatentes/ana`), { pos: { col: 2, row: 2 }, visivel: false }));
    await assertFails(updateDoc(doc(db, `${C}/combatentes/bia`), { pos: { col: 9, row: 9 } })); // token de outro jogador
    await assertFails(updateDoc(doc(db, `${C}/combatentes/orc`), { pos: { col: 9, row: 9 } })); // monstro
  });
  test("não cria nem apaga combatente, zona, efeito, macro, gatilho ou baú", async () => {
    const db = como(JOG);
    await assertFails(setDoc(doc(db, `${C}/combatentes/novo`), { id: "novo", visivel: true }));
    await assertFails(deleteDoc(doc(db, `${C}/combatentes/ana`)));
    await assertFails(setDoc(doc(db, `${C}/zonas/z9`), { id: "z9" }));
    await assertFails(setDoc(doc(db, `${C}/efeitos/f9`), { id: "f9" }));
    await assertFails(setDoc(doc(db, "mesas/m1/macros/mc9"), { id: "mc9" }));
    await assertFails(setDoc(doc(db, "mesas/m1/gatilhos/g9"), { id: "g9" }));
    await assertFails(setDoc(doc(db, "mesas/m1/bau/grupo"), { moedas: { po: 9999 } }));
    await assertFails(setDoc(doc(db, `${C}/mestre/orc`), { pvAtual: 1 }));
    await assertFails(updateDoc(doc(db, C), { rodada: 99 }));
  });
  test("ataque: cria como si mesmo (status ataque) e só envia o dano depois de acertar", async () => {
    const db = como(JOG);
    await assertSucceeds(setDoc(doc(db, `${C}/propostas/novo`), { id: "novo", deUid: JOG, status: "ataque" }));
    await assertFails(setDoc(doc(db, `${C}/propostas/falso`), { id: "falso", deUid: OUTRO, status: "ataque" }));
    await assertFails(setDoc(doc(db, `${C}/propostas/pronto`), { id: "pronto", deUid: JOG, status: "aplicado" }));
    await assertSucceeds(updateDoc(doc(db, `${C}/propostas/p1`), { dano: 8, status: "dano" }));
    await assertFails(updateDoc(doc(db, `${C}/propostas/p2`), { dano: 8, status: "dano" })); // de outro
    await assertFails(deleteDoc(doc(db, `${C}/propostas/p1`)));
  });
  test("conjuração: só como si mesmo e pendente; não resolve a própria", async () => {
    const db = como(JOG);
    await assertSucceeds(setDoc(doc(db, `${C}/conjuracoes/nova`), { id: "nova", deUid: JOG, status: "pendente" }));
    await assertFails(setDoc(doc(db, `${C}/conjuracoes/falsa`), { id: "falsa", deUid: OUTRO, status: "pendente" }));
    await assertFails(setDoc(doc(db, `${C}/conjuracoes/auto`), { id: "auto", deUid: JOG, status: "aplicada" }));
    await assertFails(updateDoc(doc(db, `${C}/conjuracoes/j1`), { status: "aplicada" }));
  });
  test("registro: o jogador só cria evento de oportunidade e não edita nem apaga", async () => {
    const db = como(JOG);
    await assertSucceeds(setDoc(doc(db, `${C}/eventos/op`), { id: "op", tipo: "oportunidade", texto: "reação" }));
    await assertFails(setDoc(doc(db, `${C}/eventos/dano`), { id: "dano", tipo: "dano", texto: "falso" }));
    await assertFails(updateDoc(doc(db, `${C}/eventos/e1`), { desfeito: true }));
    await assertFails(deleteDoc(doc(db, `${C}/eventos/e1`)));
  });
});

describe("janela de reação", () => {
  test("o jogador lê e responde só por si, só enquanto aberta", async () => {
    const db = como(JOG);
    await assertSucceeds(getDoc(doc(db, `${C}/reacoes/r1`)));
    await assertSucceeds(updateDoc(doc(db, `${C}/reacoes/r1`), { [`respostas.${JOG}`]: "usou" }));
    await assertFails(updateDoc(doc(db, `${C}/reacoes/r1`), { [`respostas.${OUTRO}`]: "usou" }));
    await assertFails(updateDoc(doc(db, `${C}/reacoes/r1`), { [`respostas.${JOG}`]: "talvez" }));
    await assertFails(updateDoc(doc(db, `${C}/reacoes/r2`), { [`respostas.${JOG}`]: "usou" }));
  });
  test("o jogador não cria, não fecha e não apaga; o estranho não lê", async () => {
    const db = como(JOG);
    await assertFails(setDoc(doc(db, `${C}/reacoes/nova`), { id: "nova", status: "aberta", respostas: {} }));
    await assertFails(updateDoc(doc(db, `${C}/reacoes/r1`), { status: "fechada" }));
    await assertFails(deleteDoc(doc(db, `${C}/reacoes/r1`)));
    await assertFails(getDoc(doc(como(FORA), `${C}/reacoes/r1`)));
  });
  test("o mestre abre, fecha e apaga", async () => {
    const db = como(MESTRE);
    await assertSucceeds(setDoc(doc(db, `${C}/reacoes/nova`), { id: "nova", texto: "x", uids: [], status: "aberta", respostas: {}, criadaEm: 2 }));
    await assertSucceeds(updateDoc(doc(db, `${C}/reacoes/r1`), { status: "fechada" }));
    await assertSucceeds(deleteDoc(doc(db, `${C}/reacoes/r2`)));
  });
});
