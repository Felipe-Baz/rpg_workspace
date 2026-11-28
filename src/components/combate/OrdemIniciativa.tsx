"use client";

import { Skull } from "lucide-react";
import type { Combatente, SegredoCombatente } from "@/lib/combate/tipos";
import { ROTULO_FAIXA } from "@/lib/regras/dnd5e/turno";
import { imagemDoToken } from "@/lib/combate/tokensMonstros";
import { Cartao } from "./LayoutCombate";

/** Miniatura do token (imagem ou iniciais) ao lado do nome. */
function Avatar({ c }: { c: Combatente }) {
  const src = imagemDoToken(c);
  return (
    <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-card-2 text-[10px] font-bold ${c.derrotado ? "grayscale" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : c.nome.trim().slice(0, 2).toUpperCase()}
    </span>
  );
}

/** Ordem de iniciativa. O jogador vê só a faixa de saúde; o mestre (com `segredos`) vê os PV exatos. */
export default function OrdemIniciativa({ ordem, turnoId, rodada, selecionadoId, meuUid, segredos, aoSelecionar }: {
  ordem: Combatente[];
  turnoId: string | null;
  rodada: number;
  selecionadoId: string | null;
  meuUid?: string;
  segredos?: Record<string, SegredoCombatente>;
  aoSelecionar: (id: string) => void;
}) {
  return (
    <Cartao titulo={rodada > 0 ? `Ordem · rodada ${rodada}` : "Ordem de iniciativa"}>
      {ordem.length === 0 ? <p className="text-sm text-muted">Ninguém no combate ainda.</p> : (
        <ol className="space-y-1.5">
          {ordem.map((c) => {
            const s = segredos?.[c.id];
            return (
              <li key={c.id}>
                <button
                  onClick={() => aoSelecionar(c.id)}
                  aria-current={c.id === turnoId ? "step" : undefined}
                  className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm ${c.id === turnoId ? "border-gold bg-gold/10" : c.id === selecionadoId ? "border-accent" : "border-border"} ${c.derrotado ? "opacity-50" : ""}`}
                >
                  <span className="w-7 shrink-0 text-center font-display text-base text-gold">{c.iniciativa ?? "–"}</span>
                  <Avatar c={c} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c.nome}{meuUid && c.uid === meuUid ? " (você)" : ""}{!c.visivel && " · oculto"}</span>
                    <span className="block truncate text-xs text-muted">
                      {c.derrotado ? <span className="inline-flex items-center gap-1"><Skull size={11} /> Derrotado</span> : s && s.pvMax > 0 ? `${s.pvAtual}/${s.pvMax} PV` : ROTULO_FAIXA[c.faixa]}
                      {c.surpreso && " · surpreso"}{c.condicoes.length > 0 && ` · ${c.condicoes.length} condição(ões)`}
                    </span>
                  </span>
                  {c.id === turnoId && <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-gold">Vez</span>}
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </Cartao>
  );
}
