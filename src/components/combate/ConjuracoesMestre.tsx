"use client";

import { useEffect, useRef } from "react";
import { Check, X } from "lucide-react";
import { atualizarConjuracao, criarZona, emitirEfeito, registrarEvento, useConjuracoes } from "@/lib/combate/combates";
import { celulasDaArea } from "@/lib/regras/dnd5e/area";
import { zonaDaMagia } from "@/lib/combate/zonas";
import type { Combate, Combatente, Conjuracao, SegredoCombatente } from "@/lib/combate/tipos";
import { CONDICAO_POR_MAGIA, danoPorSalvaguarda, partilhar } from "@/lib/regras/dnd5e/magiaCombate";
import { ligarCondicao } from "@/lib/combate/condicoes";
import { condicaoDe } from "@/lib/regras/dnd5e/combate";
import type { Monstro } from "@/lib/regras/dnd5e/monstros";
import { toast } from "../ui/Toasts";
import { Cartao } from "./LayoutCombate";
import type { InfoJogador } from "./SincronizaJogador";
import type { Aplicador } from "./useAplicador";

const botao = "inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:border-accent-hover";
const NOME_ATR: Record<string, string> = { for: "For", des: "Des", con: "Con", int: "Int", sab: "Sab", car: "Car" };

/**
 * Lado do mestre das magias com alvos. A salvaguarda de cada alvo é rolada aqui (monstro: bônus do bestiário; jogador: bônus da
 * ficha dele, com falha automática por condição), o dano vai cheio, pela metade ou some, e a cura é aplicada como o jogador
 * dividiu. Contra monstros e na vez do conjurador é automático; magia que afeta OUTRO jogador espera a aprovação do mestre.
 */
