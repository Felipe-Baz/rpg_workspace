"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Layers, Trash2, X } from "lucide-react";
import { atualizarZona, registrarEvento, removerZona } from "@/lib/combate/combates";
import type { Combate, Combatente, Posicao, Zona } from "@/lib/combate/tipos";
import { celulasDaZona, zonaContem, zonaExpirou, zonasEntradas } from "@/lib/combate/zonas";
import { rolar } from "@/lib/dados";
import { danoPorSalvaguarda } from "@/lib/regras/dnd5e/magiaCombate";
import { toast } from "../ui/Toasts";
import { campo } from "../telas/Titulo";
import { Cartao, Recolhivel } from "./LayoutCombate";
import type { InfoJogador } from "./SincronizaJogador";
import type { Aplicador } from "./useAplicador";

const botao = "inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:border-accent-hover";
const TIPOS: { id: Zona["tipo"]; rotulo: string; cor: string }[] = [
  { id: "perigo", rotulo: "Perigo (causa dano)", cor: "#f97316" },
  { id: "terreno", rotulo: "Terreno difícil", cor: "#a3a635" },
  { id: "obscurece", rotulo: "Obscurece", cor: "#6b7280" },
  { id: "silencio", rotulo: "Silêncio", cor: "#93c5fd" },
  { id: "outro", rotulo: "Outro", cor: "#c084fc" },
];

export type ModeloManual = Pick<Zona, "nome" | "forma" | "metros" | "tipo" | "cor" | "terrenoDificil" | "texto" | "gatilho" | "cd"> & { rodadas?: number };

type Disparo = { chave: string; zonaId: string; combatenteId: string; quando: "entrar" | "comecar-turno" };

/**
 * Lado do mestre das zonas persistentes: remove as que acabaram (duração em rodadas ou concentração do conjurador), detecta
 * quem ENTRA numa zona ou COMEÇA o turno dentro dela e avisa com um clique para aplicar (ou aplica sozinho se a zona estiver
 * em "auto"), e permite criar zonas à mão. O desenho no mapa e o terreno difícil vêm de `useZonas` na tela.
 */
