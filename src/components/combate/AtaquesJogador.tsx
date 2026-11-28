"use client";

import { useMemo, useState } from "react";
import { Crosshair, Dices, Sword } from "lucide-react";
import { expressaoParaRolar, testeAtaque, testeDano, totalFixo, type Atributo } from "@/lib/dnd5e";
import { atualizarProposta, criarProposta } from "@/lib/combate/combates";
import { expressaoCritica } from "@/lib/combate/automacao";
import type { Combate, Combatente, Proposta } from "@/lib/combate/tipos";
import { modoDoAtaque } from "@/lib/regras/dnd5e/acoes";
import { modoDaJogada } from "@/lib/regras/dnd5e/combate";
import { distanciaEntrePegadas, METROS_POR_CELULA } from "@/lib/regras/dnd5e/grade";
import { useRolagem } from "../dados/RolagemProvider";
import { toast } from "../ui/Toasts";
import { Cartao } from "./LayoutCombate";
import type { DadosFicha } from "./PaineisJogador";

const LADO_JOGADORES = new Set<Combatente["tipo"]>(["jogador", "aliado"]);
const ROTULO_MODO = { v: "Vantagem", d: "Desvantagem" } as const;

/**
 * Ataques do jogador: escolhe o alvo no mapa (toque no token), vê a distância e por que há vantagem ou desvantagem, rola no 3D
 * e envia ao mestre, que compara com a CA (o jogador não a vê) e aplica o dano com as defesas do alvo.
 */
