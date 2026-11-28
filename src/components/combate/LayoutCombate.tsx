"use client";

import { useState } from "react";
import { ListOrdered, Swords, UserRound } from "lucide-react";
import { usePrefsCombate } from "./prefs";

type Aba = "ficha" | "acoes" | "ordem";
const ABAS: { id: Aba; rotulo: string; icone: typeof Swords }[] = [
  { id: "ficha", rotulo: "Ficha", icone: UserRound },
  { id: "acoes", rotulo: "Ações", icone: Swords },
  { id: "ordem", rotulo: "Ordem", icone: ListOrdered },
];

/**
 * Esqueleto da tela de combate, igual para mestre e jogador.
 *  - Telas largas (lg+): faixa de status, o MAPA em cima ocupando a largura, e três colunas embaixo (ficha | ações | ordem).
 *  - Telas pequenas: status, mapa e abas (Ficha / Ações / Ordem) mostrando uma coluna por vez, para não rolar demais.
 */
export default function LayoutCombate({ status, mapa, ficha, acoes, ordem, abaInicial = "acoes" }: {
  status: React.ReactNode;
  mapa: React.ReactNode;
  ficha: React.ReactNode;
  acoes: React.ReactNode;
  ordem: React.ReactNode;
  abaInicial?: Aba;
}) {
  const [aba, setAba] = useState<Aba>(abaInicial);
  const { contraste } = usePrefsCombate();
  const mostra = (a: Aba) => (aba === a ? "block" : "hidden lg:block");
  return (
    <div className={`space-y-3 ${contraste ? "combate-contraste rounded-2xl p-2" : ""}`}>
      <div>{status}</div>
      <div>{mapa}</div>
      <div role="tablist" aria-label="Painéis do combate" className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-card p-1 lg:hidden">
        {ABAS.map((a) => (
          <button key={a.id} role="tab" aria-selected={aba === a.id} onClick={() => setAba(a.id)} className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm ${aba === a.id ? "bg-accent text-white" : "text-muted hover:text-foreground"}`}>
            <a.icone size={15} /> {a.rotulo}
          </button>
        ))}
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,0.9fr)]">
        <section aria-label="Ficha" className={`min-w-0 space-y-3 ${mostra("ficha")}`}>{ficha}</section>
        <section aria-label="Ações" className={`min-w-0 space-y-3 ${mostra("acoes")}`}>{acoes}</section>
        <section aria-label="Ordem de iniciativa" className={`min-w-0 space-y-3 ${mostra("ordem")}`}>{ordem}</section>
      </div>
    </div>
  );
}

/** Cartão que começa fechado (use `abertoInicial` quando há conteúdo): evita ocupar espaço com blocos vazios. */
export function Recolhivel({ titulo, abertoInicial = false, children }: { titulo: string; abertoInicial?: boolean; children: React.ReactNode }) {
  const [aberto, setAberto] = useState(abertoInicial);
  return (
    <details open={aberto} onToggle={(e) => setAberto(e.currentTarget.open)} className="min-w-0 rounded-2xl border border-border bg-card p-3 sm:p-4">
      <summary className="cursor-pointer text-xs font-semibold uppercase tracking-[0.2em] text-gold">{titulo}</summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

export const Cartao =({ titulo, children, acao }: { titulo: string; children: React.ReactNode; acao?: React.ReactNode }) => (
  <div className="min-w-0 rounded-2xl border border-border bg-card p-3 sm:p-4">
    <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
      <h2 className="min-w-0 break-words text-xs font-semibold uppercase tracking-[0.2em] text-gold">{titulo}</h2>
      {acao}
    </div>
    {children}
  </div>
);
