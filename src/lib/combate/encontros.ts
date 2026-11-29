"use client";

import { collection, deleteDoc, doc, onSnapshot, query, setDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { db } from "../firebase";
import type { Posicao, TipoCombatente } from "./tipos";
import { MAX_PAREDES, type Paredes } from "./paredes";

// Encontros e batalhas planejadas: mesas/{mesaId}/encontros/{id}. Só o mestre lê e grava (regras do Firestore, com a extensão ligada).
export type ItemEncontro = { monstroId: string; qtd: number };

/** Linha de inimigo/NPC do preparo: do bestiário (`monstroId`) ou avulsa. `chave` é estável e identifica as posições do plano. */
export type EntradaPlano = { chave: string; nome: string; tipo: TipoCombatente; qtd: number; pv: string; ca: string; bonus: string; monstroId?: string };

/**
 * Plano de batalha: o que o mestre deixa pronto para depois (mapa, calibração da grade, quem entra, onde começa cada um e o terreno).
 * As posições usam "j:{uid}" (jogador) e "e:{chave}:{n}" (n-ésima criatura da linha `chave`).
 */
export type PlanoBatalha = {
  mapaId?: string;
  colunas?: number;
  desloc?: { x: number; y: number };
  entradas: EntradaPlano[];
  posicoes: Record<string, Posicao>;
  terreno: string[];
  /** Paredes e portas nas arestas da grade (ver `paredes.ts`). */
  paredes?: Paredes;
  /** Névoa de guerra ao iniciar o combate (ausente em planos antigos = ligada). */
  nevoa?: boolean;
  /** uids de jogadores que ficam de fora. */
  fora: string[];
  pvModo: "media" | "rolagem";
};

export type Encontro = { id: string; nome: string; itens: ItemEncontro[]; notas: string; criadoEm: number; plano?: PlanoBatalha };

export const MAX_ENCONTROS = 100;
const MAX_ENTRADAS = 60;
const MAX_POSICOES = 120;
const MAX_TERRENO = 1500;
const col = (mesaId: string) => collection(db, "mesas", mesaId, "encontros");

export function useEncontros(mesaId: string, habilitado: boolean) {
  const [estado, setEstado] = useState<{ chave: string; itens: Encontro[] } | null>(null);
  const chave = `${mesaId}:${habilitado}`;
  useEffect(() => {
    if (!habilitado || !mesaId) return;
    return onSnapshot(query(col(mesaId)), (s) => setEstado({ chave, itens: s.docs.map((d) => d.data() as Encontro) }), () => setEstado({ chave, itens: [] }));
  }, [mesaId, habilitado, chave]);
  const itens = estado?.chave === chave ? estado.itens : [];
  return { encontros: [...itens].sort((a, b) => b.criadoEm - a.criadoEm), carregado: !habilitado || estado?.chave === chave };
}

const int = (n: unknown) => Math.trunc(Number(n)) || 0;

/** Limita e limpa o plano (nada de `undefined`, que o Firestore recusa). */
export function sanitizarPlano(p: PlanoBatalha): PlanoBatalha {
  const entradas = p.entradas.slice(0, MAX_ENTRADAS).map((e) => ({
    chave: String(e.chave).slice(0, 64), nome: String(e.nome).slice(0, 80), tipo: e.tipo, qtd: Math.min(20, Math.max(1, int(e.qtd))),
    pv: String(e.pv).slice(0, 6), ca: String(e.ca).slice(0, 4), bonus: String(e.bonus).slice(0, 4),
    ...(e.monstroId ? { monstroId: String(e.monstroId).slice(0, 80) } : {}),
  }));
  const posicoes = Object.fromEntries(Object.entries(p.posicoes).slice(0, MAX_POSICOES).map(([k, v]) => [k.slice(0, 120), { col: Math.max(0, int(v.col)), row: Math.max(0, int(v.row)) }]));
  return {
    ...(p.mapaId ? { mapaId: p.mapaId.slice(0, 80) } : {}),
    ...(p.colunas ? { colunas: int(p.colunas) } : {}),
    ...(p.desloc && (p.desloc.x || p.desloc.y) ? { desloc: { x: Number(p.desloc.x) || 0, y: Number(p.desloc.y) || 0 } } : {}),
    entradas, posicoes,
    terreno: p.terreno.slice(0, MAX_TERRENO).map((t) => String(t).slice(0, 12)),
    ...(p.paredes && Object.keys(p.paredes).length ? { paredes: Object.fromEntries(Object.entries(p.paredes).filter(([k, v]) => /^[hv]:\d{1,3},\d{1,3}$/.test(k) && ["parede", "porta", "aberta"].includes(v)).slice(0, MAX_PAREDES)) } : {}),
    ...(p.nevoa === false ? { nevoa: false } : {}),
    fora: p.fora.slice(0, 40).map((u) => String(u).slice(0, 128)),
    pvModo: p.pvModo === "rolagem" ? "rolagem" : "media",
  };
}

export async function salvarEncontro(mesaId: string, e: Omit<Encontro, "id" | "criadoEm"> & { id?: string }) {
  const id = e.id ?? crypto.randomUUID();
  const itens = e.itens.filter((i) => i.qtd > 0).slice(0, 60);
  await setDoc(doc(col(mesaId), id), { id, nome: e.nome.trim().slice(0, 80) || "Encontro sem nome", itens, notas: e.notas.slice(0, 2000), criadoEm: Date.now(), ...(e.plano ? { plano: sanitizarPlano(e.plano) } : {}) });
  return id;
}

export const excluirEncontro = (mesaId: string, id: string) => deleteDoc(doc(col(mesaId), id));