export default function ConjuracoesMestre({ mesaId, combate, combatentes, aplicador }: {
  mesaId: string;
  combate: Combate;
  combatentes: Combatente[];
  aplicador: Aplicador;
  segredos?: Record<string, SegredoCombatente>;
  infos?: Record<string, InfoJogador>;
  porId?: Map<string, Monstro>;
}) {
  const conjuracoes = useConjuracoes(mesaId, combate.id, "mestre", true);
  const emCurso = useRef(new Set<string>());
  const por = (id: string) => combatentes.find((c) => c.id === id);

  /** Por que NÃO é automática (vai para a fila); `null` = pode aplicar sozinha. */
  function motivoManual(p: Conjuracao): string | null {
    if (combate.status !== "ativo") return "o combate não está em andamento";
    if (combate.turnoId !== p.de) return "fora da vez do conjurador";
    const alvos = p.alvos.map((a) => por(a.id)).filter((c): c is Combatente => !!c);
    if (p.alvos.length && !alvos.length) return "todos os alvos foram removidos";
    if (alvos.some((c) => c.uid && c.uid !== p.deUid)) return "afeta outro jogador";
    if (p.tipo === "salvaguarda" && alvos.some((c) => c.uid === p.deUid)) return "o próprio conjurador faz salvaguarda";
    return null;
  }

  /** Magias de efeito claro impõem a condição a quem falhou (tabela `CONDICAO_POR_MAGIA`); o mestre tira à mão quando acabar. */
  async function condicoesDaMagia(p: Conjuracao, alvo: Combatente, origem: string): Promise<string[]> {
    const ids = (p.magiaId && CONDICAO_POR_MAGIA[p.magiaId]) || [];
    const out: string[] = [];
    for (const id of ids) {
      try { if (await ligarCondicao(mesaId, combate, alvo, id, origem)) out.push(`ficou ${condicaoDe(id)?.nome.toLowerCase() ?? id}.`); }
      catch { out.push(`(não consegui aplicar ${id}: aplique à mão).`); }
    }
    return out;
  }

  async function resolver(p: Conjuracao) {
    const conj = por(p.de);
    const alvos = p.alvos.map((a) => ({ a, c: por(a.id) })).filter((x): x is { a: Conjuracao["alvos"][number]; c: Combatente } => !!x.c && !x.c.derrotado);
    const origem = `${conj?.nome ?? "?"} (${p.magia})`;
    const linhas: string[] = [];

    // efeito visual da área para a mesa toda e, se a magia deixa algo no mapa, a zona persistente
    if (p.area) {
      void emitirEfeito(mesaId, combate.id, { tipo: "area", dano: p.danos[0]?.tipo ?? (p.tipo === "cura" ? "cura" : ""), celulas: [...celulasDaArea(p.area, combate.grade)] });
      const z = p.magiaId ? zonaDaMagia(p.magiaId, { origem: p.area.origem, direcao: p.area.direcao, donoId: p.de, cd: p.cd ?? p.salvaguarda?.cd, rodada: combate.rodada, concentracao: p.concentracao }) : null;
      if (z) { await criarZona(mesaId, combate.id, z); linhas.push(`${z.nome} criada no mapa.`); }
    }

    if ((p.tipo === "salvaguarda" || p.tipo === "auto") && p.danos.length) {
      // dardos: cada alvo recebe a parte proporcional ao número de dardos; sem dardos, cada um sofre o total
      const pesos = p.dardos ? alvos.map((x) => x.a.valor ?? 0) : [];
      for (let i = 0; i < alvos.length; i++) {
        const { c } = alvos[i];
        let sucesso = false;
        let cabecalho = c.nome;
        if (p.tipo === "salvaguarda" && p.salvaguarda) {
          const r = aplicador.salvaguarda(c, p.salvaguarda.atributo, p.salvaguarda.cd);
          sucesso = r.sucesso;
          cabecalho = `${r.texto} contra CD ${p.salvaguarda.cd}: ${sucesso ? "passou" : "falhou"}`;
        }
        const partes: string[] = [];
        if (p.tipo === "salvaguarda" && !sucesso) partes.push(...await condicoesDaMagia(p, c, origem));
        for (const d of p.danos) {
          const base = p.dardos ? partilhar(d.total, pesos)[i] : d.total;
          const v = p.tipo === "salvaguarda" && p.salvaguarda ? danoPorSalvaguarda(base, sucesso, p.salvaguarda.aoSucesso) : base;
          if (v > 0) partes.push(await aplicador.aplicarDano(c, { valor: v, tipo: d.tipo, origem }));
        }
        linhas.push(`${cabecalho}${partes.length ? ` — ${partes.join(" ")}` : ""}`);
      }
    } else if (p.tipo === "salvaguarda" && p.salvaguarda) {
      // magia de controle: o site rola as salvaguardas e diz quem falhou; as condições o mestre aplica (botões de condição)
      for (const { c } of alvos) {
        const r = aplicador.salvaguarda(c, p.salvaguarda.atributo, p.salvaguarda.cd);
        const extra = r.sucesso ? [] : await condicoesDaMagia(p, c, origem);
        linhas.push(`${r.texto} contra CD ${p.salvaguarda.cd}: ${r.sucesso ? "passou" : "FALHOU"}${extra.length ? ` — ${extra.join(" ")}` : ""}`);
      }
    } else if (p.tipo === "cura") {
      const padrao = partilhar(p.cura ?? 0, alvos.map(() => 1));
      for (let i = 0; i < alvos.length; i++) linhas.push(await aplicador.aplicarCura(alvos[i].c, { valor: alvos[i].a.valor ?? padrao[i], origem }).then((t) => `${alvos[i].c.nome}: ${t}`));
    } else {
      linhas.push("Efeito sem automação: aplique à mão.");
    }
    const resumo = linhas.join("\n");
    await atualizarConjuracao(mesaId, combate.id, p.id, { status: "aplicada", resultado: resumo });
    await registrarEvento(mesaId, combate.id, { rodada: combate.rodada, tipo: "info", texto: `${origem} no ${p.circulo ? `${p.circulo}º círculo` : "truque"}: ${linhas.join(" | ")}${p.nota ? ` (${p.nota})` : ""}` });
  }

  useEffect(() => {
    for (const p of conjuracoes) {
      if (p.status !== "pendente" || motivoManual(p) !== null) continue;
      const alvos = p.alvos.map((a) => por(a.id)).filter((c): c is Combatente => !!c);
      if (!alvos.every((c) => aplicador.pronto(c))) continue;
      if (emCurso.current.has(p.id)) continue;
      emCurso.current.add(p.id);
      resolver(p).catch(() => { emCurso.current.delete(p.id); toast("Não foi possível resolver uma magia.", "erro"); });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conjuracoes, combatentes, combate.turnoId, combate.status, aplicador]);

  const fila = conjuracoes.filter((p) => p.status === "pendente" && motivoManual(p) !== null);
  if (!fila.length) return null;
  const aprovar = (p: Conjuracao) => { if (emCurso.current.has(p.id)) return; emCurso.current.add(p.id); resolver(p).catch(() => { emCurso.current.delete(p.id); toast("Não foi possível resolver. Confira os alvos.", "erro"); }); };
  const recusar = (p: Conjuracao) => atualizarConjuracao(mesaId, combate.id, p.id, { status: "recusada", resultado: "O mestre recusou." }).catch(() => toast("Falha ao recusar.", "erro"));

  return (
    <Cartao titulo={`Magias à espera (${fila.length})`} acao={fila.length > 1 ? <button className={botao} onClick={() => fila.forEach(aprovar)}><Check size={12} /> Aprovar tudo</button> : undefined}>
      <ul className="space-y-2">
        {fila.map((p) => (
          <li key={p.id} className="rounded-lg border border-warn/50 bg-warn/5 p-2 text-sm">
            <p><strong>{por(p.de)?.nome ?? "?"}</strong> conjurou {p.magia}{p.circulo ? ` (${p.circulo}º)` : ""} em {p.alvos.map((a) => por(a.id)?.nome ?? "?").join(", ") || "ninguém"}</p>
            <p className="text-xs text-muted">{motivoManual(p)}{p.danos.length ? ` · ${p.danos.map((d) => `${d.total} ${d.tipo}`).join(" + ")}` : ""}{p.cura ? ` · cura ${p.cura}` : ""}{p.salvaguarda ? ` · CD ${p.salvaguarda.cd} ${NOME_ATR[p.salvaguarda.atributo]}` : ""}</p>
            <div className="mt-1.5 flex gap-2">
              <button className={botao} onClick={() => aprovar(p)}><Check size={12} /> Resolver</button>
              <button className={botao} onClick={() => void recusar(p)}><X size={12} /> Recusar</button>
            </div>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}
