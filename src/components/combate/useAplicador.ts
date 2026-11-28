"use client";

import { useMemo } from "react";
import { criarOperacoes } from "@/lib/combate/operacoes";
import type { Combate, Combatente, Evento, SegredoCombatente } from "@/lib/combate/tipos";
import { testeSalvaguarda, type Atributo } from "@/lib/dnd5e";
import { modoDaJogada } from "@/lib/regras/dnd5e/combate";
import { salvaguardaPassou } from "@/lib/combate/automacao";
import { bonusSalvaguardaMonstro } from "@/lib/regras/dnd5e/magiaCombate";
import type { Monstro } from "@/lib/regras/dnd5e/monstros";
import type { InfoJogador } from "./SincronizaJogador";

export type Aplicador = {
  /** CA do alvo (jogador: da ficha; demais: do mestre), ou `undefined` se ainda não carregou. */
  caDe: (alvo: Combatente) => number | undefined;
  /** Aplica dano, registra no log (com o estado anterior) e devolve o que aconteceu, em texto. */
  aplicarDano: (alvo: Combatente, d: { valor: number; tipo?: string; critico?: boolean; origem: string }) => Promise<string>;
  /** Salvaguarda de um alvo contra uma CD: monstro pelo bestiário, jogador pela ficha (falha automática por condição, vantagem e desvantagem). */
  salvaguarda: (alvo: Combatente, atributo: string, cd: number) => { sucesso: boolean; texto: string };
  /** Cura (ficha do jogador ou PV simples do monstro), com registro e desfazer. */
  aplicarCura: (alvo: Combatente, d: { valor: number; origem: string }) => Promise<string>;
  desfazer: (e: Evento) => Promise<void>;
  /** O alvo já está carregado o bastante para ser atingido? */
  pronto: (alvo: Combatente) => boolean;
};

const d20 = () => 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 20);
const NOME_ATR: Record<string, string> = { for: "For", des: "Des", con: "Con", int: "Int", sab: "Sab", car: "Car" };

/**
 * Operações do mestre sobre o dano do combate: lê CA e PV de onde estão (ficha do jogador ao vivo ou segredo do combatente),
 * aplica com as defesas (livro para fichas, bestiário para monstros), grava o evento com o estado anterior e desfaz.
 * A parte de gravação mora em `lib/combate/operacoes.ts` (compartilhada com macros e extensões).
 */
export function useAplicador(mesaId: string, combate: Combate | null, segredos: Record<string, SegredoCombatente>, infos: Record<string, InfoJogador>, porId: Map<string, Monstro>): Aplicador {
  return useMemo<Aplicador>(() => {
    const caDe = (a: Combatente) => (a.uid ? infos[a.uid]?.linha.ca : segredos[a.id]?.ca);
    const pronto = (a: Combatente) => (a.uid ? !!infos[a.uid] : !!segredos[a.id]);
    function salvaguarda(alvo: Combatente, atributo: string, cd: number) {
      if (alvo.uid) {
        const info = infos[alvo.uid];
        if (!info) throw new Error("ficha indisponível");
        const { ficha, calc } = info.dados;
        const bonus = testeSalvaguarda(ficha, atributo as Atributo).partes.reduce((s, x) => s + x.valor, 0);
        const sug = modoDaJogada({ ...ficha, armaduraSemProf: calc?.armaduraSemProf }, { tipo: "salvaguarda", atributo: atributo as Atributo });
        if (sug.falhaAutomatica) return { sucesso: false, texto: `${alvo.nome} falhou (${sug.falhaAutomatica.toLowerCase()})` };
        const a = d20();
        const b = d20();
        const natural = sug.modo === "v" ? Math.max(a, b) : sug.modo === "d" ? Math.min(a, b) : a;
        const total = natural + bonus;
        return { sucesso: salvaguardaPassou(natural, total, cd, combate?.casa), texto: `${alvo.nome} tirou ${total} (${NOME_ATR[atributo] ?? atributo}${sug.modo ? (sug.modo === "v" ? ", vantagem" : ", desvantagem") : ""})` };
      }
      const m = alvo.monstroId ? porId.get(alvo.monstroId) : undefined;
      const natural = d20();
      const total = natural + (m ? bonusSalvaguardaMonstro(m, atributo) : 0);
      return { sucesso: salvaguardaPassou(natural, total, cd, combate?.casa), texto: `${alvo.nome} tirou ${total} (${NOME_ATR[atributo] ?? atributo})` };
    }
    const ops = criarOperacoes({ mesaId, combate, segredos, porId, ficha: async (uid) => infos[uid]?.dados });
    return { caDe, pronto, salvaguarda, ...ops };
  }, [mesaId, combate, segredos, infos, porId]);
}
