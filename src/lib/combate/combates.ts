"use client";

import { useEffect, useMemo, useState } from "react";
import { FieldPath, collection, deleteDoc, deleteField, doc, limit, onSnapshot, orderBy, query, setDoc, updateDoc, where, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { cabeNaGrade, chave, pegada } from "../regras/dnd5e/grade";
import { sanearParedes, type Paredes, type TipoParede } from "./paredes";
import { GRADE_PADRAO, type GradeCombate, type Combatente, type Combate, type Conjuracao, type Efeito, type Evento, type Proposta, type Reacao, type Zona, type Posicao, type SegredoCombatente } from "./tipos";

// Camada de dados do Tracking de combate. Tudo em mesas/{mesaId}/combates/{combateId}[...]; só existe com a extensão ligada
// (as regras do Firestore conferem). A parte pública do combatente é `combatentes/{id}`; números exatos ficam em `mestre/{id}`.

const colCombates = (mesaId: string) => collection(db, "mesas", mesaId, "combates");
const refCombate = (mesaId: string, cid: string) => doc(db, "mesas", mesaId, "combates", cid);
const refCombatente = (mesaId: string, cid: string, id: string) => doc(db, "mesas", mesaId, "combates", cid, "combatentes", id);
const refSegredo = (mesaId: string, cid: string, id: string) => doc(db, "mesas", mesaId, "combates", cid, "mestre", id);

/** O firestore recusa `undefined`: remove os campos vazios. */
const limpo = <T extends object>(o: T): T => JSON.parse(JSON.stringify(o)) as T;

export type EstadoCombate = {
  combate: Combate | null;
  combatentes: Combatente[];
  /** Só o mestre recebe (id do combatente → números exatos). */
  segredos: Record<string, SegredoCombatente>;
  carregado: boolean;
};

/**
 * Combate em andamento (preparando ou ativo) com combatentes e, para o mestre, os segredos. Um por mesa por vez.
 * O jogador só consulta os combatentes visíveis (as regras negam a leitura dos ocultos).
 */
export function useCombateAtivo(mesaId: string, comoMestre: boolean, habilitado: boolean): EstadoCombate {
  const [combate, setCombate] = useState<{ chave: string; valor: Combate | null } | null>(null);
  const chave = `${mesaId}:${habilitado}`;
  useEffect(() => {
    if (!habilitado || !mesaId) return;
    return onSnapshot(
      query(colCombates(mesaId), where("status", "in", ["preparando", "ativo"])),
      (snap) => {
        const lista = snap.docs.map((d) => d.data() as Combate).sort((a, b) => b.criadoEm - a.criadoEm);
        setCombate({ chave, valor: lista[0] ?? null });
      },
      (e) => { console.error("combate:", e); setCombate({ chave, valor: null }); },
    );
  }, [mesaId, habilitado, chave]);
  const atual = combate?.chave === chave ? combate.valor : null;
  const cid = atual?.id ?? "";

  const [comb, setComb] = useState<{ cid: string; itens: Combatente[] } | null>(null);
  useEffect(() => {
    if (!cid) return;
    const base = collection(db, "mesas", mesaId, "combates", cid, "combatentes");
    return onSnapshot(
      comoMestre ? query(base) : query(base, where("visivel", "==", true)),
      (snap) => setComb({ cid, itens: snap.docs.map((d) => d.data() as Combatente) }),
      (e) => { console.error("combatentes:", e); setComb({ cid, itens: [] }); },
    );
  }, [mesaId, cid, comoMestre]);

  const [seg, setSeg] = useState<{ cid: string; itens: Record<string, SegredoCombatente> } | null>(null);
  useEffect(() => {
    if (!cid || !comoMestre) return;
    return onSnapshot(
      query(collection(db, "mesas", mesaId, "combates", cid, "mestre")),
      (snap) => setSeg({ cid, itens: Object.fromEntries(snap.docs.map((d) => [d.id, d.data() as SegredoCombatente])) }),
      (e) => { console.error("segredos do combate:", e); setSeg({ cid, itens: {} }); },
    );
  }, [mesaId, cid, comoMestre]);

  const combatentes = useMemo(() => (comb?.cid === cid ? comb.itens : []), [comb, cid]);
  const carregado = !habilitado || (combate?.chave === chave && (!cid || (comb?.cid === cid && (!comoMestre || seg?.cid === cid))));
  return { combate: atual, combatentes, segredos: seg?.cid === cid ? seg.itens : {}, carregado };
}

export type NovoCombatente = Omit<Combatente, "id" | "faixa" | "derrotado" | "surpreso" | "condicoes" | "visivel" | "pos"> & Partial<Pick<Combatente, "faixa" | "derrotado" | "surpreso" | "condicoes" | "visivel" | "pos">> & { segredo?: Partial<Omit<SegredoCombatente, "id">> };

function montar(n: NovoCombatente, pos: Posicao | null): { c: Combatente; s: SegredoCombatente } {
  const id = crypto.randomUUID();
  const { segredo, ...resto } = n;
  const c: Combatente = { faixa: "ileso", derrotado: false, surpreso: false, condicoes: [], visivel: true, pos, ...resto, id };
  return { c: limpo(c), s: { id, pvAtual: 0, pvMax: 0, pvTemp: 0, ca: 10, notas: "", ...segredo } };
}

/** Posição inicial livre: preenche as colunas da esquerda (jogadores e aliados) ou da direita (os demais), de cima para baixo. */
export function posicaoInicial(tipo: Combatente["tipo"], ocupadas: ReadonlySet<string>, grade: GradeCombate = GRADE_PADRAO, tam = 1): Posicao {
  const lado = tipo === "jogador" || tipo === "aliado";
  const cols = lado ? [1, 2, 0, 3, 4, 5] : [grade.colunas - 1 - tam, grade.colunas - 2 - tam, grade.colunas - tam, grade.colunas - 3 - tam, grade.colunas - 4 - tam];
  for (const col of cols) for (let row = 0; row + tam <= grade.linhas; row += 1) {
    const o = { col, row };
    if (cabeNaGrade(o, tam, grade) && !pegada(o, tam).some((c) => ocupadas.has(chave(c)))) return o;
  }
  for (let row = 0; row + tam <= grade.linhas; row++) for (let col = 0; col + tam <= grade.colunas; col++) {
    const o = { col, row };
    if (!pegada(o, tam).some((c) => ocupadas.has(chave(c)))) return o;
  }
  return { col: 0, row: 0 };
}

/** Cria o combate (preparando) já com os combatentes informados. Os jogadores da mesa o veem na hora. */
export async function criarCombate(mesaId: string, iniciais: NovoCombatente[], opcoes: { grade?: GradeCombate; mapa?: Combate["mapa"]; terreno?: string[]; paredes?: Paredes; nevoa?: boolean } = {}): Promise<string> {
  const id = crypto.randomUUID();
  const grade = opcoes.grade ?? GRADE_PADRAO;
  const combate: Combate = limpo({ id, status: "preparando", rodada: 0, turnoId: null, grade, mapa: opcoes.mapa, ...(opcoes.terreno?.length ? { terreno: opcoes.terreno } : {}), ...(opcoes.paredes && Object.keys(opcoes.paredes).length ? { paredes: sanearParedes(opcoes.paredes, grade) } : {}), nevoa: opcoes.nevoa ?? true, criadoEm: Date.now() });
  const batch = writeBatch(db);
  batch.set(refCombate(mesaId, id), combate);
  const ocupadas = new Set<string>();
  for (const n of iniciais) {
    const pos = n.pos ?? posicaoInicial(n.tipo, ocupadas, grade, n.tam ?? 1);
    for (const x of pegada(pos, n.tam ?? 1)) ocupadas.add(chave(x));
    const { c, s } = montar(n, pos);
    batch.set(refCombatente(mesaId, id, c.id), c);
    batch.set(refSegredo(mesaId, id, c.id), s);
  }
  await batch.commit();
  return id;
}

/** Adiciona ao combate e devolve a posição escolhida (para o próximo da fila não cair na mesma célula). */
export async function adicionarCombatente(mesaId: string, cid: string, n: NovoCombatente, ocupadas: ReadonlySet<string>, grade: GradeCombate = GRADE_PADRAO): Promise<Posicao> {
  const { c, s } = montar(n, n.pos ?? posicaoInicial(n.tipo, ocupadas, grade, n.tam ?? 1));
  const batch = writeBatch(db);
  batch.set(refCombatente(mesaId, cid, c.id), c);
  batch.set(refSegredo(mesaId, cid, c.id), s);
  await batch.commit();
  return c.pos!;
}

/** Põe (ou, com `null`, tira) uma parede/porta numa aresta, sem regravar as demais (vários cliques seguidos não se atropelam). */
export const definirParede = (mesaId: string, cid: string, aresta: string, tipo: TipoParede | null) =>
  updateDoc(refCombate(mesaId, cid), new FieldPath("paredes", aresta), tipo ?? deleteField());
export const atualizarCombate = (mesaId: string, cid: string, patch: Partial<Omit<Combate, "id">>) => updateDoc(refCombate(mesaId, cid), limpo(patch));
export const atualizarCombatente = (mesaId: string, cid: string, id: string, patch: Partial<Omit<Combatente, "id">>) => updateDoc(refCombatente(mesaId, cid, id), limpo(patch));
export const atualizarSegredo = (mesaId: string, cid: string, id: string, patch: Partial<Omit<SegredoCombatente, "id">>) => setDoc(refSegredo(mesaId, cid, id), limpo(patch), { merge: true });
/** Posição gravada só ao soltar o token (nada de escrita a cada pixel). O jogador só move o próprio (as regras conferem). */
export const moverToken = (mesaId: string, cid: string, id: string, pos: Posicao, movUsado?: number) => updateDoc(refCombatente(mesaId, cid, id), movUsado === undefined ? { pos } : { pos, movUsado });
export const encerrarCombate = (mesaId: string, cid: string, resumo?: Combate["resumo"]) => updateDoc(refCombate(mesaId, cid), limpo({ status: "encerrado" as const, turnoId: null, ...(resumo ? { resumo } : {}) }));

export async function removerCombatente(mesaId: string, cid: string, id: string) {
  const batch = writeBatch(db);
  batch.delete(refCombatente(mesaId, cid, id));
  batch.delete(refSegredo(mesaId, cid, id));
  await batch.commit();
}

// ---------- propostas (ataques dos jogadores) e eventos (log do mestre) ----------
const colPropostas = (mesaId: string, cid: string) => collection(db, "mesas", mesaId, "combates", cid, "propostas");
const colEventos = (mesaId: string, cid: string) => collection(db, "mesas", mesaId, "combates", cid, "eventos");

/** Mestre: as propostas recentes de todos. Jogador: só as próprias (as regras exigem o filtro). */
export function usePropostas(mesaId: string, cid: string | undefined, uid: string, comoMestre: boolean) {
  const [estado, setEstado] = useState<{ chave: string; itens: Proposta[] } | null>(null);
  const chave = `${mesaId}:${cid}:${uid}:${comoMestre}`;
  useEffect(() => {
    if (!cid || !mesaId || !uid) return;
    const q = comoMestre ? query(colPropostas(mesaId, cid), orderBy("em", "desc"), limit(60)) : query(colPropostas(mesaId, cid), where("deUid", "==", uid));
    return onSnapshot(q, (s) => setEstado({ chave, itens: s.docs.map((d) => d.data() as Proposta) }), (e) => { console.error("propostas:", e); setEstado({ chave, itens: [] }); });
  }, [mesaId, cid, uid, comoMestre, chave]);
  const itens = estado?.chave === chave ? estado.itens : [];
  return [...itens].sort((a, b) => b.em - a.em);
}

export const criarProposta = (mesaId: string, cid: string, p: Omit<Proposta, "id" | "em" | "status">) => {
  const id = crypto.randomUUID();
  return setDoc(doc(colPropostas(mesaId, cid), id), limpo({ ...p, id, status: "ataque" as const, em: Date.now() })).then(() => id);
};
export const atualizarProposta = (mesaId: string, cid: string, id: string, patch: Partial<Omit<Proposta, "id">>) => updateDoc(doc(colPropostas(mesaId, cid), id), limpo(patch));

/** Log do mestre (os mais recentes primeiro). */
export function useEventos(mesaId: string, cid: string | undefined, habilitado: boolean) {
  const [estado, setEstado] = useState<{ chave: string; itens: Evento[] } | null>(null);
  const chave = `${mesaId}:${cid}:${habilitado}`;
  useEffect(() => {
    if (!cid || !habilitado) return;
    return onSnapshot(query(colEventos(mesaId, cid), orderBy("em", "desc"), limit(80)), (s) => setEstado({ chave, itens: s.docs.map((d) => d.data() as Evento) }), () => setEstado({ chave, itens: [] }));
  }, [mesaId, cid, habilitado, chave]);
  return estado?.chave === chave ? estado.itens : [];
}

/** Registro inteiro do combate para o replay (mais antigo primeiro, até 3000 eventos). Só o mestre lê. */
export function useEventosReplay(mesaId: string, cid: string | undefined, habilitado: boolean) {
  const [estado, setEstado] = useState<{ chave: string; itens: Evento[] } | null>(null);
  const chave = `${mesaId}:${cid}:${habilitado}`;
  useEffect(() => {
    if (!cid || !habilitado) return;
    return onSnapshot(query(colEventos(mesaId, cid), orderBy("em", "asc"), limit(3000)), (s) => setEstado({ chave, itens: s.docs.map((d) => d.data() as Evento) }), () => setEstado({ chave, itens: [] }));
  }, [mesaId, cid, habilitado, chave]);
  return estado?.chave === chave ? estado.itens : [];
}

export function registrarEvento(mesaId: string, cid: string, e: Omit<Evento, "id" | "em">) {
  const id = crypto.randomUUID();
  return setDoc(doc(colEventos(mesaId, cid), id), limpo({ ...e, id, em: Date.now() }));
}
export const marcarDesfeito = (mesaId: string, cid: string, id: string) => updateDoc(doc(colEventos(mesaId, cid), id), { desfeito: true });

// ---------- conjurações (magias com alvos) ----------
const colConjuracoes = (mesaId: string, cid: string) => collection(db, "mesas", mesaId, "combates", cid, "conjuracoes");

/** Mestre: as recentes de todos. Jogador: só as próprias. */
export function useConjuracoes(mesaId: string, cid: string | undefined, uid: string, comoMestre: boolean) {
  const [estado, setEstado] = useState<{ chave: string; itens: Conjuracao[] } | null>(null);
  const chave = `${mesaId}:${cid}:${uid}:${comoMestre}`;
  useEffect(() => {
    if (!cid || !mesaId || !uid) return;
    const q = comoMestre ? query(colConjuracoes(mesaId, cid), orderBy("em", "desc"), limit(40)) : query(colConjuracoes(mesaId, cid), where("deUid", "==", uid));
    return onSnapshot(q, (s) => setEstado({ chave, itens: s.docs.map((d) => d.data() as Conjuracao) }), (e) => { console.error("conjuracoes:", e); setEstado({ chave, itens: [] }); });
  }, [mesaId, cid, uid, comoMestre, chave]);
  const itens = estado?.chave === chave ? estado.itens : [];
  return [...itens].sort((a, b) => b.em - a.em);
}

export const criarConjuracao = (mesaId: string, cid: string, c: Omit<Conjuracao, "id" | "em" | "status">) => {
  const id = crypto.randomUUID();
  return setDoc(doc(colConjuracoes(mesaId, cid), id), limpo({ ...c, id, status: "pendente" as const, em: Date.now() })).then(() => id);
};
export const atualizarConjuracao = (mesaId: string, cid: string, id: string, patch: Partial<Omit<Conjuracao, "id">>) => updateDoc(doc(colConjuracoes(mesaId, cid), id), limpo(patch));

// ---------- janela de reação ----------
const colReacoes = (mesaId: string, cid: string) => collection(db, "mesas", mesaId, "combates", cid, "reacoes");

/** Janelas de reação do combate (as abertas primeiro). Todos os membros leem. */
export function useReacoes(mesaId: string, cid: string | undefined, habilitado: boolean) {
  const [estado, setEstado] = useState<{ chave: string; itens: Reacao[] } | null>(null);
  const chave = `${mesaId}:${cid}:${habilitado}`;
  useEffect(() => {
    if (!cid || !habilitado) return;
    return onSnapshot(query(colReacoes(mesaId, cid)), (s) => setEstado({ chave, itens: s.docs.map((d) => d.data() as Reacao) }), () => setEstado({ chave, itens: [] }));
  }, [mesaId, cid, habilitado, chave]);
  const itens = estado?.chave === chave ? estado.itens : [];
  return useMemo(() => [...itens].sort((a, b) => (a.status === b.status ? b.criadaEm - a.criadaEm : a.status === "aberta" ? -1 : 1)), [itens]);
}
export const abrirReacao = (mesaId: string, cid: string, texto: string, uids: string[]) => {
  const id = crypto.randomUUID();
  return setDoc(doc(colReacoes(mesaId, cid), id), { id, texto: texto.trim().slice(0, 200), uids, status: "aberta", respostas: {}, criadaEm: Date.now() }).then(() => id);
};
export const fecharReacao = (mesaId: string, cid: string, id: string) => updateDoc(doc(colReacoes(mesaId, cid), id), { status: "fechada" });
export const removerReacao = (mesaId: string, cid: string, id: string) => deleteDoc(doc(colReacoes(mesaId, cid), id));
/** O jogador responde só por si (a regra do Firestore confere): grava `respostas.{uid}`. */
export const responderReacao = (mesaId: string, cid: string, id: string, uid: string, resposta: "usou" | "nao") => updateDoc(doc(colReacoes(mesaId, cid), id), { [`respostas.${uid}`]: resposta });

// ---------- zonas persistentes e efeitos visuais ----------
const colZonas = (mesaId: string, cid: string) => collection(db, "mesas", mesaId, "combates", cid, "zonas");
const colEfeitos = (mesaId: string, cid: string) => collection(db, "mesas", mesaId, "combates", cid, "efeitos");

/** Zonas ativas do combate (todos os membros leem). */
export function useZonas(mesaId: string, cid: string | undefined, habilitado: boolean) {
  const [estado, setEstado] = useState<{ chave: string; itens: Zona[] } | null>(null);
  const chave = `${mesaId}:${cid}:${habilitado}`;
  useEffect(() => {
    if (!cid || !habilitado) return;
    return onSnapshot(query(colZonas(mesaId, cid)), (s) => setEstado({ chave, itens: s.docs.map((d) => d.data() as Zona) }), (e) => { console.error("zonas:", e); setEstado({ chave, itens: [] }); });
  }, [mesaId, cid, habilitado, chave]);
  return estado?.chave === chave ? estado.itens : [];
}
export const criarZona = (mesaId: string, cid: string, z: Omit<Zona, "id" | "criadaEm">) => {
  const id = crypto.randomUUID();
  return setDoc(doc(colZonas(mesaId, cid), id), limpo({ ...z, id, criadaEm: Date.now() })).then(() => id);
};
export const atualizarZona = (mesaId: string, cid: string, id: string, patch: Partial<Omit<Zona, "id">>) => updateDoc(doc(colZonas(mesaId, cid), id), limpo(patch));
export const removerZona = (mesaId: string, cid: string, id: string) => deleteDoc(doc(colZonas(mesaId, cid), id));

/** Dispara um efeito para todos (só o mestre grava). Falhar não atrapalha a jogada. */
export function emitirEfeito(mesaId: string, cid: string, e: Omit<Efeito, "id" | "em">) {
  const id = crypto.randomUUID();
  return setDoc(doc(colEfeitos(mesaId, cid), id), limpo({ ...e, id, em: Date.now() })).catch(() => {});
}

/** Combates já encerrados (os mais recentes primeiro), para consulta em leitura. */
export function useCombatesEncerrados(mesaId: string, habilitado: boolean) {
  const [estado, setEstado] = useState<{ chave: string; itens: Combate[] } | null>(null);
  const chave = `${mesaId}:${habilitado}`;
  useEffect(() => {
    if (!habilitado || !mesaId) return;
    return onSnapshot(query(colCombates(mesaId), where("status", "==", "encerrado")), (s) => setEstado({ chave, itens: s.docs.map((d) => d.data() as Combate) }), () => setEstado({ chave, itens: [] }));
  }, [mesaId, habilitado, chave]);
  return [...(estado?.chave === chave ? estado.itens : [])].sort((a, b) => b.criadoEm - a.criadoEm).slice(0, 10);
}
