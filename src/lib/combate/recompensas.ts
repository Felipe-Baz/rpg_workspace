"use client";

import { doc, getDoc, onSnapshot, runTransaction, updateDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { db } from "../firebase";
import { normalizar, pesoTotal, type Item } from "../dnd5e";
import { capacidadeDeCarga } from "../regras/dnd5e/equipamento";
import { podeSubirDeNivel } from "../regras/dnd5e/progressao";
import { moedasVazias, somarMoedas, type Moedas } from "../regras/dnd5e/recompensas";

// Entrega de XP, moedas e itens (só o mestre grava) e o baú do grupo: mesas/{id}/bau/grupo.

export type ResultadoEntrega = { nome: string; xpNovo: number; subiuDeNivel: boolean; peso: number; capacidade: number; excedeuCarga: boolean };

/** Junta itens iguais já guardados (mesmo item do catálogo, não equipado) em vez de duplicar a linha. */
function juntar(atuais: Item[], novos: Item[]): Item[] {
  const out = [...atuais];
  for (const n of novos) {
    const i = n.catalogoId ? out.findIndex((x) => x.catalogoId === n.catalogoId && !x.equipado && x.nome === n.nome) : -1;
    if (i >= 0) out[i] = { ...out[i], quantidade: out[i].quantidade + n.quantidade };
    else out.push(n);
  }
  return out;
}

/**
 * Entrega XP, moedas e itens à ficha de um jogador (lê a ficha atual e grava só `xp`, `moedas` e `itens`). Avisa se o XP
 * já dá direito a um nível acima e se o peso passou da capacidade de carga.
 */
export async function entregarAoPersonagem(mesaId: string, uid: string, o: { xp?: number; moedas?: Partial<Moedas>; itens?: Item[] }): Promise<ResultadoEntrega> {
  const ref = doc(db, "mesas", mesaId, "personagens", uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("ficha não encontrada");
  const f = normalizar(snap.data());
  const xpNovo = f.xp + Math.max(0, Math.trunc(o.xp ?? 0));
  const itens = o.itens?.length ? juntar(f.itens, o.itens) : f.itens;
  const patch: Record<string, unknown> = {};
  if (o.xp) patch.xp = xpNovo;
  if (o.moedas) patch.moedas = somarMoedas({ ...moedasVazias(), ...f.moedas }, o.moedas);
  if (o.itens?.length) patch.itens = JSON.parse(JSON.stringify(itens));
  if (Object.keys(patch).length) await updateDoc(ref, patch);
  const peso = pesoTotal(itens);
  const capacidade = capacidadeDeCarga(f.atributos.for);
  return { nome: f.nome, xpNovo, subiuDeNivel: podeSubirDeNivel(xpNovo, f.nivel), peso, capacidade, excedeuCarga: peso > capacidade };
}

// ---------- baú do grupo ----------
export type Bau = { moedas: Moedas; itens: Item[] };
const refBau = (mesaId: string) => doc(db, "mesas", mesaId, "bau", "grupo");

export function useBau(mesaId: string, habilitado: boolean): Bau {
  const [estado, setEstado] = useState<{ chave: string; bau: Bau } | null>(null);
  const chave = `${mesaId}:${habilitado}`;
  useEffect(() => {
    if (!habilitado || !mesaId) return;
    return onSnapshot(refBau(mesaId), (s) => {
      const d = s.data() as Partial<Bau> | undefined;
      setEstado({ chave, bau: { moedas: { ...moedasVazias(), ...d?.moedas }, itens: d?.itens ?? [] } });
    }, () => setEstado({ chave, bau: { moedas: moedasVazias(), itens: [] } }));
  }, [mesaId, habilitado, chave]);
  return estado?.chave === chave ? estado.bau : { moedas: moedasVazias(), itens: [] };
}

/** Acrescenta ao baú (moedas somam, itens iguais empilham). Transação: duas entregas seguidas não se perdem. */
export async function guardarNoBau(mesaId: string, o: { moedas?: Partial<Moedas>; itens?: Item[] }) {
  await runTransaction(db, async (tx) => {
    const s = await tx.get(refBau(mesaId));
    const d = s.data() as Partial<Bau> | undefined;
    const moedas = somarMoedas({ ...moedasVazias(), ...d?.moedas }, o.moedas ?? {});
    const itens = juntar(d?.itens ?? [], o.itens ?? []);
    tx.set(refBau(mesaId), JSON.parse(JSON.stringify({ moedas, itens })));
  });
}

/** Tira um item do baú (para entregá-lo a um personagem). */
export async function tirarItemDoBau(mesaId: string, itemId: string): Promise<Item | null> {
  return runTransaction(db, async (tx) => {
    const s = await tx.get(refBau(mesaId));
    const d = s.data() as Partial<Bau> | undefined;
    const item = d?.itens?.find((i) => i.id === itemId) ?? null;
    if (!item) return null;
    tx.set(refBau(mesaId), JSON.parse(JSON.stringify({ moedas: { ...moedasVazias(), ...d?.moedas }, itens: (d?.itens ?? []).filter((i) => i.id !== itemId) })));
    return item;
  });
}

/** Tira todas as moedas do baú (devolve o que havia) para dividir entre os personagens. */
export async function tirarMoedasDoBau(mesaId: string): Promise<Moedas> {
  return runTransaction(db, async (tx) => {
    const s = await tx.get(refBau(mesaId));
    const d = s.data() as Partial<Bau> | undefined;
    const moedas = { ...moedasVazias(), ...d?.moedas };
    tx.set(refBau(mesaId), JSON.parse(JSON.stringify({ moedas: moedasVazias(), itens: d?.itens ?? [] })));
    return moedas;
  });
}