export default function AtaquesJogador({ mesaId, combate, meu, combatentes, alvo, dados, uid, minhaVez, ultima, aoGastarAcao }: {
  mesaId: string;
  combate: Combate;
  meu: Combatente;
  combatentes: Combatente[];
  /** Token selecionado no mapa (se não for o próprio). */
  alvo: Combatente | null;
  dados: DadosFicha;
  uid: string;
  minhaVez: boolean;
  /** Último ataque seu (a proposta mais recente). */
  ultima?: Proposta;
  aoGastarAcao: () => void;
}) {
  const { rolar, rolando } = useRolagem();
  const { ficha, calc } = dados;
  const [alcance, setAlcance] = useState<"auto" | "corpo" | "distancia">("auto");
  const [manual, setManual] = useState<"" | "v" | "d">("");

  const alvoValido = !!alvo && alvo.id !== meu.id && !alvo.derrotado && !!alvo.pos && !!meu.pos;
  const dist = alvoValido ? distanciaEntrePegadas(meu.pos!, meu.tam ?? 1, alvo!.pos!, alvo!.tam ?? 1, combate.regra ?? "livro") : null;
  const adjacente = dist !== null && dist <= 1;
  const distancia = alcance === "auto" ? !adjacente : alcance === "distancia";
  const hostilAdjacente = useMemo(
    () => !!meu.pos && combatentes.some((c) => c.id !== meu.id && !c.derrotado && c.pos && LADO_JOGADORES.has(c.tipo) !== LADO_JOGADORES.has(meu.tipo) && distanciaEntrePegadas(meu.pos!, meu.tam ?? 1, c.pos, c.tam ?? 1, combate.regra ?? "livro") <= 1),
    [combatentes, meu, combate.regra],
  );

  const modoPara = (atr: Atributo) => {
    const doAtacante = modoDaJogada({ ...ficha, armaduraSemProf: calc?.armaduraSemProf }, { tipo: "ataque", corpo: !distancia, atributo: atr });
    return modoDoAtaque({
      extras: { vantagens: doAtacante.vantagens, desvantagens: doAtacante.desvantagens },
      condicoesAlvo: alvo?.condicoes ?? [], efeitosAlvo: alvo?.efeitos, distancia, adjacente, hostilAdjacenteAoAtacante: hostilAdjacente,
    });
  };

  async function atacar(id: string) {
    const a = ficha.ataques.find((x) => x.id === id);
    if (!a || !alvoValido || !alvo) return;
    const m = modoPara(a.atr);
    const modo = manual || m.modo;
    const t = testeAtaque(ficha, a);
    const r = await rolar(expressaoParaRolar(t.dado, t.partes, { vantagem: modo }), `${ficha.nome || "Personagem"}: ${t.titulo} → ${alvo.nome}`);
    if (!r) return toast("Não foi possível rolar.", "erro");
    try {
      await criarProposta(mesaId, combate.id, { de: meu.id, deUid: uid, alvoId: alvo.id, ataque: a.nome, bonus: totalFixo(t.partes), naturais: r.grupos[0]?.dados ?? [], modo, razoes: [...m.vantagens, ...m.desvantagens], critAuto: m.critAuto });
      aoGastarAcao();
    } catch { toast("Não foi possível enviar o ataque ao mestre.", "erro"); }
  }

  async function rolarDano() {
    if (!ultima || ultima.status !== "acertou") return;
    if (ultima.danoExpr) { // ataque de magia: a expressão já vem com círculo e modificadores
      const r = await rolar(expressaoCritica(ultima.danoExpr, ultima.critico, combate.casa), `${ficha.nome || "Personagem"}: dano de ${ultima.ataque}${ultima.critico ? " (crítico)" : ""}`);
      if (!r) return toast("Não foi possível rolar.", "erro");
      return void atualizarProposta(mesaId, combate.id, ultima.id, { dano: { total: r.total, tipo: ultima.danoTipo ?? "" }, status: "dano" }).catch(() => toast("Não foi possível enviar o dano.", "erro"));
    }
    const a = ficha.ataques.find((x) => x.nome === ultima.ataque);
    if (!a) return toast("Ataque não encontrado na ficha.", "erro");
    const d = testeDano(ficha, a);
    const r = await rolar(expressaoCritica(expressaoParaRolar(d.dado, d.partes), ultima.critico, combate.casa), `${ficha.nome || "Personagem"}: ${d.titulo}${ultima.critico ? " (crítico)" : ""}`);
    if (!r) return toast("Não foi possível rolar.", "erro");
    atualizarProposta(mesaId, combate.id, ultima.id, { dano: { total: r.total, tipo: a.tipoDano || "" }, status: "dano" }).catch(() => toast("Não foi possível enviar o dano.", "erro"));
  }

  const ataques = ficha.ataques.filter((a) => a.nome.trim());
  const previa = alvoValido && ataques[0] ? modoPara(ataques[0].atr) : null;
  const modoFinal = manual || previa?.modo || null;

  return (
    <Cartao titulo="Ataques">
      {!alvoValido ? (
        <p className="mb-3 flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted"><Crosshair size={14} /> Toque no token do alvo no mapa para escolher quem atacar.</p>
      ) : (
        <div className="mb-3 space-y-1.5 rounded-lg border border-border bg-card-2 px-3 py-2 text-sm">
          <p className="flex flex-wrap items-center gap-x-3"><Crosshair size={14} className="text-gold" /> <strong>{alvo!.nome}</strong> <span className="text-muted">a {String(Math.round((dist ?? 0) * METROS_POR_CELULA * 10) / 10).replace(".", ",")} m {adjacente ? "(corpo a corpo)" : "(à distância)"}</span></p>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select value={alcance} onChange={(e) => setAlcance(e.target.value as typeof alcance)} aria-label="Tipo de ataque" className="rounded-md border border-border bg-background px-2 py-1">
              <option value="auto">Alcance automático</option><option value="corpo">Corpo a corpo</option><option value="distancia">À distância</option>
            </select>
            <select value={manual} onChange={(e) => setManual(e.target.value as typeof manual)} aria-label="Vantagem ou desvantagem" className="rounded-md border border-border bg-background px-2 py-1">
              <option value="">Vantagem: automática</option><option value="v">Forçar vantagem</option><option value="d">Forçar desvantagem</option>
            </select>
          </div>
          {previa && (previa.vantagens.length > 0 || previa.desvantagens.length > 0 || previa.critAuto) && (
            <p className="text-xs" role="note">
              {modoFinal && <strong className={modoFinal === "v" ? "text-ok" : "text-danger"}>{ROTULO_MODO[modoFinal]}. </strong>}
              {previa.vantagens.length > 0 && <span className="text-ok">A favor: {previa.vantagens.join(", ")}. </span>}
              {previa.desvantagens.length > 0 && <span className="text-danger">Contra: {previa.desvantagens.join(", ")}. </span>}
              {!previa.modo && previa.vantagens.length > 0 && previa.desvantagens.length > 0 && <span className="text-muted">Se anulam. </span>}
              {previa.critAuto && <span className="text-gold">Um acerto aqui é crítico.</span>}
            </p>
          )}
        </div>
      )}

      {ataques.length === 0 ? <p className="text-sm text-muted">Nenhum ataque na ficha. Adicione armas ou ataques na ficha completa.</p> : (
        <ul className="space-y-2">
          {ataques.map((a) => {
            const t = testeAtaque(ficha, a);
            const bonus = totalFixo(t.partes);
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                <span className="flex min-w-0 flex-1 items-center gap-2"><Sword size={14} className="shrink-0 text-gold" /><span className="truncate font-medium">{a.nome}</span><span className="text-xs text-muted">{a.dano}{a.tipoDano ? ` ${a.tipoDano}` : ""}</span></span>
                <button
                  disabled={rolando || !minhaVez || !alvoValido}
                  onClick={() => atacar(a.id)}
                  title={!minhaVez ? "Só na sua vez" : !alvoValido ? "Escolha um alvo no mapa" : "Rolar o ataque"}
                  className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50"
                ><Dices size={13} /> Atacar {bonus >= 0 ? "+" : "−"}{Math.abs(bonus)}</button>
              </li>
            );
          })}
        </ul>
      )}

      {ultima && (
        <div className="mt-3 rounded-lg border border-border bg-card-2 px-3 py-2 text-sm" role="status" aria-live="polite">
          <p className="text-xs text-muted">Último ataque: {ultima.ataque}</p>
          {ultima.status === "ataque" && <p>Aguardando o mestre…</p>}
          {ultima.status === "errou" && <p className="text-danger">Errou.</p>}
          {ultima.status === "acertou" && (
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-ok">{ultima.resultado}</strong>
              <button disabled={rolando} onClick={rolarDano} className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50"><Dices size={13} /> Rolar dano{ultima.critico ? " (dados em dobro)" : ""}</button>
            </div>
          )}
          {ultima.status === "dano" && <p>Dano enviado: {ultima.dano?.total}. Aguardando o mestre…</p>}
          {ultima.status === "aplicada" && <p className="text-ok">{ultima.resultado ?? "Dano aplicado."}</p>}
          {ultima.status === "recusada" && <p className="text-warn">{ultima.resultado ?? "O mestre recusou."}</p>}
        </div>
      )}
      <p className="mt-2 text-xs text-muted">Você rola; o mestre compara com a CA do alvo e aplica o dano com as resistências dele. Atacar gasta a ação.</p>
    </Cartao>
  );
}