export default function ZonasMestre({ mesaId, combate, combatentes, zonas, infos, aplicador, aoPreparar, ocultarLista }: {
  /** Esconde a lista e o criador de zonas (modo iniciante); os efeitos pendentes continuam aparecendo. */
  ocultarLista?: boolean;
  mesaId: string;
  combate: Combate;
  combatentes: Combatente[];
  zonas: Zona[];
  infos: Record<string, InfoJogador>;
  aplicador: Aplicador;
  /** O mestre escolheu o modelo de uma zona nova: a tela deixa clicar no mapa para posicioná-la. */
  aoPreparar: (m: ModeloManual) => void;
}) {
  const [pendentes, setPendentes] = useState<Disparo[]>([]);
  const por = (id: string) => combatentes.find((c) => c.id === id);
  const zonaPor = (id: string) => zonas.find((z) => z.id === id);
  const grade = combate.grade;

  // ---- fim da zona: duração em rodadas ----
  useEffect(() => {
    for (const z of zonas) if (zonaExpirou(z, combate.rodada)) {
      removerZona(mesaId, combate.id, z.id).catch(() => {});
      registrarEvento(mesaId, combate.id, { rodada: combate.rodada, tipo: "info", texto: `${z.nome} terminou (duração).` }).catch(() => {});
    }
  }, [zonas, combate.rodada, combate.id, mesaId]);

  // ---- fim da zona: o conjurador (jogador) deixou de concentrar. A folga de 6 s evita remover antes da ficha atualizar. ----
  useEffect(() => {
    for (const z of zonas) {
      if (!z.concentracao || !z.donoId || Date.now() - z.criadaEm < 6000) continue;
      const dono = por(z.donoId);
      const info = dono?.uid ? infos[dono.uid] : undefined;
      if (!info || info.linha.concentracao === z.nome) continue;
      removerZona(mesaId, combate.id, z.id).catch(() => {});
      registrarEvento(mesaId, combate.id, { rodada: combate.rodada, tipo: "info", texto: `${z.nome} terminou: ${dono?.nome ?? "o conjurador"} deixou de concentrar.` }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zonas, infos]);

  // ---- gatilhos: quem entrou numa zona (comparando as posições entre leituras) ----
  const anterior = useRef<Map<string, Posicao | null>>(new Map());
  useEffect(() => {
    const novos: Disparo[] = [];
    for (const c of combatentes) {
      const antes = anterior.current.get(c.id);
      if (antes !== undefined && c.pos && (antes?.col !== c.pos.col || antes?.row !== c.pos.row)) {
        for (const z of zonasEntradas(zonas, grade, antes, c.pos, c.tam ?? 1)) if (z.gatilho?.quando.includes("entrar")) novos.push({ chave: `${z.id}:${c.id}:e:${c.pos.col},${c.pos.row}`, zonaId: z.id, combatenteId: c.id, quando: "entrar" });
      }
      anterior.current.set(c.id, c.pos);
    }
    if (novos.length) setTimeout(() => setPendentes((l) => [...l, ...novos.filter((n) => !l.some((x) => x.chave === n.chave))]), 0);
  }, [combatentes, zonas, grade]);

  // ---- gatilhos: quem começa o turno dentro de uma zona ----
  const turnoVisto = useRef<string | null>(null);
  useEffect(() => {
    const id = combate.status === "ativo" ? `${combate.rodada}:${combate.turnoId}` : null;
    if (!id || turnoVisto.current === id) return;
    turnoVisto.current = id;
    const c = combatentes.find((x) => x.id === combate.turnoId);
    if (!c) return;
    const novos = zonas.filter((z) => z.gatilho?.quando.includes("comecar-turno") && zonaContem(celulasDaZona(z, grade), c.pos, c.tam ?? 1))
      .map((z): Disparo => ({ chave: `${z.id}:${c.id}:t:${id}`, zonaId: z.id, combatenteId: c.id, quando: "comecar-turno" }));
    if (novos.length) setTimeout(() => setPendentes((l) => [...l, ...novos.filter((n) => !l.some((x) => x.chave === n.chave))]), 0);
  }, [combate.status, combate.rodada, combate.turnoId, combatentes, zonas, grade]);

  async function aplicar(d: Disparo) {
    const z = zonaPor(d.zonaId);
    const c = por(d.combatenteId);
    setPendentes((l) => l.filter((x) => x.chave !== d.chave));
    if (!z || !c || !z.gatilho || c.derrotado) return;
    const g = z.gatilho;
    const origem = `${z.nome}`;
    try {
      let sucesso = false;
      let cab = c.nome;
      if (g.salvaguarda) {
        const r = aplicador.salvaguarda(c, g.salvaguarda.atributo, z.cd ?? 13);
        sucesso = r.sucesso;
        cab = `${r.texto} contra CD ${z.cd ?? 13}: ${sucesso ? "passou" : "falhou"}`;
      }
      if (g.dano) {
        const total = rolar(g.dano.dado)?.total ?? 0;
        const v = g.salvaguarda ? danoPorSalvaguarda(total, sucesso, g.salvaguarda.aoSucesso) : total;
        const resumo = v > 0 ? await aplicador.aplicarDano(c, { valor: v, tipo: g.dano.tipo, origem }) : "nenhum dano";
        toast(`${cab} — ${resumo}`);
      } else {
        const texto = `${cab}${g.aviso && !sucesso ? ` — ${g.aviso}` : ""}`;
        toast(texto, "info");
        await registrarEvento(mesaId, combate.id, { rodada: combate.rodada, tipo: "info", texto: `${origem}: ${texto}` });
      }
    } catch { toast("Não foi possível aplicar o efeito da zona.", "erro"); }
  }

  // zonas em "auto" aplicam sozinhas, uma vez por disparo
  const feitos = useRef(new Set<string>());
  useEffect(() => {
    for (const d of pendentes) {
      if (!zonaPor(d.zonaId)?.auto || feitos.current.has(d.chave) || !aplicador.pronto(por(d.combatenteId)!)) continue;
      feitos.current.add(d.chave);
      void aplicar(d);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendentes]);

  const [novo, setNovo] = useState<{ nome: string; forma: Zona["forma"]; metros: string; tipo: Zona["tipo"]; terreno: boolean; rodadas: string; dado: string; tipoDano: string; atr: string; cd: string; aoSucesso: "metade" | "nada" }>({ nome: "", forma: "esfera", metros: "6", tipo: "perigo", terreno: false, rodadas: "", dado: "", tipoDano: "fogo", atr: "des", cd: "13", aoSucesso: "metade" });

  function preparar(e: React.FormEvent) {
    e.preventDefault();
    const metros = Math.max(1.5, Number(novo.metros.replace(",", ".")) || 6);
    const tipo = TIPOS.find((t) => t.id === novo.tipo) ?? TIPOS[0];
    const dano = novo.dado.trim() ? { dado: novo.dado.trim(), tipo: novo.tipoDano } : undefined;
    aoPreparar({
      nome: novo.nome.trim() || "Zona", forma: novo.forma, metros, tipo: novo.tipo, cor: tipo.cor, terrenoDificil: novo.terreno || novo.tipo === "terreno", texto: dano ? `${dano.dado} de ${dano.tipo}` : tipo.rotulo,
      ...(dano ? { gatilho: { quando: ["entrar", "comecar-turno"] as ("entrar" | "comecar-turno")[], dano, ...(novo.atr ? { salvaguarda: { atributo: novo.atr, aoSucesso: novo.aoSucesso } } : {}) }, cd: Math.trunc(Number(novo.cd)) || 13 } : {}),
      ...(Number(novo.rodadas) > 0 ? { rodadas: Math.trunc(Number(novo.rodadas)) } : {}),
    });
  }

  return (
    <>
      {pendentes.length > 0 && (
        <Cartao titulo={`Zonas: efeitos a aplicar (${pendentes.length})`}>
          <ul className="space-y-2">
            {pendentes.map((d) => {
              const z = zonaPor(d.zonaId);
              const c = por(d.combatenteId);
              if (!z || !c) return null;
              return (
                <li key={d.chave} className="rounded-lg border border-warn/50 bg-warn/5 p-2 text-sm">
                  <p><strong>{c.nome}</strong> {d.quando === "entrar" ? "entrou em" : "começou o turno em"} {z.nome}</p>
                  <p className="text-xs text-muted">{z.gatilho?.dano ? `${z.gatilho.dano.dado} de ${z.gatilho.dano.tipo}` : z.gatilho?.aviso ?? z.texto}{z.gatilho?.salvaguarda ? ` · salvaguarda ${z.gatilho.salvaguarda.atributo.toUpperCase()} CD ${z.cd ?? 13}` : ""}</p>
                  <div className="mt-1.5 flex gap-2">
                    <button className={botao} onClick={() => void aplicar(d)}><Check size={12} /> Aplicar</button>
                    <button className={botao} onClick={() => setPendentes((l) => l.filter((x) => x.chave !== d.chave))}><X size={12} /> Ignorar</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Cartao>
      )}

      <div hidden={ocultarLista}>
      <Recolhivel titulo={`Zonas no mapa (${zonas.length})`} abertoInicial={zonas.length > 0}>
        {zonas.length === 0 ? <p className="text-sm text-muted">Nenhuma zona. Magias como Névoa Obscurecente e Muralha de Fogo criam uma ao serem conjuradas; ou crie uma abaixo.</p> : (
          <ul className="space-y-1.5">
            {zonas.map((z) => (
              <li key={z.id} className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-sm">
                <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: z.cor }} />
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{z.nome}</span><span className="block truncate text-xs text-muted">{z.expiraRodada ? `até a rodada ${z.expiraRodada}` : z.concentracao ? "enquanto concentra" : "sem prazo"}{por(z.donoId ?? "") ? ` · ${por(z.donoId!)!.nome}` : ""}</span></span>
                {z.gatilho && <label className="flex items-center gap-1 text-xs text-muted" title="Aplicar dano e salvaguardas sozinha, sem perguntar"><input type="checkbox" checked={z.auto} onChange={(e) => atualizarZona(mesaId, combate.id, z.id, { auto: e.target.checked }).catch(() => {})} /> auto</label>}
                <button onClick={() => removerZona(mesaId, combate.id, z.id).catch(() => toast("Não foi possível remover.", "erro"))} aria-label={`Remover ${z.nome}`} className="text-muted hover:text-danger"><Trash2 size={14} /></button>
              </li>
            ))}
          </ul>
        )}
        <details className="mt-3 rounded-lg border border-border p-2">
          <summary className="flex cursor-pointer items-center gap-1.5 text-sm"><Layers size={14} /> Criar zona à mão</summary>
          <form onSubmit={preparar} className="mt-2 grid grid-cols-2 gap-2 text-sm">
            <input value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} placeholder="Nome (ex.: Fumaça)" aria-label="Nome da zona" className={`${campo} col-span-2`} />
            <select value={novo.forma} onChange={(e) => setNovo({ ...novo, forma: e.target.value as Zona["forma"] })} aria-label="Forma" className={campo}>
              <option value="esfera">Esfera (raio)</option><option value="cilindro">Cilindro (raio)</option><option value="cubo">Cubo (lado)</option><option value="cone">Cone</option><option value="linha">Linha</option>
            </select>
            <input value={novo.metros} onChange={(e) => setNovo({ ...novo, metros: e.target.value })} inputMode="decimal" placeholder="Tamanho (m)" aria-label="Tamanho em metros" className={campo} />
            <select value={novo.tipo} onChange={(e) => setNovo({ ...novo, tipo: e.target.value as Zona["tipo"] })} aria-label="Tipo" className={campo}>{TIPOS.map((t) => <option key={t.id} value={t.id}>{t.rotulo}</option>)}</select>
            <input value={novo.rodadas} onChange={(e) => setNovo({ ...novo, rodadas: e.target.value })} inputMode="numeric" placeholder="Duração (rodadas)" aria-label="Duração em rodadas" className={campo} />
            <label className="col-span-2 flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={novo.terreno} onChange={(e) => setNovo({ ...novo, terreno: e.target.checked })} /> Terreno difícil</label>
            <input value={novo.dado} onChange={(e) => setNovo({ ...novo, dado: e.target.value })} placeholder="Dano (ex.: 2d6)" aria-label="Dano ao entrar ou começar o turno" className={campo} />
            <input value={novo.tipoDano} onChange={(e) => setNovo({ ...novo, tipoDano: e.target.value })} placeholder="Tipo de dano" aria-label="Tipo de dano" className={campo} />
            {novo.dado.trim() && (
              <>
                <select value={novo.atr} onChange={(e) => setNovo({ ...novo, atr: e.target.value })} aria-label="Salvaguarda" className={campo}>
                  <option value="">Sem salvaguarda</option>{["for", "des", "con", "int", "sab", "car"].map((a) => <option key={a} value={a}>Salvaguarda de {a.toUpperCase()}</option>)}
                </select>
                <input value={novo.cd} onChange={(e) => setNovo({ ...novo, cd: e.target.value })} inputMode="numeric" placeholder="CD" aria-label="CD" className={campo} />
                {novo.atr && <select value={novo.aoSucesso} onChange={(e) => setNovo({ ...novo, aoSucesso: e.target.value as "metade" | "nada" })} aria-label="No sucesso" className={`${campo} col-span-2`}><option value="metade">No sucesso: metade do dano</option><option value="nada">No sucesso: nada</option></select>}
              </>
            )}
            <button className="col-span-2 rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-white hover:bg-accent-strong">Escolher o lugar no mapa</button>
          </form>
        </details>
      </Recolhivel>
      </div>
    </>
  );
}
