"use client";

import { useEffect, useMemo } from "react";
import { testeIniciativa } from "@/lib/dnd5e";
import { deslocamentoEmMetros } from "@/lib/regras/dnd5e/grade";
import { useFichaEfetiva } from "@/lib/fichaPersonagem";
import { atualizarCombatente } from "@/lib/combate/combates";
import type { Combatente } from "@/lib/combate/tipos";
import type { OpcoesMesa } from "@/lib/regras/sistema";
import { faixaDeSaude } from "@/lib/regras/dnd5e/turno";
import { useLinhaFicha, type DadosFicha } from "./PaineisJogador";
import type { LinhaGrupo } from "@/lib/regras/dnd5e/grupo";

export type InfoJogador = { linha: LinhaGrupo; dados: DadosFicha; bonusIniciativa: number };

/**
 * Lado do mestre: lê a ficha do jogador ao vivo (a ficha é a fonte da verdade) e mantém no combatente só o que os outros
 * jogadores podem ver (faixa de saúde, condições) e o desempate. Não desenha nada.
 */
export default function SincronizaJogador({ mesaId, combateId, combatente, nome, opcoes, aoInformar }: {
  mesaId: string;
  combateId: string;
  combatente: Combatente;
  nome: string;
  opcoes?: OpcoesMesa;
  aoInformar: (uid: string, info: InfoJogador) => void;
}) {
  const uid = combatente.uid ?? "";
  const bruto = useFichaEfetiva(mesaId, uid, opcoes, !!uid);
  // `useFichaEfetiva` devolve um objeto novo a cada render; sem isto o aviso ao pai viraria um laço de renderização
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const dados = useMemo(() => bruto, [bruto.ficha, bruto.base, bruto.bruta, bruto.calc, bruto.catalogo, bruto.fera, bruto.carregado]);
  const linha = useLinhaFicha(dados, uid, nome, opcoes);
  const bonus = dados.carregado ? testeIniciativa(dados.ficha).partes.reduce((s, p) => s + p.valor, 0) : 0;

  useEffect(() => { if (linha && uid) aoInformar(uid, { linha, dados, bonusIniciativa: bonus }); }, [linha, uid, dados, bonus, aoInformar]);

  const faixa = linha ? faixaDeSaude(linha.pv, linha.pvMax) : combatente.faixa;
  const conds = linha?.condicoes.join("|") ?? "";
  // token escolhido pelo jogador na ficha: copiado para o combatente, que os outros jogadores leem
  const imagem = dados.carregado ? dados.bruta.tokenImagem ?? "" : undefined;
  useEffect(() => {
    if (imagem === undefined || imagem === (combatente.imagem ?? "")) return;
    atualizarCombatente(mesaId, combateId, combatente.id, { imagem }).catch(() => {});
  }, [mesaId, combateId, combatente.id, combatente.imagem, imagem]);
  const velocidade = linha ? deslocamentoEmMetros(linha.deslocamento) : undefined;
  useEffect(() => {
    if (!linha) return;
    const atuais = combatente.condicoes.join("|");
    if (faixa === combatente.faixa && conds === atuais && bonus === combatente.desempate && velocidade === combatente.velocidade) return;
    atualizarCombatente(mesaId, combateId, combatente.id, { faixa, condicoes: conds ? conds.split("|") : [], desempate: bonus, ...(velocidade !== undefined ? { velocidade } : {}) }).catch(() => {});
  }, [mesaId, combateId, combatente.id, combatente.faixa, combatente.condicoes, combatente.desempate, combatente.velocidade, faixa, conds, bonus, velocidade, linha]);
  return null;
}
