"use client";

import { useState } from "react";
import { atualizarCombatente, registrarEvento } from "@/lib/combate/combates";
import type { Combate, Combatente } from "@/lib/combate/tipos";
import { expressaoCritica } from "@/lib/combate/automacao";
import { modoDoAtaque, planoAtaquesMultiplos, pontosLendarios, recargaMinima, resolverAtaque, usosPorDia } from "@/lib/regras/dnd5e/acoes";
import { distanciaEntrePegadas } from "@/lib/regras/dnd5e/grade";
import type { AtaqueMonstro, Habilidade } from "@/lib/regras/dnd5e/monstros";
import { useRolagem } from "../dados/RolagemProvider";
import { toast } from "../ui/Toasts";
import { campo } from "../telas/Titulo";
import StatBlock from "./StatBlock";
import { useMonstros } from "./useMonstros";
import type { Aplicador } from "./useAplicador";

const mini = "ml-1 rounded-md border border-border px-1.5 py-0.5 text-[11px] hover:border-accent-hover disabled:opacity-40";
const LADO_JOGADORES = new Set<Combatente["tipo"]>(["jogador", "aliado"]);

/**
 * Ficha do monstro no turno dele: o mestre escolhe o alvo e ataca; o acerto é comparado com a CA do alvo e o dano sai com as
 * defesas dele (ficha do jogador ou bestiário). Recargas, usos por dia e pontos de ação lendária são controlados aqui.
 */
