"use client";

import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { normalizar } from "../dnd5e";
import { atualizarEstadoDaFicha, efetivaDe } from "../fichaPersonagem";
import type { Mesa } from "../mesas";
import type { AgenteCombate } from "../extensoes/broker-puro";
import { criarLimitador } from "../extensoes/eventos";
import { celulasDaArea } from "../regras/dnd5e/area";
import { cabeNaGrade, celulasOcupadas, chave, pegada } from "../regras/dnd5e/grade";
import { carregarMonstros } from "../regras/dnd5e/monstros";
import { MAX_ACOES_COMBATE_POR_MINUTO, resumoAcaoCombate, type AcaoCombate } from "./acoesExtensao";
import { atualizarCombatente, criarZona, emitirEfeito, moverToken, registrarEvento } from "./combates";
import { combateEmAndamento, combatentesDoCombate } from "./leitura";
import { criarOperacoes } from "./operacoes";
import type { Combatente } from "./tipos";
import { corDoDano } from "./zonas";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/**
 * Capacidade `usar:combate`: o agente que executa as ações pedidas por UMA extensão (só o mestre a usa, e só com um combate em
 * andamento). Limite de 30 ações por minuto; cada ação entra no registro com a origem (a extensão não recebe de volta o evento
 * que causou) e o dano guarda o estado anterior, então o mestre pode desfazer.
 */
export function criarAgenteDeCombate(o: { mesa: Mesa; extId: string; extTitulo: string }): AgenteCombate {
  const limite = criarLimitador(MAX_ACOES_COMBATE_POR_MINUTO);
  return async (acao: AcaoCombate) => {
    if (!limite(o.extId, Date.now())) throw new Error(`Ações demais por minuto (máximo ${MAX_ACOES_COMBATE_POR_MINUTO}). Espere um pouco.`);
    const combate = await combateEmAndamento(o.mesa.id);
    if (!combate) throw new Error("Não há combate em andamento.");
    const { combatentes, segredos } = await combatentesDoCombate(o.mesa.id, combate.id, true);
    const monstros = await carregarMonstros();
    const porId = new Map(monstros.map((m) => [m.id, m]));
    const ops = criarOperacoes({
      mesaId: o.mesa.id, combate, segredos, porId, origemExtensao: o.extId,
      ficha: async (uid) => {
        const s = await getDoc(doc(db, "mesas", o.mesa.id, "personagens", uid));
        if (!s.exists()) return undefined;
        const bruta = normalizar(s.data());
        const { ficha, calc } = await efetivaDe(bruta, o.mesa.opcoesRegras);
        return { ficha, base: bruta, calc };
      },
    });
    const origem = `${o.extTitulo}`;
    const rodada = combate.rodada;
    const achar = (ref: string): Combatente => {
      const alvo = combatentes.find((c) => c.id === ref) ?? combatentes.find((c) => norm(c.nome) === norm(ref));
      if (!alvo) throw new Error(`Combatente não encontrado: ${ref}. Use o id ou o nome exato de RPG.ler("combate").`);
      return alvo;
    };

    switch (acao.tipo) {
      case "mensagem":
        await registrarEvento(o.mesa.id, combate.id, { rodada, tipo: "info", origem: o.extId, texto: `[${origem}] ${acao.texto}` });
        return { ok: true };
      case "dano": {
        const resumo = await ops.aplicarDano(achar(acao.combatente), { valor: acao.valor, tipo: acao.tipoDano, origem });
        return { ok: true, resumo };
      }
      case "cura": {
        const resumo = await ops.aplicarCura(achar(acao.combatente), { valor: acao.valor, origem });
        return { ok: true, resumo };
      }
      case "mover": {
        const c = achar(acao.combatente);
        const tam = c.tam ?? 1;
        const pos = { col: acao.col, row: acao.row };
        if (!cabeNaGrade(pos, tam, combate.grade)) throw new Error("O token não cabe nessa posição do mapa.");
        const ocupadas = celulasOcupadas(combatentes.filter((x) => x.id !== c.id && !x.derrotado));
        if (pegada(pos, tam).some((x) => ocupadas.has(chave(x)))) throw new Error("Já há alguém nessa célula.");
        await moverToken(o.mesa.id, combate.id, c.id, pos);
        await registrarEvento(o.mesa.id, combate.id, { rodada, tipo: "info", origem: o.extId, texto: `[${origem}] ${resumoAcaoCombate(acao)}` });
        return { ok: true };
      }
      case "condicao": {
        const c = achar(acao.combatente);
        const id = norm(acao.condicao).replace(/\s+/g, "-");
        if (c.uid) {
          const viva = await (async () => { const s = await getDoc(doc(db, "mesas", o.mesa.id, "personagens", c.uid!)); return s.exists() ? normalizar(s.data()) : null; })();
          if (!viva) throw new Error("Ficha do jogador não encontrada.");
          const atuais = viva.condicoes ?? [];
          const novas = acao.ligar ? [...new Set([...atuais, id])] : atuais.filter((x) => x !== id);
          await atualizarEstadoDaFicha(o.mesa.id, c.uid, { condicoes: novas });
        } else {
          const novas = acao.ligar ? [...new Set([...c.condicoes, id])] : c.condicoes.filter((x) => x !== id);
          await atualizarCombatente(o.mesa.id, combate.id, c.id, { condicoes: novas });
        }
        await registrarEvento(o.mesa.id, combate.id, { rodada, tipo: "condicao", origem: o.extId, alvoId: c.id, condicao: id, ligar: acao.ligar, contra: c.tipo === "jogador" || c.tipo === "aliado" ? "jogadores" : "inimigos", texto: `[${origem}] ${resumoAcaoCombate(acao)}` });
        return { ok: true };
      }
      case "zona": {
        const direcao = acao.direcaoCol !== undefined && acao.direcaoRow !== undefined ? { col: acao.direcaoCol, row: acao.direcaoRow } : undefined;
        const origemZona = { col: acao.col, row: acao.row };
        const id = await criarZona(o.mesa.id, combate.id, {
          nome: acao.nome, forma: acao.forma, metros: acao.metros, origem: origemZona, ...(direcao ? { direcao } : {}), cor: acao.cor ?? corDoDano(""), tipo: acao.terrenoDificil ? "terreno" : "outro",
          terrenoDificil: !!acao.terrenoDificil, texto: `Criada por ${origem}.`, criadaRodada: rodada, ...(acao.rodadas ? { expiraRodada: rodada + acao.rodadas } : {}), concentracao: false, auto: false,
        });
        void emitirEfeito(o.mesa.id, combate.id, { tipo: "area", dano: "", celulas: [...celulasDaArea({ forma: acao.forma, metros: acao.metros, origem: origemZona, direcao }, combate.grade)] });
        await registrarEvento(o.mesa.id, combate.id, { rodada, tipo: "info", origem: o.extId, texto: `[${origem}] ${resumoAcaoCombate(acao)}` });
        return { ok: true, zona: id };
      }
    }
  };
}
