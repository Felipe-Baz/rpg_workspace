"use client";

import { criarAgenteDeCombate } from "@/lib/combate/agir";
import { alvosDoPasso, resolverTexto, type Macro } from "@/lib/combate/automacao";
import { registrarEvento } from "@/lib/combate/combates";
import type { Combate, Combatente } from "@/lib/combate/tipos";
import { rolar } from "@/lib/dados";
import type { Mesa } from "@/lib/mesas";
import { danoPorSalvaguarda } from "@/lib/regras/dnd5e/magiaCombate";
import type { Aplicador } from "./useAplicador";

export type ContextoMacro = {
  mesa: Mesa;
  combate: Combate;
  combatentes: readonly Combatente[];
  aplicador: Aplicador;
  /** Token selecionado: alvo de "o token selecionado" e origem das zonas. */
  selecionadoId: string | null;
};

const num = (s: string) => Number(s.replace(",", "."));

/**
 * Executa uma macro do mestre no combate atual: cada passo age sobre os alvos que escolheu (rolando o dado uma vez por passo,
 * com salvaguarda por alvo quando há), aplicando dano e cura com as defesas, condições, zonas e mensagens. Devolve as linhas do
 * que aconteceu (também vão para o registro). Falha com mensagem clara se faltar algo (ex.: selecionar um token).
 */
export async function rodarMacro(macro: Macro, valores: Record<string, string>, ctx: ContextoMacro): Promise<string[]> {
  const origem = `Macro: ${macro.nome}`;
  const agente = criarAgenteDeCombate({ mesa: ctx.mesa, extId: `macro:${macro.id}`, extTitulo: origem });
  const linhas: string[] = [];
  const sel = ctx.combatentes.find((c) => c.id === ctx.selecionadoId);

  for (const p of macro.passos) {
    if (p.tipo === "mensagem") {
      const texto = resolverTexto(p.texto, valores);
      await agente({ tipo: "mensagem", texto });
      linhas.push(texto);
      continue;
    }
    if (p.tipo === "zona") {
      if (!sel?.pos) throw new Error("Selecione um token no mapa: a zona nasce nele.");
      await agente({ tipo: "zona", nome: resolverTexto(p.nome, valores), forma: p.forma, metros: p.metros, col: sel.pos.col, row: sel.pos.row, ...(p.rodadas ? { rodadas: p.rodadas } : {}), ...(p.terrenoDificil ? { terrenoDificil: true } : {}) });
      linhas.push(`Zona ${p.nome} criada.`);
      continue;
    }
    const alvos = alvosDoPasso(p.alvo, ctx.combatentes, ctx.selecionadoId);
    if (!alvos.length) { linhas.push(`(${p.tipo}: sem alvos)`); continue; }
    const expr = p.tipo === "dano" || p.tipo === "cura" ? resolverTexto(p.dado, valores).trim() : "";
    // número sem dado (macro gravada) vale como está; senão o site rola
    const total = p.tipo === "dano" || p.tipo === "cura" ? (/^\d+$/.test(expr) ? Number(expr) : rolar(expr)?.total) : undefined;
    if ((p.tipo === "dano" || p.tipo === "cura") && total === undefined) throw new Error(`Dado inválido no passo: ${expr}`);
    for (const alvo of alvos) {
      let sucesso = false;
      let cab = alvo.nome;
      if ((p.tipo === "dano" || p.tipo === "condicao") && p.salvaguarda) {
        const cd = num(resolverTexto(p.salvaguarda.cd, valores));
        if (!Number.isFinite(cd)) throw new Error(`CD inválida: ${p.salvaguarda.cd}`);
        const r = ctx.aplicador.salvaguarda(alvo, p.salvaguarda.atributo, cd);
        sucesso = r.sucesso;
        cab = `${r.texto} contra CD ${cd}: ${sucesso ? "passou" : "falhou"}`;
      }
      if (p.tipo === "dano") {
        const v = p.salvaguarda ? danoPorSalvaguarda(total!, sucesso, p.salvaguarda.aoSucesso) : total!;
        linhas.push(`${cab}${v > 0 ? ` — ${await ctx.aplicador.aplicarDano(alvo, { valor: v, tipo: p.tipoDano || undefined, origem })}` : ""}`);
      } else if (p.tipo === "cura") {
        linhas.push(`${alvo.nome}: ${await ctx.aplicador.aplicarCura(alvo, { valor: total!, origem })}`);
      } else if (!(p.salvaguarda && sucesso)) {
        await agente({ tipo: "condicao", combatente: alvo.id, condicao: p.condicao, ligar: p.ligar });
        linhas.push(`${cab}${p.salvaguarda ? " — " : ""}${p.ligar ? "ganhou" : "perdeu"} ${p.condicao}`);
      } else linhas.push(cab);
    }
  }
  await registrarEvento(ctx.mesa.id, ctx.combate.id, { rodada: ctx.combate.rodada, tipo: "info", texto: `${origem}: ${linhas.join(" | ")}` });
  return linhas;
}
