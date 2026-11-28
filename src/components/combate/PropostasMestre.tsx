"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle, Check, Droplet, HeartPulse, Info, Swords, Undo2, X } from "lucide-react";
import { atualizarProposta, emitirEfeito, registrarEvento, useEventos, usePropostas } from "@/lib/combate/combates";
import type { Combate, Combatente, Evento, Proposta } from "@/lib/combate/tipos";
import { resolverAtaque } from "@/lib/regras/dnd5e/acoes";
import { toast } from "../ui/Toasts";
import type { Aplicador } from "./useAplicador";
import { Cartao } from "./LayoutCombate";

const botao = "inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:border-accent-hover";

/**
 * Lado do mestre dos ataques dos jogadores. O jogador só rola; aqui se compara com a CA (que ele não vê) e se aplica o dano.
 *  - Alvo MONSTRO/NPC: tudo automático, depois de revalidar (combate ativo, vez do atacante, alvo ainda em pé).
 *  - Alvo JOGADOR (ou fora da vez): vai para a fila e só acontece quando o mestre aprova.
 * Tudo vai para o log com o estado anterior, e o mestre desfaz com um clique.
 */
export default function PropostasMestre({ mesaId, combate, combatentes, aplicador }: { mesaId: string; combate: Combate; combatentes: Combatente[]; aplicador: Aplicador }) {
  const propostas = usePropostas(mesaId, combate.id, "mestre", true);
  const eventos = useEventos(mesaId, combate.id, true);
  const emCurso = useRef(new Set<string>());
  // avisa o mestre quando um jogador sai do alcance de um hostil (a primeira leitura só marca o que já existia)
  const vistos = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (vistos.current) for (const e of eventos) if (e.tipo === "oportunidade" && !vistos.current.has(e.id)) toast(e.texto, "info");
    vistos.current = new Set(eventos.map((e) => e.id));
  }, [eventos]);
  const por = (id: string) => combatentes.find((c) => c.id === id);

  /** Motivo pelo qual a proposta NÃO pode ser automática (vai para a fila); `null` = pode. */
  function motivoManual(p: Proposta): string | null {
    const alvo = por(p.alvoId);
    if (!alvo || alvo.derrotado) return "alvo inválido ou já derrotado";
    if (combate.status !== "ativo") return "o combate não está em andamento";
    if (combate.turnoId !== p.de) return "fora da vez do atacante";
    if (alvo.uid) return "alvo é um jogador";
    return null;
  }

  async function resolver(p: Proposta) {
    const alvo = por(p.alvoId);
    const atacante = por(p.de);
    const ca = alvo ? aplicador.caDe(alvo) : undefined;
    if (!alvo || !atacante || ca === undefined) throw new Error("dados do alvo indisponíveis");
    const r = resolverAtaque({ naturais: p.naturais, modo: p.modo, bonus: p.bonus, ca, critAuto: p.critAuto });
    const texto = `${atacante.nome} atacou ${alvo.nome} com ${p.ataque}: d20 ${r.natural}${p.bonus >= 0 ? "+" : "−"}${Math.abs(p.bonus)} = ${r.total} contra CA ${ca}, ${r.critico ? "crítico!" : r.acerto ? "acerto" : "erro"}.`;
    await atualizarProposta(mesaId, combate.id, p.id, { status: r.acerto ? "acertou" : "errou", critico: r.critico, resultado: r.critico ? "Crítico!" : r.acerto ? "Acertou!" : "Errou." });
    await registrarEvento(mesaId, combate.id, { rodada: combate.rodada, tipo: "ataque", texto, alvoId: alvo.id });
    if (atacante.pos && alvo.pos) void emitirEfeito(mesaId, combate.id, { tipo: "projetil", dano: p.danoTipo ?? "", de: atacante.pos, para: alvo.pos });
  }

  async function aplicar(p: Proposta) {
    const alvo = por(p.alvoId);
    const atacante = por(p.de);
    if (!alvo || !atacante || !p.dano) throw new Error("dados indisponíveis");
    const resumo = await aplicador.aplicarDano(alvo, { valor: p.dano.total, tipo: p.dano.tipo, critico: p.critico, origem: `${atacante.nome} (${p.ataque})` });
    await atualizarProposta(mesaId, combate.id, p.id, { status: "aplicada", resultado: `Dano aplicado${alvo.uid ? "" : `: ${p.dano.total}`}.` });
    return resumo;
  }

  // processamento automático (só alvos que não são jogadores e só depois de revalidar)
  useEffect(() => {
    for (const p of propostas) {
      if (p.status !== "ataque" && p.status !== "dano") continue;
      const alvo = por(p.alvoId);
      if (!alvo || motivoManual(p) !== null) continue;
      const k = `${p.id}:${p.status}`;
      if (emCurso.current.has(k) || !aplicador.pronto(alvo)) continue;
      emCurso.current.add(k);
      (p.status === "ataque" ? resolver(p) : aplicar(p))
        .catch(() => { emCurso.current.delete(k); toast("Não foi possível processar um ataque.", "erro"); });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propostas, combatentes, combate.turnoId, combate.status, aplicador]);

  const fila = propostas.filter((p) => (p.status === "ataque" || p.status === "dano") && motivoManual(p) !== null);
  const recusar = (p: Proposta) => atualizarProposta(mesaId, combate.id, p.id, { status: "recusada", resultado: "O mestre recusou." }).catch(() => toast("Falha ao recusar.", "erro"));
  const aprovar = (p: Proposta) => (p.status === "ataque" ? resolver(p) : aplicar(p)).catch(() => toast("Não foi possível aprovar. Confira o alvo.", "erro"));

  return (
    <>
      {fila.length > 0 && (
        <Cartao titulo={`Pedidos dos jogadores (${fila.length})`} acao={fila.length > 1 ? <button className={botao} onClick={() => fila.forEach((p) => void aprovar(p))}><Check size={12} /> Aprovar tudo</button> : undefined}>
          <ul className="space-y-2">
            {fila.map((p) => {
              const atacante = por(p.de);
              const alvo = por(p.alvoId);
              return (
                <li key={p.id} className="rounded-lg border border-warn/50 bg-warn/5 p-2 text-sm">
                  <p><strong>{atacante?.nome ?? "?"}</strong> → {alvo?.nome ?? "alvo removido"}: {p.ataque}{p.status === "dano" && p.dano ? ` — ${p.dano.total} de dano ${p.dano.tipo}` : ` — d20 ${p.naturais.join("/")} ${p.bonus >= 0 ? "+" : "−"}${Math.abs(p.bonus)}`}</p>
                  <p className="text-xs text-muted">{motivoManual(p)}{p.razoes.length ? ` · ${p.modo === "v" ? "vantagem" : p.modo === "d" ? "desvantagem" : "sem modo"}: ${p.razoes.join(", ")}` : ""}</p>
                  <div className="mt-1.5 flex gap-2">
                    <button className={botao} onClick={() => void aprovar(p)}><Check size={12} /> {p.status === "ataque" ? "Resolver" : "Aplicar dano"}</button>
                    <button className={botao} onClick={() => void recusar(p)}><X size={12} /> Recusar</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Cartao>
      )}
    </>
  );
}

const COR_EVENTO: Record<Evento["tipo"], string> = { ataque: "text-foreground", dano: "text-danger", cura: "text-ok", condicao: "text-warn", oportunidade: "text-warn", info: "text-muted" };
const ICONE_EVENTO: Record<Evento["tipo"], typeof Swords> = { ataque: Swords, dano: Droplet, cura: HeartPulse, condicao: AlertTriangle, oportunidade: AlertTriangle, info: Info };

/** Registro do combate como feed compacto de ações (mais recente em cima, com divisória por rodada) e desfazer em dano/cura. */
export function RegistroCombate({ mesaId, combate, aplicador }: { mesaId: string; combate: Combate; aplicador: Aplicador }) {
  const eventos = useEventos(mesaId, combate.id, true);
  return (
    <Cartao titulo="Registro">
      {eventos.length === 0 ? <p className="text-sm text-muted">Nada aconteceu ainda. Ataques, dano, cura e condições aparecem aqui.</p> : (
        <ul aria-live="polite" className="max-h-72 space-y-0.5 overflow-y-auto pr-1">
          {eventos.map((e, i) => {
            const Icone = ICONE_EVENTO[e.tipo];
            return (
              <li key={e.id}>
                {(i === 0 || eventos[i - 1].rodada !== e.rodada) && <p className="mb-0.5 mt-1.5 flex items-center gap-2 text-[10px] uppercase tracking-wider text-muted"><span>Rodada {e.rodada}</span><span className="h-px flex-1 bg-border" /></p>}
                <div className={`flex items-start gap-1.5 rounded px-1 py-0.5 text-xs hover:bg-card-2 ${e.desfeito ? "text-muted line-through" : COR_EVENTO[e.tipo]}`}>
                  <Icone size={12} className="mt-0.5 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1">{e.texto}</span>
                  {e.antes && !e.desfeito && (
                    <button onClick={() => aplicador.desfazer(e).catch(() => toast("Não foi possível desfazer.", "erro"))} aria-label="Desfazer" title="Desfazer" className="shrink-0 text-muted hover:text-foreground"><Undo2 size={13} /></button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Cartao>
  );
}
