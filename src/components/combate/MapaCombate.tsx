"use client";

import { imagemDoToken } from "@/lib/combate/tokensMonstros";
import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import { Minus, MoreHorizontal, Plus, Ruler } from "lucide-react";
import type { Combatente, Efeito, GradeCombate, Posicao, TipoCombatente, Zona } from "@/lib/combate/tipos";
import { type Atalho } from "@/lib/combate/acessibilidade";
import { urlImagemValida } from "@/lib/combate/trilha";
import { arestaDoPonto, extremosDaAresta, type Paredes } from "@/lib/combate/paredes";
import { faixas, tokenAparece } from "@/lib/combate/visao";
import { celulasDaZona, corDoDano } from "@/lib/combate/zonas";
import { usePrefsCombate } from "./prefs";
import { chave, distanciaMetros, METROS_POR_CELULA, type RegraDiagonal } from "@/lib/regras/dnd5e/grade";

const COR: Record<TipoCombatente, string> = { jogador: "var(--accent)", aliado: "var(--ok)", npc: "var(--gold)", monstro: "var(--danger)", objeto: "var(--muted)" };
const iniciais = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";
const fmt = (m: number) => `${String(Math.round(m * 10) / 10).replace(".", ",")} m`;
const celula = (k: string) => { const [col, row] = k.split(",").map(Number); return { col, row }; };

/**
 * Tabuleiro do combate: imagem de fundo (opcional), grade, terreno difícil, tokens (com tamanho), alcance de movimento e régua.
 * Uma única superfície recebe o ponteiro e calcula a célula (nada de um botão por célula). Mover = tocar no token e depois
 * na célula verde. Arrastar o token (ou tocar e tocar) e a régua livre existem; camada PixiJS e grade hex ficam para depois. Os custos do movimento vêm de fora (`alcance`), já calculados.
 */
