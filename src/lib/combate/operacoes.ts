"use client";

// Dano, cura e desfazer do combate, sem React: usado pela tela do mestre (via `useAplicador`), pelas macros e pela capacidade
// `usar:combate` das extensões. A ficha do jogador vem de um provedor assíncrono (ao vivo na tela; lida do Firestore fora dela).
import { atualizarEstadoDaFicha } from "../fichaPersonagem";
import { testeSalvaguarda, type FichaDnd } from "../dnd5e";
import { cdConcentracao } from "../regras/dnd5e/conjuracao";
import type { FichaCalculada } from "../regras/dnd5e/derivar";
import { curaDoMestre, danoDoMestre } from "../regras/dnd5e/grupo";
import type { Monstro } from "../regras/dnd5e/monstros";
import { curaSimples, faixaDeSaude } from "../regras/dnd5e/turno";
import { atualizarCombatente, atualizarSegredo, emitirEfeito, marcarDesfeito, registrarEvento } from "./combates";
import { planejarDano } from "./dano";
import type { Combate, Combatente, Evento, SegredoCombatente } from "./tipos";

export type FichaViva = { ficha: FichaDnd; base: FichaDnd; calc: FichaCalculada | null };

export type ConfigOperacoes = {
  mesaId: string;
  combate: Combate | null;
  segredos: Record<string, SegredoCombatente>;
  porId: Map<string, Monstro>;
  ficha: (uid: string) => Promise<FichaViva | undefined>;
  /** Id da extensão que está agindo (vai no registro e impede o evento de voltar para ela). */
  origemExtensao?: string;
};

export type Operacoes = {
  aplicarDano: (alvo: Combatente, d: { valor: number; tipo?: string; critico?: boolean; origem: string }) => Promise<string>;
  aplicarCura: (alvo: Combatente, d: { valor: number; origem: string }) => Promise<string>;
  desfazer: (e: Evento) => Promise<void>;
};

const ladoDe = (a: Combatente): "jogadores" | "inimigos" => (a.tipo === "jogador" || a.tipo === "aliado" ? "jogadores" : "inimigos");

