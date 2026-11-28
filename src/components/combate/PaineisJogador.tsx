"use client";

import EditorToken from "./EditorToken";
import { useMemo, useState } from "react";
import { Footprints, Heart, Shield, Sparkles } from "lucide-react";
import type { useFichaEfetiva } from "@/lib/fichaPersonagem";
import { ACOES_PADRAO, ROTULO_EFEITO, type AcaoPadrao, type Economia } from "@/lib/regras/dnd5e/acoes";
import { condicaoDe } from "@/lib/regras/dnd5e/combate";
import { linhaDoGrupo } from "@/lib/regras/dnd5e/grupo";
import type { OpcoesMesa } from "@/lib/regras/sistema";
import FichaDnd5e from "../dnd/FichaDnd5e";
import { toast } from "../ui/Toasts";
import { Cartao } from "./LayoutCombate";

export type DadosFicha = ReturnType<typeof useFichaEfetiva>;

/** Resumo da ficha (valores já calculados pelo livro) para o combate: PV, CA, deslocamento, condições. */
export function useLinhaFicha(d: DadosFicha, uid: string, nomePadrao: string, opcoes?: OpcoesMesa) {
  return useMemo(() => (d.carregado ? linhaDoGrupo(uid, nomePadrao, d.bruta, d.ficha, d.calc, d.catalogo, opcoes) : null), [d.carregado, d.bruta, d.ficha, d.calc, d.catalogo, uid, nomePadrao, opcoes]);
}

const Dado = ({ icone: Icone, rotulo, valor }: { icone: typeof Heart; rotulo: string; valor: React.ReactNode }) => (
  <div className="rounded-xl border border-border bg-card-2 px-3 py-2 text-center">
    <p className="flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider text-muted"><Icone size={12} /> {rotulo}</p>
    <p className="font-display text-xl">{valor}</p>
  </div>
);

/** Coluna "Ficha": vitais, condições e a ficha completa (recolhida) para consultar sem sair do combate. */
export function FichaCombate({ mesaId, uid, nome, opcoes, dados }: { mesaId: string; uid: string; nome: string; opcoes?: OpcoesMesa; dados: DadosFicha }) {
  const linha = useLinhaFicha(dados, uid, nome, opcoes);
  const [completa, setCompleta] = useState(false);
  if (!linha) return <Cartao titulo="Seu personagem"><p className="text-sm text-muted">Carregando a ficha…</p></Cartao>;
  const pct = linha.pvMax > 0 ? Math.max(0, Math.min(100, (linha.pv / linha.pvMax) * 100)) : 0;
  return (
    <>
      <Cartao titulo={linha.nome}>
        <p className="mb-3 text-xs text-muted">{linha.classe} {linha.nivel}</p>
        <EditorToken mesaId={mesaId} uid={uid} atual={dados.bruta.tokenImagem} />
        <div className="mb-1 flex items-baseline justify-between text-sm">
          <span className="flex items-center gap-1 text-muted"><Heart size={14} /> Pontos de vida</span>
          <span><strong className="font-display text-xl">{linha.pv}</strong> / {linha.pvMax}{linha.pvTemp > 0 && <span className="ml-1 text-gold">+{linha.pvTemp} temp.</span>}</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-border" role="progressbar" aria-valuemin={0} aria-valuemax={linha.pvMax} aria-valuenow={linha.pv} aria-label="Pontos de vida">
          <div className={`h-full transition-[width] ${pct > 50 ? "bg-ok" : pct > 25 ? "bg-warn" : "bg-danger"}`} style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Dado icone={Shield} rotulo="CA" valor={linha.ca} />
          <Dado icone={Footprints} rotulo="Desl." valor={<span className="text-base">{linha.deslocamento || "–"}</span>} />
          <Dado icone={Sparkles} rotulo="CD magia" valor={linha.cd ?? "–"} />
        </div>
      </Cartao>

      <Cartao titulo="Condições e concentração">
        {linha.condicoes.length === 0 && !linha.concentracao ? <p className="text-sm text-muted">Nenhuma condição.</p> : (
          <div className="flex flex-wrap gap-1.5">
            {linha.condicoes.map((c) => (
              <span key={c} title={condicaoDe(c)?.resumo} className="rounded-full border border-warn/50 bg-warn/10 px-2.5 py-0.5 text-xs text-warn">{condicaoDe(c)?.nome ?? c}</span>
            ))}
            {linha.concentracao && <span className="rounded-full border border-accent/50 bg-accent/10 px-2.5 py-0.5 text-xs text-accent-soft">Concentrando: {linha.concentracao}</span>}
          </div>
        )}
      </Cartao>

      <Cartao titulo="Ficha completa" acao={<button onClick={() => setCompleta(!completa)} aria-expanded={completa} className="text-xs text-muted hover:text-foreground">{completa ? "Recolher" : "Abrir"}</button>}>
        {completa ? <FichaDnd5e mesaId={mesaId} donoUid={uid} nomePadrao={nome} opcoes={opcoes} /> : <p className="text-sm text-muted">Inventário, magias, características e notas, sem sair do mapa.</p>}
      </Cartao>
    </>
  );
}