export default function MapaCombate({
  imagem, grade, combatentes, turnoId, selecionadoId, alvoId, meuUid, aoSelecionar, podeMover, aoMover,
  terreno, alcance, regra = "livro", metrosPorCelula = METROS_POR_CELULA, pintando, aoAlternarTerreno, ferramentas, maisFerramentas, fixo, muros, nevoa, mira, zonas, efeitos, seguirPara, ocultarDerrotados, descricao, atalhos,
}: {
  /** Descrição textual do mapa para leitores de tela (quem está onde, zonas, terreno). */
  descricao?: string;
  /** Atalhos de teclado desta tela, listados na ajuda da barra. */
  atalhos?: readonly Atalho[];
  /** Imagem de fundo (o mapa escolhido ao preparar o combate). */
  imagem?: string;
  grade: GradeCombate;
  combatentes: Combatente[];
  turnoId: string | null;
  selecionadoId: string | null;
  /** Alvo de ataque marcado (jogador): destacado em vermelho sem tirar a seleção do próprio token. */
  alvoId?: string | null;
  meuUid?: string;
  aoSelecionar: (id: string | null) => void;
  podeMover: (c: Combatente) => boolean;
  aoMover: (c: Combatente, pos: Posicao) => void;
  /** Células de terreno difícil ("col,row"). */
  terreno?: ReadonlySet<string>;
  /** Células onde o selecionado pode parar (chave → custo em células). Sem isto, não há destaque. */
  alcance?: ReadonlyMap<string, number> | null;
  regra?: RegraDiagonal;
  metrosPorCelula?: number;
  /** Modo do mestre: tocar numa célula alterna o terreno difícil em vez de mover. */
  pintando?: boolean;
  aoAlternarTerreno?: (c: Posicao) => void;
  /** Botões extras da barra (ferramentas do mestre). */
  ferramentas?: React.ReactNode;
  /** Controles extras do mestre dentro de "Mais opções" (ex.: regra de diagonais). */
  maisFerramentas?: React.ReactNode;
  /** Visualização sem interação (pré-visualização da calibração). */
  fixo?: boolean;
  /**
   * Paredes e portas (nas arestas da grade). `editando`: o ponteiro pinta arestas (clique ou arraste) e chama `aoEditar` com a chave de cada uma.
   * `aoAlternarPorta` (mestre): as portas viram botões que abrem e fecham.
   */
  muros?: { dados?: Paredes; editando?: boolean; aoEditar?: (aresta: string) => void; aoAlternarPorta?: (aresta: string) => void };
  /** Névoa de guerra (visão do jogador): `visiveis` = o que o grupo enxerga agora; `explorado` = o que já viu (fica escurecido, sem inimigos). O resto fica em breu. */
  nevoa?: { visiveis: ReadonlySet<string>; explorado: ReadonlySet<string> };
  /** Regra da casa: monstros derrotados somem do mapa (jogadores continuam à vista). */
  ocultarDerrotados?: boolean;
  /** Zonas persistentes (Névoa, Teia…) desenhadas sobre o mapa. */
  zonas?: readonly Zona[];
  /** Efeitos visuais ativos neste instante (números de dano, projéteis, áreas). */
  efeitos?: readonly Efeito[];
  /** Célula que a câmera acompanha (a do token da vez), se o jogador deixou "seguir a vez" ligado. */
  seguirPara?: Posicao | null;
  /** Mirando uma magia: o clique escolhe a célula (origem ou direção) em vez de mover; `celulas` é a área desenhada. */
  mira?: { celulas: ReadonlySet<string> | null; /** fora do alcance da magia */ fora?: boolean; aoPassar: (c: Posicao | null) => void; aoClicar: (c: Posicao) => void };
}) {
  const [zoom, setZoom] = useState(1);
  const [hover, setHover] = useState<Posicao | null>(null);
  const [verDescricao, setVerDescricao] = useState(false);
  const [verAtalhos, setVerAtalhos] = useState(false);
  const [mais, setMais] = useState(false);
  // régua livre: dois pontos quaisquer do mapa (o 1º toque fixa A, o 2º fixa B, o 3º recomeça)
  const [reguaOn, setReguaOn] = useState(false);
  const [reguaA, setReguaA] = useState<Posicao | null>(null);
  const [reguaB, setReguaB] = useState<Posicao | null>(null);
  // arrastar token: guarda quem está sendo arrastado e se o próximo clique deve ser ignorado
  const [arrastando, setArrastando] = useState<string | null>(null);
  const ignorarClique = useRef(false);
  // edição de muros: aresta sob o cursor e as já pintadas no arrasto atual
  const [arestaHover, setArestaHover] = useState<string | null>(null);
  const pintandoMuro = useRef<Set<string> | null>(null);
  const editandoMuros = !fixo && !!muros?.editando;
  const idDescricao = useId();
  const tabuleiro = useRef<HTMLDivElement>(null);
  const prefs = usePrefsCombate();
  const rolagem = useRef<HTMLDivElement>(null);
  const sel = combatentes.find((c) => c.id === selecionadoId) ?? null;
  const nVis = nevoa?.visiveis;
  const nExp = nevoa?.explorado;
  // com névoa, inimigos fora da vista do grupo somem do mapa
  const noMapa = useMemo(() => (nVis ? combatentes.filter((c) => tokenAparece(c, nVis)) : combatentes), [combatentes, nVis]);
  const faixasNevoa = useMemo(() => (nVis && nExp ? { breu: faixas(grade, (k) => !nVis.has(k) && !nExp.has(k)), memoria: faixas(grade, (k) => !nVis.has(k) && nExp.has(k)) } : null), [nVis, nExp, grade]);
  const celulasZonas = useMemo(() => (zonas ?? []).map((z) => ({ z, celulas: [...celulasDaZona(z, grade)] })), [zonas, grade]);
  const tremendoChave = (efeitos ?? []).filter((e) => e.tipo === "numero" && e.dano !== "cura" && e.alvoId).map((e) => e.alvoId).join(",");
  // câmera: centraliza o token da vez quando o jogador está com zoom e deixou "seguir a vez" ligado
  const segCol = seguirPara?.col;
  const segRow = seguirPara?.row;
  useEffect(() => {
    const r = rolagem.current;
    const t = tabuleiro.current;
    if (!prefs.seguir || segCol === undefined || segRow === undefined || !r || !t) return;
    const cw = t.clientWidth / grade.colunas;
    const ch = t.clientHeight / grade.linhas;
    r.scrollTo({ left: (segCol + 0.5) * cw - r.clientWidth / 2, top: (segRow + 0.5) * ch - r.clientHeight / 2, behavior: prefs.reduzido ? "auto" : "smooth" });
  }, [segCol, segRow, prefs.seguir, prefs.reduzido, grade.colunas, grade.linhas]);
  useEffect(() => {
    if (!arrastando) return;
    const limpar = () => setTimeout(() => setArrastando(null), 0); // depois do aoSoltar do mapa, que lê o arrasto
    window.addEventListener("pointerup", limpar);
    return () => window.removeEventListener("pointerup", limpar);
  }, [arrastando]);
  const movendo = !fixo && !!sel && podeMover(sel);
  const dx = grade.desloc?.x ?? 0;
  const dy = grade.desloc?.y ?? 0;
  const largCel = 100 / grade.colunas;
  const altCel = 100 / grade.linhas;

  function celulaDoPonteiro(e: React.PointerEvent | React.MouseEvent): Posicao | null {
    const r = tabuleiro.current?.getBoundingClientRect();
    if (!r) return null;
    const col = Math.floor(((e.clientX - r.left) / r.width) * grade.colunas - dx);
    const row = Math.floor(((e.clientY - r.top) / r.height) * grade.linhas - dy);
    return col >= 0 && row >= 0 && col < grade.colunas && row < grade.linhas ? { col, row } : null;
  }

  function arestaDoPonteiro(e: React.PointerEvent | React.MouseEvent): string | null {
    const r = tabuleiro.current?.getBoundingClientRect();
    if (!r) return null;
    return arestaDoPonto(((e.clientX - r.left) / r.width) * grade.colunas - dx, ((e.clientY - r.top) / r.height) * grade.linhas - dy, grade);
  }
  function pintarAresta(e: React.PointerEvent) {
    const k = arestaDoPonteiro(e);
    setArestaHover((h) => (h === k ? h : k));
    if (!k || !pintandoMuro.current || pintandoMuro.current.has(k)) return;
    pintandoMuro.current.add(k);
    muros?.aoEditar?.(k);
  }

  function aoClicar(e: React.MouseEvent) {
    if (fixo || editandoMuros) return;
    const c = celulaDoPonteiro(e);
    if (ignorarClique.current) { ignorarClique.current = false; return; }
    if (!c) return;
    if (reguaOn) {
      if (!reguaA || reguaB) { setReguaA(c); setReguaB(null); } else setReguaB(c);
      return;
    }
    if (mira) return mira.aoClicar(c);
    if (pintando) return aoAlternarTerreno?.(c);
    if (sel && movendo) aoMover(sel, c);
  }

  /** Soltou um token arrastado numa célula diferente da dele: seleciona e tenta mover (o aoMover valida alcance e vez). */
  function aoSoltar(e: React.PointerEvent) {
    if (!arrastando) return;
    const c = combatentes.find((x) => x.id === arrastando);
    setArrastando(null);
    const dest = celulaDoPonteiro(e);
    if (!c || !dest || !c.pos || (dest.col === c.pos.col && dest.row === c.pos.row)) return;
    ignorarClique.current = true;
    setTimeout(() => { ignorarClique.current = false; }, 0); // se o clique não vier (soltou fora do mapa), não engole o próximo
    aoSelecionar(c.id);
    aoMover(c, dest);
  }

  const moveisChave = fixo ? "" : combatentes.filter((c) => podeMover(c)).map((c) => c.id).join(",");
  const tam = sel?.tam ?? 1;
  const reguaFim = reguaB ?? (reguaOn ? hover : null);
  const reguaTexto = reguaOn && reguaA && reguaFim ? `Régua: ${fmt(distanciaMetros(reguaA, reguaFim, regra, metrosPorCelula))}` : "";
  // há um token na célula sob o cursor? Aí o clique seleciona (alvo), não é movimento: não avisa "fora do alcance"
  const sobre = hover ? combatentes.find((c) => c.id !== sel?.id && !c.derrotado && c.pos && hover.col >= c.pos.col && hover.col < c.pos.col + (c.tam ?? 1) && hover.row >= c.pos.row && hover.row < c.pos.row + (c.tam ?? 1)) : undefined;
  const custoHover = hover && alcance ? alcance.get(chave(hover)) : undefined;
  const medida = reguaTexto ? reguaTexto : !fixo && sel?.pos && hover
    ? custoHover !== undefined ? `Custo: ${fmt(custoHover * metrosPorCelula)}` : `${sobre ? `${sobre.nome}: ` : ""}Distância: ${fmt(distanciaMetros(sel.pos, hover, regra, metrosPorCelula))}${movendo && alcance && !sobre ? " (fora do alcance de movimento)" : ""}`
    : "";

  return (
    <div className="rounded-2xl border border-border bg-card-2 p-2 sm:p-3">
      {!fixo && (
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
          <button type="button" onClick={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))} disabled={zoom <= 1} aria-label="Diminuir o zoom" className="rounded-md border border-border p-1.5 hover:border-accent-hover disabled:opacity-40"><Minus size={14} /></button>
          <span className="w-10 text-center text-muted">{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(3, +(z + 0.5).toFixed(1)))} disabled={zoom >= 3} aria-label="Aumentar o zoom" className="rounded-md border border-border p-1.5 hover:border-accent-hover disabled:opacity-40"><Plus size={14} /></button>
          {ferramentas}
          <button type="button" onClick={() => setMais((v) => !v)} aria-expanded={mais} title="Mais opções do mapa" className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 ${mais ? "border-accent text-accent-soft" : "border-border text-muted"}`}><MoreHorizontal size={14} /> Mais opções</button>
          <span className="w-full text-muted sm:ml-auto sm:w-auto" aria-live="polite">{medida}</span>
        </div>
      )}
      {!fixo && mais && (
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-2 text-xs">
          {maisFerramentas}
          <button type="button" onClick={() => prefs.setSeguir(!prefs.seguir)} aria-pressed={prefs.seguir} title="A câmera acompanha o token da vez (útil com zoom)" className={`rounded-md border px-2 py-1.5 ${prefs.seguir ? "border-accent text-accent-soft" : "border-border text-muted"}`}>Seguir a vez</button>
          <button type="button" onClick={() => prefs.setSom(!prefs.som)} aria-pressed={prefs.som} title="Sons dos efeitos" className={`rounded-md border px-2 py-1.5 ${prefs.som ? "border-accent text-accent-soft" : "border-border text-muted"}`}>Som</button>
          <button type="button" onClick={() => prefs.setReduzido(!prefs.reduzidoManual)} aria-pressed={prefs.reduzido} title="Efeitos reduzidos: só marcadores, sem animação" className={`rounded-md border px-2 py-1.5 ${prefs.reduzido ? "border-accent text-accent-soft" : "border-border text-muted"}`}>Efeitos reduzidos</button>
          <button type="button" onClick={() => prefs.setMusica(!prefs.musica)} aria-pressed={prefs.musica} title="Trilha sonora do combate" className={`rounded-md border px-2 py-1.5 ${prefs.musica ? "border-accent text-accent-soft" : "border-border text-muted"}`}>Música</button>
          <button type="button" onClick={() => prefs.setContraste(!prefs.contraste)} aria-pressed={prefs.contraste} title="Alto contraste" className={`rounded-md border px-2 py-1.5 ${prefs.contraste ? "border-accent text-accent-soft" : "border-border text-muted"}`}>Alto contraste</button>
          <button type="button" onClick={() => { setReguaOn((v) => !v); setReguaA(null); setReguaB(null); }} aria-pressed={reguaOn} title="Régua livre: toque em dois pontos do mapa" className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 ${reguaOn ? "border-accent text-accent-soft" : "border-border text-muted"}`}><Ruler size={13} /> Régua</button>
          {descricao && <button type="button" onClick={() => setVerDescricao((v) => !v)} aria-pressed={verDescricao} title="Descrição do mapa em texto" className={`rounded-md border px-2 py-1.5 ${verDescricao ? "border-accent text-accent-soft" : "border-border text-muted"}`}>Descrever mapa</button>}
          {atalhos && <button type="button" onClick={() => setVerAtalhos((v) => !v)} aria-pressed={verAtalhos} title="Atalhos de teclado" className={`rounded-md border px-2 py-1.5 ${verAtalhos ? "border-accent text-accent-soft" : "border-border text-muted"}`}>Atalhos</button>}
        </div>
      )}
      {!fixo && verDescricao && descricao && <p role="region" aria-label="Descrição do mapa" className="mb-2 rounded-lg border border-border bg-card p-2 text-xs leading-relaxed">{descricao}</p>}
      {!fixo && verAtalhos && atalhos && <ul aria-label="Atalhos de teclado" className="mb-2 grid gap-x-4 gap-y-0.5 rounded-lg border border-border bg-card p-2 text-xs sm:grid-cols-2">{atalhos.map((a) => <li key={a.tecla}><kbd className="rounded border border-border px-1">{a.tecla}</kbd> {a.descricao}</li>)}</ul>}
      {descricao && <p id={idDescricao} className="sr-only">{descricao}</p>}
      <div ref={rolagem} className="mx-auto max-h-[70vh] overflow-auto rounded-lg border border-border" style={{ width: `min(100%, calc(60vh * ${grade.colunas} / ${grade.linhas}))` }}>
        <div
          ref={tabuleiro}
          className="relative select-none overflow-hidden bg-background"
          style={{ aspectRatio: `${grade.colunas} / ${grade.linhas}`, width: `${zoom * 100}%`, touchAction: editandoMuros ? "none" : undefined, cursor: pintando || mira || reguaOn || editandoMuros ? "crosshair" : movendo ? "pointer" : "default" }}
          role="application"
          aria-label={`Mapa do combate, ${grade.colunas} por ${grade.linhas} células`}
          aria-describedby={descricao ? idDescricao : undefined}
          onClick={aoClicar}
          onPointerDown={(e) => { if (editandoMuros) { pintandoMuro.current = new Set(); pintarAresta(e); } }}
          onPointerMove={(e) => { if (editandoMuros) pintarAresta(e); if (!fixo) { const c = celulaDoPonteiro(e); setHover((h) => (h?.col === c?.col && h?.row === c?.row ? h : c)); mira?.aoPassar(c); } }}
          onPointerUp={(e) => { pintandoMuro.current = null; aoSoltar(e); }}
          onPointerCancel={() => { pintandoMuro.current = null; setArrastando(null); }}
          onPointerLeave={() => { setHover(null); setArestaHover(null); pintandoMuro.current = null; mira?.aoPassar(null); }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {imagem && <img src={imagem} alt="" className="absolute inset-0 h-full w-full object-fill" draggable={false} />}
          {/* camada da grade, deslocada pela calibração */}
          <div className="absolute" style={{ left: `${dx * largCel}%`, top: `${dy * altCel}%`, width: "100%", height: "100%" }}>
            <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: "linear-gradient(to right, color-mix(in srgb, var(--border) 70%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--border) 70%, transparent) 1px, transparent 1px)", backgroundSize: `${largCel}% ${altCel}%` }} />
            <CamadaZonas zonas={celulasZonas} largCel={largCel} altCel={altCel} />
            {terreno && <CamadaTerreno terreno={terreno} largCel={largCel} altCel={altCel} />}
            {mira?.celulas && [...mira.celulas].map((k) => {
              const c = celula(k);
              return <div key={`m${k}`} className={`pointer-events-none absolute ${mira.fora ? "bg-warn/30" : "bg-accent/35"}`} style={{ left: `${c.col * largCel}%`, top: `${c.row * altCel}%`, width: `${largCel}%`, height: `${altCel}%` }} />;
            })}
            {movendo && !mira && alcance && [...alcance.keys()].map((k) => {
              const c = celula(k);
              return <div key={`a${k}`} className="pointer-events-none absolute bg-ok/25" style={{ left: `${c.col * largCel}%`, top: `${c.row * altCel}%`, width: `${largCel}%`, height: `${altCel}%` }} />;
            })}
            {hover && sel?.pos && !fixo && (
              <div className="pointer-events-none absolute rounded-sm ring-2 ring-accent" style={{ left: `${hover.col * largCel}%`, top: `${hover.row * altCel}%`, width: `${largCel * tam}%`, height: `${altCel * tam}%` }} />
            )}
            <CamadaTokens combatentes={noMapa} turnoId={turnoId} selecionadoId={selecionadoId} alvoId={alvoId ?? null} meuUid={meuUid} fixo={!!fixo} ocultarDerrotados={!!ocultarDerrotados} largCel={largCel} altCel={altCel} tremorAtivo={!prefs.reduzido} tremendoChave={tremendoChave} aoSelecionar={aoSelecionar} moveisChave={moveisChave} aoComecarArrasto={reguaOn || mira || pintando || editandoMuros ? undefined : setArrastando} />
            {muros?.dados && Object.keys(muros.dados).length > 0 && <CamadaMuros dados={muros.dados} colunas={grade.colunas} linhas={grade.linhas} largCel={largCel} altCel={altCel} aoAlternarPorta={editandoMuros ? undefined : muros.aoAlternarPorta} />}
            {faixasNevoa && (
              <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${grade.colunas} ${grade.linhas}`} preserveAspectRatio="none" aria-hidden>
                {faixasNevoa.memoria.map((f) => <rect key={`n${f.col},${f.row}`} x={f.col} y={f.row} width={f.larg} height={1} fill="#000" fillOpacity={0.55} />)}
                {faixasNevoa.breu.map((f) => <rect key={`b${f.col},${f.row}`} x={f.col - 0.01} y={f.row - 0.01} width={f.larg + 0.02} height={1.02} fill="#000" />)}
              </svg>
            )}
            {editandoMuros && arestaHover && <DestaqueAresta aresta={arestaHover} colunas={grade.colunas} linhas={grade.linhas} />}
            {reguaOn && reguaA && reguaFim && (
              <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${grade.colunas} ${grade.linhas}`} preserveAspectRatio="none" aria-hidden>
                <line x1={reguaA.col + 0.5} y1={reguaA.row + 0.5} x2={reguaFim.col + 0.5} y2={reguaFim.row + 0.5} stroke="var(--gold)" strokeWidth={0.12} strokeDasharray="0.3 0.2" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 2 }} />
                <circle cx={reguaA.col + 0.5} cy={reguaA.row + 0.5} r={0.18} fill="var(--gold)" />
                <circle cx={reguaFim.col + 0.5} cy={reguaFim.row + 0.5} r={0.18} fill="var(--gold)" />
              </svg>
            )}
            {(efeitos ?? []).map((e) => <EfeitoVisual key={e.id} e={e} combatentes={combatentes} largCel={largCel} altCel={altCel} reduzido={prefs.reduzido} />)}
          </div>
        </div>
      </div>
      <style>{CSS_EFEITOS}</style>
      {!fixo && (
        <p className="mt-2 text-center text-xs text-muted" aria-live="polite">
          {mira ? "Mirando a magia: mova o cursor para ver a área e toque para fixá-la."
            : editandoMuros ? "Modo paredes: toque ou arraste sobre as bordas das células para desenhar (ou apagar) paredes e portas."
            : pintando ? "Modo terreno: toque numa célula para marcar ou desmarcar terreno difícil."
            : sel ? (movendo ? `${sel.nome}: toque numa célula ${alcance ? "verde " : ""}para mover.` : `${sel.nome} selecionado.`) : "Toque num token para selecioná-lo; a régua mostra a distância até onde você aponta."}
        </p>
      )}
    </div>
  );
}

