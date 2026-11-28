"use client";

import { useState } from "react";
import { Zap } from "lucide-react";
import { abrirReacao, atualizarCombatente, fecharReacao, registrarEvento, removerReacao, responderReacao } from "@/lib/combate/combates";
import type { Combate, Combatente, Reacao } from "@/lib/combate/tipos";
import { ECONOMIA_NOVA } from "@/lib/regras/dnd5e/acoes";
import { toast } from "../ui/Toasts";
import { campo } from "../telas/Titulo";

const mini = "rounded-md border border-border px-2 py-1 text-xs hover:border-accent-hover disabled:opacity-40";
const SUGESTOES = ["Escudo Arcano / Escudo?", "Contrafeitiço?", "Parada ou outra reação?", "Alguém quer reagir?"];

/** Convocados: quem foi chamado (ou todos os jogadores do combate, se a lista vier vazia). */
const convocados = (r: Reacao, combatentes: Combatente[]) => combatentes.filter((c) => c.tipo === "jogador" && c.uid && !c.derrotado && (r.uids.length === 0 || r.uids.includes(c.uid)));

/** Mestre: abre a janela de reação ("alguém quer reagir?"), vê as respostas em tempo real e fecha. */
export function JanelaReacaoMestre({ mesaId, combate, combatentes, reacoes }: { mesaId: string; combate: Combate; combatentes: Combatente[]; reacoes: Reacao[] }) {
  const [texto, setTexto] = useState("");
  const jogadores = combatentes.filter((c) => c.tipo === "jogador" && c.uid && !c.derrotado);
  if (combate.status !== "ativo") return null;
  const abertas = reacoes.filter((r) => r.status === "aberta");
  async function abrir() {
    const t = texto.trim() || "Alguém quer reagir?";
    try {
      await abrirReacao(mesaId, combate.id, t, []);
      registrarEvento(mesaId, combate.id, { rodada: combate.rodada, tipo: "info", texto: `Janela de reação aberta: ${t}` }).catch(() => {});
      setTexto("");
    } catch { toast("Não foi possível abrir a janela.", "erro"); }
  }
  return (
    <section className="rounded-xl border border-border bg-card p-3 text-sm" aria-label="Janela de reação">
      <h3 className="mb-2 flex items-center gap-1.5 font-display text-base"><Zap size={14} className="text-gold" /> Janela de reação</h3>
      {abertas.map((r) => {
        const alvos = convocados(r, combatentes);
        return (
          <div key={r.id} className="mb-2 rounded-lg border border-gold/50 p-2">
            <p className="font-medium">{r.texto}</p>
            <ul className="my-1 space-y-0.5 text-xs">
              {alvos.map((c) => {
                const resp = r.respostas[c.uid!];
                return <li key={c.id}>{c.nome}: <span className={resp === "usou" ? "text-ok" : resp ? "text-muted" : "text-warn"}>{resp === "usou" ? "usou a reação" : resp === "nao" ? "não vai reagir" : "aguardando…"}</span></li>;
              })}
            </ul>
            <button type="button" className={mini} onClick={() => fecharReacao(mesaId, combate.id, r.id).catch(() => toast("Falha ao fechar.", "erro"))}>Fechar janela</button>
          </div>
        );
      })}
      {!abertas.length && (
        <>
          <div className="mb-1.5 flex flex-wrap gap-1">{SUGESTOES.map((s) => <button key={s} type="button" className={mini} onClick={() => setTexto(s)}>{s}</button>)}</div>
          <div className="flex gap-2">
            <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="O que está acontecendo?" aria-label="Texto da janela de reação" className={campo} />
            <button type="button" disabled={!jogadores.length} onClick={abrir} className="shrink-0 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white hover:bg-accent-strong disabled:opacity-50">Abrir</button>
          </div>
        </>
      )}
      {reacoes.some((r) => r.status === "fechada") && (
        <details className="mt-2 text-xs text-muted">
          <summary className="cursor-pointer">Janelas anteriores</summary>
          <ul className="mt-1 space-y-0.5">
            {reacoes.filter((r) => r.status === "fechada").slice(0, 8).map((r) => (
              <li key={r.id} className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate">{r.texto} · {Object.values(r.respostas).filter((x) => x === "usou").length} usaram</span><button type="button" className={mini} onClick={() => removerReacao(mesaId, combate.id, r.id).catch(() => {})}>Limpar</button></li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

/** Jogador: pergunta do mestre com "Usar reação" (gasta a reação da economia) ou "Não". */
export function JanelaReacaoJogador({ mesaId, combate, meu, uid, reacoes }: { mesaId: string; combate: Combate; meu: Combatente; uid: string; reacoes: Reacao[] }) {
  const aberta = reacoes.find((r) => r.status === "aberta" && (r.uids.length === 0 || r.uids.includes(uid)) && !r.respostas[uid]);
  const [ocupado, setOcupado] = useState(false);
  if (!aberta || meu.derrotado) return null;
  const economia = meu.economia ?? ECONOMIA_NOVA;
  const semReacao = economia.reacao;
  async function responder(usar: boolean) {
    if (!aberta) return;
    setOcupado(true);
    try {
      // 1º gasta a reação (campo que o jogador pode gravar no próprio token); depois responde ao mestre
      if (usar) await atualizarCombatente(mesaId, combate.id, meu.id, { economia: { ...economia, reacao: true } });
      await responderReacao(mesaId, combate.id, aberta.id, uid, usar ? "usou" : "nao");
    } catch { toast("Não foi possível responder.", "erro"); }
    setOcupado(false);
  }
  return (
    <div role="alertdialog" aria-live="assertive" aria-label="Janela de reação" className="rounded-xl border-2 border-gold bg-card p-3 text-sm shadow-lg">
      <p className="flex items-center gap-1.5 font-display text-base text-gold"><Zap size={14} /> Reação?</p>
      <p className="my-1">{aberta.texto}</p>
      {semReacao && <p className="mb-1 text-xs text-muted">Você já gastou a reação neste turno.</p>}
      <div className="flex gap-2">
        <button type="button" disabled={ocupado || semReacao} onClick={() => responder(true)} className="rounded-lg bg-accent px-3 py-1.5 font-semibold text-white hover:bg-accent-strong disabled:opacity-50">Usar reação</button>
        <button type="button" disabled={ocupado} onClick={() => responder(false)} className="rounded-lg border border-border px-3 py-1.5 hover:border-accent-hover">Não</button>
      </div>
      <p className="mt-1 text-xs text-muted">Diga ao mestre qual reação usa (Escudo Arcano, Contrafeitiço, Parada…); ele resolve o efeito.</p>
    </div>
  );
}
