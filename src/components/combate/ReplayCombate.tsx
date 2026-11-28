"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { useEventosReplay } from "@/lib/combate/combates";
import { inicioDaRodada, montarReplay, resumoNarrativo, rodadasDoReplay } from "@/lib/combate/replay";
import { Cartao } from "./LayoutCombate";

const botao = "inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:border-accent-hover disabled:opacity-50";

/**
 * Replay de um combate pelo registro do mestre: linha do tempo navegável (anterior, próximo, reproduzir, pular de rodada, arrastar)
 * com os totais até o ponto escolhido, e o resumo narrativo exportável em Markdown. Só o mestre lê o registro.
 */
export default function ReplayCombate({ mesaId, cid, titulo = "Replay do combate" }: { mesaId: string; cid: string; titulo?: string }) {
  const eventos = useEventosReplay(mesaId, cid, true);
  const passos = useMemo(() => montarReplay(eventos), [eventos]);
  const rodadas = useMemo(() => rodadasDoReplay(passos), [passos]);
  const [pos, setPos] = useState<number | null>(null); // null = acompanha o fim
  const [tocando, setTocando] = useState(false);
  const i = pos === null ? passos.length - 1 : Math.min(pos, passos.length - 1);

  useEffect(() => {
    if (!tocando) return;
    const t = setInterval(() => {
      setPos((p) => {
        const atual = p === null ? passos.length - 1 : p;
        if (atual >= passos.length - 1) { setTocando(false); return atual; }
        return atual + 1;
      });
    }, 900);
    return () => clearInterval(t);
  }, [tocando, passos.length]);

  function exportar() {
    const url = URL.createObjectURL(new Blob([resumoNarrativo(passos, titulo)], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url; a.download = "resumo-do-combate.md"; a.click();
    URL.revokeObjectURL(url);
  }

  if (!passos.length) return <Cartao titulo={titulo}><p className="text-sm text-muted">Nada foi registrado neste combate.</p></Cartao>;
  const atual = passos[i];
  const t = atual.acumulado;
  return (
    <Cartao titulo={titulo} acao={<button className={botao} onClick={exportar}><Download size={12} /> Resumo (.md)</button>}>
      <div className="flex flex-wrap items-center gap-2">
        <button className={botao} aria-label="Passo anterior" disabled={i <= 0} onClick={() => { setTocando(false); setPos(Math.max(0, i - 1)); }}><SkipBack size={12} /></button>
        <button className={botao} onClick={() => { if (!tocando && i >= passos.length - 1) setPos(0); setTocando((x) => !x); }} aria-pressed={tocando}>{tocando ? <><Pause size={12} /> Pausar</> : <><Play size={12} /> Reproduzir</>}</button>
        <button className={botao} aria-label="Próximo passo" disabled={i >= passos.length - 1} onClick={() => { setTocando(false); setPos(Math.min(passos.length - 1, i + 1)); }}><SkipForward size={12} /></button>
        <span className="text-xs text-muted" aria-live="polite">Passo {i + 1} de {passos.length} · rodada {atual.rodada}</span>
      </div>
      <input type="range" min={0} max={passos.length - 1} value={i} onChange={(e) => { setTocando(false); setPos(Number(e.target.value)); }} aria-label="Linha do tempo do combate" className="mt-2 w-full" />
      {rodadas.length > 1 && (
        <div className="mt-1 flex flex-wrap gap-1" aria-label="Pular para a rodada">
          {rodadas.map((r) => <button key={r} className={`${botao} ${atual.rodada === r ? "border-accent text-accent-soft" : ""}`} onClick={() => { setTocando(false); setPos(inicioDaRodada(passos, r)); }}>R{r}</button>)}
        </div>
      )}
      <p className="mt-2 text-xs text-muted">Até aqui: {t.danoInimigos} de dano nos inimigos, {t.danoJogadores} nos jogadores, {t.curaJogadores} de cura nos jogadores.</p>
      <ol className="mt-2 max-h-64 space-y-0.5 overflow-auto text-xs" aria-label="Passos do combate">
        {passos.slice(Math.max(0, i - 12), i + 1).map((p) => (
          <li key={p.i} aria-current={p.i === i ? "step" : undefined} className={`rounded px-1.5 py-0.5 ${p.i === i ? "bg-accent/20 text-foreground" : "text-muted"} ${p.desfeito ? "line-through" : ""}`}>
            <span className="text-muted">R{p.rodada}</span> {p.texto}
          </li>
        ))}
      </ol>
    </Cartao>
  );
}