const CamadaZonas = memo(function CamadaZonas({ zonas, largCel, altCel }: { zonas: { z: Zona; celulas: string[] }[]; largCel: number; altCel: number }) {
  return <>{zonas.map(({ z, celulas }) => celulas.map((k) => {
    const c = celula(k);
    return <div key={`z${z.id}${k}`} className="pointer-events-none absolute" title={`${z.nome}: ${z.texto}`} style={{ left: `${c.col * largCel}%`, top: `${c.row * altCel}%`, width: `${largCel}%`, height: `${altCel}%`, background: z.cor, opacity: z.tipo === "obscurece" ? 0.55 : 0.32, outline: `1px dashed ${z.cor}` }} />;
  }))}</>;
});

const CamadaTerreno = memo(function CamadaTerreno({ terreno, largCel, altCel }: { terreno: ReadonlySet<string>; largCel: number; altCel: number }) {
  return <>{[...terreno].map((k) => {
    const c = celula(k);
    return <div key={`t${k}`} className="pointer-events-none absolute" title="Terreno difícil" style={{ left: `${c.col * largCel}%`, top: `${c.row * altCel}%`, width: `${largCel}%`, height: `${altCel}%`, background: "repeating-linear-gradient(45deg, color-mix(in srgb, var(--warn) 35%, transparent) 0 4px, transparent 4px 8px)" }} />;
  })}</>;
}, (a, b) => a.largCel === b.largCel && a.altCel === b.altCel && a.terreno.size === b.terreno.size && [...a.terreno].every((k) => b.terreno.has(k)));

