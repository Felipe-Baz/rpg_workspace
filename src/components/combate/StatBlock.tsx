"use client";

import { Dices } from "lucide-react";
import { comSinal, modAtributo, type AtaqueMonstro, type Habilidade, type Monstro } from "@/lib/regras/dnd5e/monstros";
import { useRolagem } from "../dados/RolagemProvider";

const ATR: { id: keyof Monstro["atributos"]; rotulo: string }[] = [
  { id: "for", rotulo: "FOR" }, { id: "des", rotulo: "DES" }, { id: "con", rotulo: "CON" }, { id: "int", rotulo: "INT" }, { id: "sab", rotulo: "SAB" }, { id: "car", rotulo: "CAR" },
];

const Linha = ({ r, v }: { r: string; v?: React.ReactNode }) => (v ? <p><strong className="text-gold">{r}</strong> {v}</p> : null);

const Secao = ({ titulo, itens }: { titulo: string; itens: Habilidade[] }) =>
  itens.length ? (
    <section className="mt-3">
      <h3 className="border-b border-gold/40 pb-0.5 font-display text-base text-gold">{titulo}</h3>
      <div className="mt-1.5 space-y-2">{itens.map((h) => <p key={h.nome}><em className="font-semibold not-italic">{h.nome}.</em> {h.texto}</p>)}</div>
    </section>
  ) : null;

/**
 * Ficha do monstro (stat block do Manual dos Monstros). Os ataques são botões: rolam o ataque e o dano no rolador 3D
 * (a mesa toda vê). `dono` aparece no histórico de dados ("Goblin 2: Cimitarra").
 */
export default function StatBlock({ m, dono, ataqueAcao, controles }: {
  m: Monstro;
  dono?: string;
  /** Substitui os botões de rolagem solta: o mestre ataca um alvo (acerto e dano resolvidos pelo combate). */
  ataqueAcao?: { aoAtacar: (a: AtaqueMonstro) => void; aoDano: (a: AtaqueMonstro) => void; desabilitado?: boolean; podeDano?: (a: AtaqueMonstro) => boolean };
  /** Botões ao lado de ações com recarga ou uso por dia, e das ações lendárias. */
  controles?: { acao?: (h: Habilidade) => React.ReactNode; lendaria?: (h: Habilidade & { custo: number }) => React.ReactNode };
}) {
  const { rolar, rolando } = useRolagem();
  const nome = dono ?? m.nome;
  const bonus = (n: number) => (n === 0 ? "" : n > 0 ? `+${n}` : `-${Math.abs(n)}`);
  return (
    <article className="min-w-0 rounded-xl border border-gold/40 bg-card-2 p-4 text-sm" aria-label={`Ficha: ${m.nome}`}>
      <h2 className="font-display text-xl text-accent-soft">{m.nome}</h2>
      <p className="text-xs italic text-muted">{m.tamanho} {m.tipo}{m.tendencia ? `, ${m.tendencia}` : ""}</p>
      <div className="my-2 h-px bg-gold/40" />
      <div className="space-y-0.5">
        <Linha r="Classe de Armadura" v={m.caTexto} />
        <Linha r="Pontos de Vida" v={m.pvTexto} />
        <Linha r="Deslocamento" v={m.deslocamento} />
      </div>
      <div className="my-2 h-px bg-gold/40" />
      <dl className="grid grid-cols-6 gap-1 text-center">
        {ATR.map((a) => (
          <div key={a.id}><dt className="text-[10px] font-semibold text-gold">{a.rotulo}</dt><dd>{m.atributos[a.id]} <span className="text-muted">({comSinal(modAtributo(m.atributos[a.id]))})</span></dd></div>
        ))}
      </dl>
      <div className="my-2 h-px bg-gold/40" />
      <div className="space-y-0.5">
        <Linha r="Testes de Resistência" v={Object.entries(m.salvaguardas).map(([k, v]) => `${k.charAt(0).toUpperCase()}${k.slice(1)} ${comSinal(v as number)}`).join(", ")} />
        <Linha r="Perícias" v={Object.entries(m.pericias).map(([k, v]) => `${k} ${comSinal(v)}`).join(", ")} />
        <Linha r="Vulnerabilidade a Dano" v={m.vulnerabilidades} />
        <Linha r="Resistência a Dano" v={m.resistencias} />
        <Linha r="Imunidade a Dano" v={m.imunidades} />
        <Linha r="Imunidade a Condição" v={m.imunidadesCondicao} />
        <Linha r="Sentidos" v={m.sentidos} />
        <Linha r="Idiomas" v={m.idiomas} />
        <Linha r="Nível de Desafio" v={`${m.nd} (${m.xp.toLocaleString("pt-BR")} XP)`} />
      </div>
      <Secao titulo="Características" itens={m.tracos} />
      {(m.ataques.length > 0 || m.acoes.length > 0) && (
        <section className="mt-3">
          <h3 className="border-b border-gold/40 pb-0.5 font-display text-base text-gold">Ações</h3>
          <div className="mt-1.5 space-y-2">
            {m.acoes.map((h) => <p key={h.nome}><em className="font-semibold not-italic">{h.nome}.</em> {h.texto} {controles?.acao?.(h)}</p>)}
            {m.ataques.map((a) => (
              <div key={a.nome} className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-2.5 py-1.5">
                <span className="min-w-0 flex-1"><strong>{a.nome}.</strong> {comSinal(a.bonus)} para atingir, {a.alcance}. <span className="text-muted">{a.dano}{bonus(a.bonusDano)} {a.tipoDano}</span></span>
                <button disabled={rolando || ataqueAcao?.desabilitado} onClick={() => (ataqueAcao ? ataqueAcao.aoAtacar(a) : rolar(`1d20${bonus(a.bonus)}`, `${nome}: ${a.nome} (ataque)`))} className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-60"><Dices size={13} /> Atacar</button>
                <button disabled={rolando || (ataqueAcao ? !ataqueAcao.podeDano?.(a) : false)} onClick={() => (ataqueAcao ? ataqueAcao.aoDano(a) : rolar(`${a.dano}${bonus(a.bonusDano)}`, `${nome}: ${a.nome} (dano ${a.tipoDano})`))} className="rounded-md border border-border px-2.5 py-1 text-xs hover:border-accent-hover disabled:opacity-60">Dano</button>
              </div>
            ))}
          </div>
        </section>
      )}
      <Secao titulo="Reações" itens={m.reacoes} />
      {m.lendarias && (
        <section className="mt-3">
          <h3 className="border-b border-gold/40 pb-0.5 font-display text-base text-gold">Ações Lendárias</h3>
          <p className="mt-1.5 text-xs text-muted">{m.lendarias.intro}</p>
          <div className="mt-1.5 space-y-2">{m.lendarias.acoes.map((h) => <p key={h.nome}><em className="font-semibold not-italic">{h.nome}{h.custo > 1 ? ` (custa ${h.custo})` : ""}.</em> {h.texto} {controles?.lendaria?.(h)}</p>)}</div>
        </section>
      )}
    </article>
  );
}