type Recurso = "acao" | "bonus" | "reacao";
const RECURSOS: { id: Recurso; rotulo: string }[] = [{ id: "acao", rotulo: "Ação" }, { id: "bonus", rotulo: "Ação bônus" }, { id: "reacao", rotulo: "Reação" }];

/**
 * Coluna "Ações": economia do turno (sincronizada com o mestre), ações padrão (Correr, Esquivar…), movimento e espaços de magia.
 * Os ataques ficam em `AtaquesJogador`. `aoMudar` grava no próprio combatente (as regras deixam só estes campos).
 */
export function AcoesCombate({ dados, minhaVez, economia, efeitos, movimento, aoMudar }: {
  dados: DadosFicha;
  minhaVez: boolean;
  economia: Economia;
  efeitos: string[];
  /** metros já andados (com o extra de Correr) e deslocamento total */
  movimento?: { usado: number; total: number };
  aoMudar: (patch: { economia?: Economia; efeitos?: string[]; movExtra?: number }) => void;
}) {
  const { ficha } = dados;
  const espacos = ficha.espacos.map((e, i) => ({ nivel: i + 1, ...e })).filter((e) => e.total > 0);
  const restante = movimento ? Math.max(0, movimento.total - movimento.usado) : 0;

  function usar(a: AcaoPadrao) {
    if (economia[a.custo]) return toast(`Você já usou ${a.custo === "acao" ? "a ação" : "a ação bônus"} neste turno.`, "erro");
    const efeito = a.efeito;
    aoMudar({
      economia: { ...economia, [a.custo]: true },
      ...(efeito ? { efeitos: [...new Set([...efeitos, efeito])] } : {}),
      ...(efeito === "correndo" && movimento ? { movExtra: movimento.total } : {}),
    });
    toast(`${a.nome}: ${a.resumo}`);
  }

  return (
    <>
      <Cartao titulo={minhaVez ? "Seu turno" : "Seus recursos"}>
        {minhaVez && <p className="mb-2 rounded-lg bg-gold/15 px-3 py-2 text-sm font-medium text-gold" role="status">É a sua vez! Mova seu token no mapa e escolha o que fazer.</p>}
        <div className="grid grid-cols-3 gap-2">
          {RECURSOS.map((r) => (
            <button key={r.id} onClick={() => aoMudar({ economia: { ...economia, [r.id]: !economia[r.id] } })} aria-pressed={economia[r.id]} className={`rounded-lg border px-2 py-2 text-sm ${economia[r.id] ? "border-border bg-border/40 text-muted line-through" : "border-ok/50 bg-ok/10 text-ok"}`}>
              {r.rotulo}
            </button>
          ))}
        </div>
        {efeitos.length > 0 && (
          <p className="mt-2 flex flex-wrap gap-1.5 text-xs">{efeitos.map((e) => <span key={e} className="rounded-full border border-accent/50 bg-accent/10 px-2 py-0.5 text-accent-soft">{ROTULO_EFEITO[e] ?? e}</span>)}</p>
        )}
        {movimento && (
          <div className="mt-3">
            <p className="flex justify-between text-xs text-muted"><span className="flex items-center gap-1"><Footprints size={12} /> Movimento</span><span>{String(restante).replace(".", ",")} de {String(movimento.total).replace(".", ",")} m</span></p>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-border" role="progressbar" aria-label="Movimento restante" aria-valuemin={0} aria-valuemax={movimento.total} aria-valuenow={restante}>
              <div className="h-full bg-ok transition-[width]" style={{ width: `${Math.max(0, Math.min(100, (restante / movimento.total) * 100))}%` }} />
            </div>
          </div>
        )}
        <p className="mt-2 text-xs text-muted">Gastar ação, bônus ou reação é uma marcação visível ao mestre; tudo reinicia quando a sua vez volta. O movimento é descontado ao mover o token.</p>
      </Cartao>

      <Cartao titulo="Ações padrão">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {ACOES_PADRAO.map((a) => (
            <button key={a.id} onClick={() => usar(a)} disabled={!minhaVez || economia[a.custo]} title={a.resumo} className="rounded-lg border border-border px-2 py-1.5 text-sm hover:border-accent-hover disabled:opacity-40">{a.nome}</button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Passe o mouse para ver o efeito. Esquivar, Correr e Desengajar também aplicam o efeito do turno.</p>
      </Cartao>

      {espacos.length > 0 && (
        <Cartao titulo="Espaços de magia">
          <div className="flex flex-wrap gap-2">
            {espacos.map((e) => (
              <span key={e.nivel} className="rounded-lg border border-border px-2.5 py-1 text-sm"><span className="text-muted">{e.nivel}º</span> <strong>{e.total - e.usados}</strong>/{e.total}</span>
            ))}
          </div>
        </Cartao>
      )}
    </>
  );
}
