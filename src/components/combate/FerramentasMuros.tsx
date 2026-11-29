"use client";

import type { TipoParede } from "@/lib/combate/paredes";

export type FerramentaMuro = "parede" | "porta" | "apagar";

const ITENS: { id: FerramentaMuro; rotulo: string; dica: string }[] = [
  { id: "parede", rotulo: "Parede", dica: "Desenha paredes nas bordas das células (toque ou arraste)" },
  { id: "porta", rotulo: "Porta", dica: "Desenha portas (começam fechadas; o mestre abre e fecha no mapa)" },
  { id: "apagar", rotulo: "Apagar", dica: "Apaga paredes e portas" },
];

/** Ferramentas de paredes e portas na barra do mapa: tocar numa ativa a desliga. */
export default function FerramentasMuros({ valor, aoMudar }: { valor: FerramentaMuro | null; aoMudar: (f: FerramentaMuro | null) => void }) {
  return (
    <span role="group" aria-label="Paredes e portas" className="inline-flex items-center gap-1">
      {ITENS.map((i) => (
        <button key={i.id} type="button" title={i.dica} aria-pressed={valor === i.id} onClick={() => aoMudar(valor === i.id ? null : i.id)}
          className={`rounded-md border px-2.5 py-1.5 ${valor === i.id ? "border-accent bg-accent/15 text-accent-soft" : "border-border hover:border-accent-hover"}`}>{i.rotulo}</button>
      ))}
    </span>
  );
}

/** Aplica a ferramenta numa aresta e devolve o novo tipo (null = apagar). */
export const tipoDaFerramenta = (f: FerramentaMuro): TipoParede | null => (f === "apagar" ? null : f);