/** Paredes e portas: linhas sobre as arestas; com `aoAlternarPorta`, cada porta é um botão que abre/fecha. Memoizada (o cursor não a redesenha). */
const CamadaMuros = memo(function CamadaMuros({ dados, colunas, linhas, largCel, altCel, aoAlternarPorta }: { dados: Paredes; colunas: number; linhas: number; largCel: number; altCel: number; aoAlternarPorta?: (aresta: string) => void }) {
  const itens = Object.entries(dados).flatMap(([k, tipo]) => { const e = extremosDaAresta(k); return e ? [{ k, tipo, ...e }] : []; });
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${colunas} ${linhas}`} preserveAspectRatio="none" aria-hidden>
        {itens.map(({ k, tipo, x1, y1, x2, y2 }) => (
          <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} vectorEffect="non-scaling-stroke" strokeLinecap="round"
            stroke={tipo === "parede" ? "var(--foreground)" : tipo === "porta" ? "var(--warn)" : "var(--ok)"}
            strokeDasharray={tipo === "aberta" ? "4 4" : undefined} style={{ strokeWidth: tipo === "parede" ? 4 : 3 }} />
        ))}
      </svg>
      {aoAlternarPorta && itens.filter((i) => i.tipo !== "parede").map(({ k, tipo, x1, y1, x2, y2 }) => (
        <button key={k} type="button" onClick={(e) => { e.stopPropagation(); aoAlternarPorta(k); }} aria-label={tipo === "porta" ? "Abrir porta" : "Fechar porta"} title={tipo === "porta" ? "Porta fechada: toque para abrir" : "Porta aberta: toque para fechar"}
          className="absolute -translate-x-1/2 -translate-y-1/2 rounded-sm border border-warn bg-card/80 hover:bg-warn/30"
          style={{ left: `${((x1 + x2) / 2) * largCel}%`, top: `${((y1 + y2) / 2) * altCel}%`, width: "min(1.1rem, 60%)", height: "min(1.1rem, 60%)", minWidth: 10, minHeight: 10 }} />
      ))}
    </>
  );
});

/** Aresta sob o cursor no modo de edição. */
function DestaqueAresta({ aresta, colunas, linhas }: { aresta: string; colunas: number; linhas: number }) {
  const e = extremosDaAresta(aresta);
  if (!e) return null;
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${colunas} ${linhas}`} preserveAspectRatio="none" aria-hidden>
      <line x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke="var(--accent)" vectorEffect="non-scaling-stroke" strokeLinecap="round" style={{ strokeWidth: 5 }} opacity={0.7} />
    </svg>
  );
}