export function criarOperacoes(cfg: ConfigOperacoes): Operacoes {
  const { mesaId, segredos, porId } = cfg;
  const cid = cfg.combate?.id ?? "";
  const rodada = cfg.combate?.rodada ?? 0;
  const origem = cfg.origemExtensao ? { origem: cfg.origemExtensao } : {};
  const numero = (alvo: Combatente, dano: string, valor: number) => { if (cid && valor > 0) void emitirEfeito(mesaId, cid, { tipo: "numero", dano, valor, alvoId: alvo.id }); };

  async function aplicarDano(alvo: Combatente, d: { valor: number; tipo?: string; critico?: boolean; origem: string }) {
    if (!cid) throw new Error("Sem combate em andamento.");
    if (alvo.uid) {
      const viva = await cfg.ficha(alvo.uid);
      if (!viva) throw new Error("Ficha do jogador ainda não carregou.");
      const { ficha, base, calc } = viva;
      const r = danoDoMestre(ficha, calc, { valor: d.valor, tipo: d.tipo, critico: d.critico }, base);
      let patch = r.patch;
      const textos = [...r.texto];
      // dano sofrido por quem concentra: teste de Constituição (CD = o maior entre 10 e metade do dano); falhar encerra a magia
      if (ficha.concentracao && !("concentracao" in patch)) {
        const perdido = ficha.pv + ficha.pvTemp - ((patch.pv ?? ficha.pv) + (patch.pvTemp ?? ficha.pvTemp));
        if (perdido > 0) {
          const cd = cdConcentracao(perdido);
          const bonus = testeSalvaguarda(ficha, "con").partes.reduce((s, p) => s + p.valor, 0);
          const natural = 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 20);
          const total = natural + bonus;
          if (total < cd) { patch = { ...patch, concentracao: undefined }; textos.push(`Perdeu a concentração em ${ficha.concentracao.nome} (Con ${total} contra CD ${cd}).`); }
          else textos.push(`Manteve a concentração em ${ficha.concentracao.nome} (Con ${total} contra CD ${cd}).`);
        }
      }
      const fonte = (ficha.forma && base ? base : ficha) as unknown as Record<string, unknown>;
      const antes = Object.fromEntries(Object.keys(patch).map((k) => [k, fonte[k] ?? null])); // `null` apaga o campo ao desfazer
      await atualizarEstadoDaFicha(mesaId, alvo.uid, patch);
      const perdidoPv = Math.max(0, ficha.pv + ficha.pvTemp - ((patch.pv ?? ficha.pv) + (patch.pvTemp ?? ficha.pvTemp)));
      numero(alvo, d.tipo ?? "", perdidoPv);
      await registrarEvento(mesaId, cid, { rodada, tipo: "dano", valor: perdidoPv, contra: ladoDe(alvo), ...(d.tipo ? { tipoDano: d.tipo } : {}), ...origem, texto: `${d.origem} → ${alvo.nome}: ${textos.join(" ")}`, alvoId: alvo.id, antes: JSON.stringify({ k: "ficha", uid: alvo.uid, patch: antes }) });
      return textos.join(" ");
    }
    const seg = segredos[alvo.id];
    if (!seg) throw new Error("Combatente ainda não carregou.");
    const m = alvo.monstroId ? porId.get(alvo.monstroId) : undefined;
    const plano = planejarDano(seg, m, d.valor, d.tipo);
    const antes = { k: "monstro", pvAtual: seg.pvAtual, pvTemp: seg.pvTemp, derrotado: alvo.derrotado, faixa: alvo.faixa };
    await atualizarSegredo(mesaId, cid, alvo.id, plano.novo);
    await atualizarCombatente(mesaId, cid, alvo.id, { faixa: plano.faixa, derrotado: plano.derrotado });
    numero(alvo, d.tipo ?? "", plano.final);
    const resumo = `${plano.final} de dano${d.tipo ? ` (${d.tipo})` : ""}${plano.texto.length ? `. ${plano.texto.join(" ")}` : ""}${plano.derrotado ? ". Derrotado." : ""}`;
    await registrarEvento(mesaId, cid, { rodada, tipo: "dano", valor: plano.final, contra: ladoDe(alvo), ...(d.tipo ? { tipoDano: d.tipo } : {}), ...origem, texto: `${d.origem} → ${alvo.nome}: ${resumo}`, alvoId: alvo.id, antes: JSON.stringify(antes) });
    return resumo;
  }

  async function aplicarCura(alvo: Combatente, d: { valor: number; origem: string }) {
    if (!cid) throw new Error("Sem combate em andamento.");
    if (alvo.uid) {
      const viva = await cfg.ficha(alvo.uid);
      if (!viva) throw new Error("Ficha do jogador ainda não carregou.");
      const { ficha, base } = viva;
      const r = curaDoMestre(ficha, d.valor, base);
      const fonte = (ficha.forma && base ? base : ficha) as unknown as Record<string, unknown>;
      const antes = Object.fromEntries(Object.keys(r.patch).map((k) => [k, fonte[k] ?? null]));
      await atualizarEstadoDaFicha(mesaId, alvo.uid, r.patch);
      const curado = Math.max(0, (r.patch.pv ?? ficha.pv) - ficha.pv);
      numero(alvo, "cura", curado);
      await registrarEvento(mesaId, cid, { rodada, tipo: "cura", valor: curado, contra: ladoDe(alvo), ...origem, texto: `${d.origem} → ${alvo.nome}: ${r.texto.join(" ")}`, alvoId: alvo.id, antes: JSON.stringify({ k: "ficha", uid: alvo.uid, patch: antes }) });
      return r.texto.join(" ");
    }
    const seg = segredos[alvo.id];
    if (!seg) throw new Error("Combatente ainda não carregou.");
    const novo = curaSimples(seg, d.valor);
    const antes = { k: "monstro", pvAtual: seg.pvAtual, pvTemp: seg.pvTemp, derrotado: alvo.derrotado, faixa: alvo.faixa };
    await atualizarSegredo(mesaId, cid, alvo.id, novo);
    await atualizarCombatente(mesaId, cid, alvo.id, { faixa: faixaDeSaude(novo.pvAtual, seg.pvMax), derrotado: seg.pvMax > 0 && novo.pvAtual <= 0 });
    const curado = novo.pvAtual - seg.pvAtual;
    numero(alvo, "cura", curado);
    const resumo = `recebeu ${curado} de cura`;
    await registrarEvento(mesaId, cid, { rodada, tipo: "cura", valor: curado, contra: ladoDe(alvo), ...origem, texto: `${d.origem} → ${alvo.nome}: ${resumo}.`, alvoId: alvo.id, antes: JSON.stringify(antes) });
    return resumo;
  }

  async function desfazer(e: Evento) {
    if (!e.antes || !e.alvoId || e.desfeito || !cid) return;
    const a = JSON.parse(e.antes) as { k: "monstro"; pvAtual: number; pvTemp: number; derrotado: boolean; faixa: Combatente["faixa"] } | { k: "ficha"; uid: string; patch: Record<string, unknown> };
    if (a.k === "monstro") {
      await atualizarSegredo(mesaId, cid, e.alvoId, { pvAtual: a.pvAtual, pvTemp: a.pvTemp });
      await atualizarCombatente(mesaId, cid, e.alvoId, { derrotado: a.derrotado, faixa: a.faixa });
    } else {
      // `null` = o campo não existia: o Firestore recebe a remoção pelo patch sem a chave (a ficha usa o valor padrão)
      const patch = Object.fromEntries(Object.entries(a.patch).filter(([, v]) => v !== null));
      await atualizarEstadoDaFicha(mesaId, a.uid, patch as never);
    }
    await marcarDesfeito(mesaId, cid, e.id);
    await registrarEvento(mesaId, cid, { rodada, tipo: "info", texto: `Desfeito: ${e.texto}` });
  }

  return { aplicarDano, aplicarCura, desfazer };
}