export default function FichaDoMonstroCombate({ mesaId, combate, c, combatentes, aplicador }: { mesaId: string; combate: Combate; c: Combatente; combatentes: Combatente[]; aplicador: Aplicador }) {
  const { lista, carregado } = useMonstros(mesaId);
  const { rolar } = useRolagem();
  const m = lista.find((x) => x.id === c.monstroId);
  const alvos = combatentes.filter((x) => x.id !== c.id && !x.derrotado);
  const padrao = alvos.find((x) => LADO_JOGADORES.has(x.tipo) !== LADO_JOGADORES.has(c.tipo));
  const [alvoId, setAlvoId] = useState("");
  // `acerto` = o último ataque deste monstro acertou (libera o dano); `critico` dobra os dados
  const [ultimo, setUltimo] = useState<{ ataque: string; critico: boolean } | null>(null);
  const [rodando, setRodando] = useState(false);
  if (!carregado) return null;
  if (!m) return <p className="text-sm text-muted">Monstro não encontrado no bestiário.</p>;

  const alvo = alvos.find((x) => x.id === (alvoId || padrao?.id)) ?? null;
  const gastos = c.gastos ?? {};
  const sel = (patch: Partial<Combatente>) => atualizarCombatente(mesaId, combate.id, c.id, patch).catch(() => toast("Falha ao gravar.", "erro"));

  async function atacar(a: AtaqueMonstro): Promise<{ acerto: boolean; critico: boolean } | null> {
    if (!alvo || !c.pos || !alvo.pos) { toast("Escolha um alvo com token no mapa.", "erro"); return null; }
    const ca = aplicador.caDe(alvo);
    if (ca === undefined) { toast("Os dados do alvo ainda não carregaram.", "erro"); return null; }
    const dist = distanciaEntrePegadas(c.pos, c.tam ?? 1, alvo.pos, alvo.tam ?? 1, combate.regra ?? "livro");
    const distancia = /dist[aâ]ncia/i.test(a.alcance);
    const hostilAdj = combatentes.some((x) => x.id !== c.id && !x.derrotado && x.pos && LADO_JOGADORES.has(x.tipo) !== LADO_JOGADORES.has(c.tipo) && distanciaEntrePegadas(c.pos!, c.tam ?? 1, x.pos, x.tam ?? 1, combate.regra ?? "livro") <= 1);
    const mod = modoDoAtaque({ condicoesAtacante: c.condicoes, condicoesAlvo: alvo.condicoes, efeitosAlvo: alvo.efeitos, distancia, adjacente: dist <= 1, hostilAdjacenteAoAtacante: hostilAdj });
    const bonus = a.bonus === 0 ? "" : a.bonus > 0 ? `+${a.bonus}` : `-${Math.abs(a.bonus)}`;
    const r = await rolar(`${mod.modo === "v" ? "2d20kh1" : mod.modo === "d" ? "2d20kl1" : "1d20"}${bonus}`, `${c.nome}: ${a.nome} → ${alvo.nome}`);
    if (!r) return null;
    const res = resolverAtaque({ naturais: r.grupos[0]?.dados ?? [], modo: mod.modo, bonus: a.bonus, ca, critAuto: mod.critAuto });
    const motivo = mod.vantagens.length || mod.desvantagens.length ? ` (${mod.modo === "v" ? "vantagem" : mod.modo === "d" ? "desvantagem" : "se anulam"}: ${[...mod.vantagens, ...mod.desvantagens].join(", ")})` : "";
    const texto = `${c.nome} atacou ${alvo.nome} com ${a.nome}: d20 ${res.natural}${bonus} = ${res.total} contra CA ${ca}, ${res.critico ? "crítico!" : res.acerto ? "acerto" : "erro"}${motivo}.`;
    toast(texto, res.acerto ? "info" : "erro");
    setUltimo(res.acerto ? { ataque: a.nome, critico: res.critico } : null);
    registrarEvento(mesaId, combate.id, { rodada: combate.rodada, tipo: "ataque", texto, alvoId: alvo.id }).catch(() => {});
    return res;
  }

  /** `acertoAgora` vem da sequência de ataques múltiplos (o estado `ultimo` ainda não atualizou). */
  async function dano(a: AtaqueMonstro, acertoAgora?: { critico: boolean }) {
    const ult = acertoAgora ? { ataque: a.nome, critico: acertoAgora.critico } : ultimo;
    if (!alvo || !ult || ult.ataque !== a.nome) return;
    const bonus = a.bonusDano === 0 ? "" : a.bonusDano > 0 ? `+${a.bonusDano}` : `-${Math.abs(a.bonusDano)}`;
    const r = await rolar(expressaoCritica(`${a.dano}${bonus}`, ult.critico, combate.casa), `${c.nome}: ${a.nome} (dano ${a.tipoDano}${ult.critico ? ", crítico" : ""})`);
    if (!r) return;
    try {
      const resumo = await aplicador.aplicarDano(alvo, { valor: r.total, tipo: a.tipoDano, critico: ult.critico, origem: `${c.nome} (${a.nome})` });
      toast(`${alvo.nome}: ${resumo}`);
      setUltimo(null);
    } catch { toast("Não foi possível aplicar o dano.", "erro"); }
  }

  const multiplo = m.acoes.find((h) => /^Ataques? M[uú]ltiplos?/i.test(h.nome));
  const plano = multiplo ? planoAtaquesMultiplos(multiplo.texto, m.ataques) : [];
  /** Ataques Múltiplos: rola cada ataque da sequência sugerida e, se acertou, rola e aplica o dano, um a um. */
  async function sequencia() {
    if (!alvo) return toast("Escolha um alvo com token no mapa.", "erro");
    setRodando(true);
    try {
      for (const a of plano) {
        const res = await atacar(a);
        if (!res) break;
        if (res.acerto) await dano(a, { critico: res.critico });
      }
      setUltimo(null);
    } finally { setRodando(false); }
  }

  const pontos = m.lendarias ? pontosLendarios(m.lendarias.intro) : 0;
  const gastosLend = c.lend ?? 0;

  return (
    <div className="space-y-3">
      <label className="flex flex-wrap items-center gap-2 text-xs text-muted">
        Alvo dos ataques
        <select value={alvo?.id ?? ""} onChange={(e) => { setAlvoId(e.target.value); setUltimo(null); }} aria-label="Alvo dos ataques" className={`${campo} w-auto`}>
          <option value="">Escolha…</option>
          {alvos.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
        </select>
        {ultimo && <span className="text-ok">Acertou {ultimo.ataque}{ultimo.critico ? " (crítico)" : ""}: role o dano.</span>}
      </label>
      {plano.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
          Ataques múltiplos sugeridos: <strong className="text-foreground">{plano.map((a) => a.nome).join(" + ")}</strong>
          <button type="button" className={mini} disabled={!alvo || rodando} onClick={sequencia}>{rodando ? "Atacando…" : "Executar sequência"}</button>
        </p>
      )}
      <StatBlock
        m={m}
        dono={c.nome}
        ataqueAcao={{ aoAtacar: (a) => { void atacar(a); }, aoDano: (a) => { void dano(a); }, desabilitado: !alvo, podeDano: (a) => !!alvo && ultimo?.ataque === a.nome }}
        controles={{
          acao: (h: Habilidade) => {
            const rec = recargaMinima(h.nome);
            const dia = usosPorDia(h.nome);
            if (rec === null && dia === null) return null;
            const usos = gastos[h.nome] ?? 0;
            return rec !== null ? (
              <button className={mini} onClick={() => sel({ gastos: { ...gastos, [h.nome]: usos ? 0 : 1 } })}>{usos ? "Gasta (recarrega no início do turno)" : "Disponível: marcar como usada"}</button>
            ) : (
              <button className={mini} disabled={usos >= dia!} onClick={() => sel({ gastos: { ...gastos, [h.nome]: usos + 1 } })}>{usos}/{dia} usos hoje · usar</button>
            );
          },
          lendaria: (h) => (
            <button className={mini} disabled={gastosLend + h.custo > pontos} onClick={() => { sel({ lend: gastosLend + h.custo }); registrarEvento(mesaId, combate.id, { rodada: combate.rodada, tipo: "info", texto: `${c.nome} usou a ação lendária ${h.nome}.` }).catch(() => {}); }}>Usar ({h.custo})</button>
          ),
        }}
      />
      {m.lendarias && <p className="text-xs text-muted">Pontos de ação lendária: {Math.max(0, pontos - gastosLend)} de {pontos} nesta rodada (voltam no início do turno dele). <button className={mini} onClick={() => sel({ lend: 0 })}>Zerar gastos</button></p>}
    </div>
  );
}