/** Tokens do mapa: memoizados para o ponteiro passando pelas células (hover) não redesenhar 40 tokens a cada movimento. */
const CamadaTokens = memo(function CamadaTokens({ combatentes, turnoId, selecionadoId, alvoId, meuUid, fixo, ocultarDerrotados, largCel, altCel, tremorAtivo, tremendoChave, aoSelecionar, moveisChave, aoComecarArrasto }: {
  combatentes: Combatente[]; turnoId: string | null; selecionadoId: string | null; alvoId: string | null; meuUid?: string; fixo: boolean; ocultarDerrotados: boolean; largCel: number; altCel: number; tremorAtivo: boolean; tremendoChave: string; aoSelecionar: (id: string | null) => void; moveisChave: string; aoComecarArrasto?: (id: string) => void;
}) {
  const tremendo = new Set(tremendoChave ? tremendoChave.split(",") : []);
  const moveis = new Set(moveisChave ? moveisChave.split(",") : []);
  return <>{combatentes.filter((c) => c.pos && !(ocultarDerrotados && c.derrotado && c.tipo !== "jogador" && c.tipo !== "aliado")).map((c) => {
    const emTurno = c.id === turnoId;
    const meu = !!meuUid && c.uid === meuUid;
    const t = c.tam ?? 1;
    return (
      <button
        key={c.id}
        type="button"
        disabled={fixo}
        onPointerDown={() => { if (!fixo && aoComecarArrasto && moveis.has(c.id)) aoComecarArrasto(c.id); }}
        onClick={(e) => { e.stopPropagation(); aoSelecionar(c.id === selecionadoId && !moveis.has(c.id) ? null : c.id); }}
        aria-pressed={c.id === selecionadoId}
        aria-label={`${c.nome}${emTurno ? ", na vez" : ""}${c.derrotado ? ", derrotado" : ""}`}
        title={c.nome}
        className={`absolute flex items-center justify-center p-px transition-[left,top] duration-300 ${tremendo.has(c.id) && tremorAtivo ? "cmb-tremor" : ""}`}
        style={{ left: `${c.pos!.col * largCel}%`, top: `${c.pos!.row * altCel}%`, width: `${largCel * t}%`, height: `${altCel * t}%`, opacity: c.visivel ? 1 : 0.5, touchAction: !fixo && aoComecarArrasto && moveis.has(c.id) ? "none" : undefined }}
      >
        <span
          className={`flex h-full w-full items-center justify-center rounded-full text-[10px] font-bold text-white shadow-md sm:text-xs ${emTurno ? "cmb-vez ring-2 ring-gold ring-offset-1 ring-offset-background" : ""} ${c.id === alvoId ? "outline outline-2 outline-danger" : c.id === selecionadoId ? "outline outline-2 outline-foreground" : ""} ${c.derrotado ? "grayscale" : ""}`}
          style={{ background: COR[c.tipo], boxShadow: meu ? "0 0 0 2px var(--gold)" : undefined }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {c.derrotado ? "✕" : imagemDoToken(c) ? <img src={imagemDoToken(c)} alt="" draggable={false} className="h-full w-full rounded-full object-cover" /> : iniciais(c.nome)}
          {emTurno && !c.derrotado && <span aria-hidden className="absolute -top-1 left-1/2 -translate-x-1/2 text-[9px] leading-none text-gold drop-shadow">▼</span>}
        </span>
      </button>
    );
  })}</>;
});

const CSS_EFEITOS = `
@keyframes cmb-pop { 0% { transform: translate(-50%, -50%) scale(.4); opacity: 0 } 15% { transform: translate(-50%, -50%) scale(1); opacity: 1 } 80% { opacity: 1 } 100% { transform: translate(-50%, -50%) scale(1.1); opacity: 0 } }
@keyframes cmb-subir { from { transform: translate(-50%, 0); opacity: 1 } to { transform: translate(-50%, -140%); opacity: 0 } }
@keyframes cmb-piscar { 0% { opacity: .9 } 100% { opacity: 0 } }
@keyframes cmb-anel { from { transform: translate(-50%, -50%) scale(.3); opacity: .9 } to { transform: translate(-50%, -50%) scale(2.2); opacity: 0 } }
@keyframes cmb-voar { from { left: var(--x0); top: var(--y0) } to { left: var(--x1); top: var(--y1) } }
@keyframes cmb-tremor { 0%,100% { transform: translateX(0) } 20% { transform: translateX(-4px) } 40% { transform: translateX(4px) } 60% { transform: translateX(-3px) } 80% { transform: translateX(3px) } }
.cmb-tremor { animation: cmb-tremor .45s ease-in-out }
@keyframes cmb-vez { 0%,100% { box-shadow: 0 0 0 0 rgba(212,175,55,.6) } 50% { box-shadow: 0 0 0 6px rgba(212,175,55,0) } }
.cmb-vez { animation: cmb-vez 1.8s ease-in-out infinite }
@media (prefers-reduced-motion: reduce) { .cmb-tremor, .cmb-efeito, .cmb-vez { animation: none !important } }
`;

/** Um efeito visual. Em modo reduzido vira só um marcador parado (sem animação). */
function EfeitoVisual({ e, combatentes, largCel, altCel, reduzido }: { e: Efeito; combatentes: readonly Combatente[]; largCel: number; altCel: number; reduzido: boolean }) {
  const cor = corDoDano(e.dano);
  const anim = (nome: string, ms: number) => (reduzido ? undefined : `${nome} ${ms}ms ease-out forwards`);
  const alvo = e.alvoId ? combatentes.find((c) => c.id === e.alvoId) : undefined;
  const centro = (p: Posicao, tam = 1) => ({ x: (p.col + tam / 2) * largCel, y: (p.row + tam / 2) * altCel });

  if (e.tipo === "area" && e.celulas) {
    return <>{e.celulas.map((k) => { const c = celula(k); return <div key={k} className="cmb-efeito pointer-events-none absolute" style={{ left: `${c.col * largCel}%`, top: `${c.row * altCel}%`, width: `${largCel}%`, height: `${altCel}%`, background: cor, opacity: reduzido ? 0.45 : undefined, animation: anim("cmb-piscar", 1500) }} />; })}</>;
  }
  if (e.tipo === "projetil" && e.de && e.para) {
    const a = centro(e.de);
    const b = centro(e.para);
    const vars = { "--x0": `${a.x}%`, "--y0": `${a.y}%`, "--x1": `${b.x}%`, "--y1": `${b.y}%` } as React.CSSProperties;
    return <div className="cmb-efeito pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ ...vars, background: cor, boxShadow: `0 0 8px ${cor}`, left: `${reduzido ? b.x : a.x}%`, top: `${reduzido ? b.y : a.y}%`, animation: anim("cmb-voar", 500) }} />;
  }
  const pos = alvo?.pos ?? e.para;
  if (!pos) return null;
  const c = centro(pos, alvo?.tam ?? 1);
  if (e.tipo === "sprite") {
    if (!urlImagemValida(e.imagem)) return null;
    const esc = Math.min(Math.max(e.escala ?? 1, 0.5), 6);
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={e.imagem} alt="" draggable={false} className="cmb-efeito pointer-events-none absolute object-contain" style={{ left: `${c.x}%`, top: `${c.y}%`, width: `${largCel * esc}%`, height: `${altCel * esc}%`, transform: "translate(-50%, -50%)", opacity: reduzido ? 0.9 : undefined, animation: anim("cmb-pop", 1700) }} />;
  }
  if (e.tipo === "cura") {
    return <div className="cmb-efeito pointer-events-none absolute h-6 w-6 rounded-full border-2" style={{ left: `${c.x}%`, top: `${c.y}%`, transform: "translate(-50%, -50%)", borderColor: cor, animation: anim("cmb-anel", 1200) }} />;
  }
  const cura = e.dano === "cura";
  return <div className="cmb-efeito pointer-events-none absolute font-display text-lg font-bold" style={{ left: `${c.x}%`, top: `${c.y}%`, color: cor, textShadow: "0 1px 3px #000", transform: "translate(-50%, 0)", animation: anim("cmb-subir", 1600) }}>{cura ? "+" : "−"}{e.valor ?? 0}</div>;
}
