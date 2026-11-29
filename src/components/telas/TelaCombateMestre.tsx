"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { prepararToken } from "@/lib/combate/prepararToken";
import { alcanceDoCombatente, movimentoRestante } from "@/lib/combate/alcance";
import { ECONOMIA_NOVA, ROTULO_EFEITO, ameacasAoSair, recarregar, reinicioDoTurno } from "@/lib/regras/dnd5e/acoes";
import { deslocamentoEmMetros, METROS_POR_CELULA, cabeNaGrade, celulasOcupadas, chave, pegada, tamanhoEmCelulas, type RegraDiagonal } from "@/lib/regras/dnd5e/grade";
import { ChevronLeft, ChevronRight, ClipboardList, Dices, EyeOff, Flag, ImagePlus, Pencil, Play, Plus, MoreVertical, Settings2, Skull, Swords, Trash2, X } from "lucide-react";
import { atualizarEstadoDaFicha } from "@/lib/fichaPersonagem";
import { adicionarCombatente, definirParede, registrarEvento, atualizarCombate, atualizarCombatente, atualizarSegredo, moverToken, removerCombatente, useCombateAtivo } from "@/lib/combate/combates";
import PrepararCombate from "../combate/PrepararCombate";
import FerramentasMuros, { tipoDaFerramenta, type FerramentaMuro } from "../combate/FerramentasMuros";
import { MAX_PAREDES, alternarPorta } from "@/lib/combate/paredes";
import { excluirEncontro, useEncontros } from "@/lib/combate/encontros";
import { MAX_COMBATENTES, type Combate, type Combatente, type TipoCombatente } from "@/lib/combate/tipos";
import { nativaLigada } from "@/lib/extensoes/nativas";
import { CONDICOES } from "@/lib/regras/dnd5e/combate";
import { alternarCondicaoDoMestre, curaDoMestre, danoDoMestre } from "@/lib/regras/dnd5e/grupo";
import { iniciativaDoMonstro, pvDoMonstro, type Monstro } from "@/lib/regras/dnd5e/monstros";
import { curaSimples, danoSimples, faixaDeSaude, ordenarIniciativa, primeiroTurno, proximoTurno, turnoAnterior } from "@/lib/regras/dnd5e/turno";
import LayoutCombate, { Cartao, Recolhivel } from "../combate/LayoutCombate";
import MapaCombate from "../combate/MapaCombate";
import OrdemIniciativa from "../combate/OrdemIniciativa";
import FichaDoMonstroCombate from "../combate/FichaDoMonstroCombate";
import ConjuracoesMestre from "../combate/ConjuracoesMestre";
import ZonasMestre, { type ModeloManual } from "../combate/ZonasMestre";
import AutomacaoMestre from "../combate/AutomacaoMestre";
import { AtalhosMestre } from "../combate/AtalhosCombate";
import ReplayCombate from "../combate/ReplayCombate";
import { useTrilha } from "../combate/useTrilha";
import { ATALHOS_MESTRE, descreverMapa } from "@/lib/combate/acessibilidade";
import BauDoGrupo from "../combate/BauDoGrupo";
import Slot from "../shell/Slot";
import EncerrarCombate from "../combate/EncerrarCombate";
import { CLASSE_ATIVA, ROTULO_GRAVIDADE, gravidadeDaCondicao, iconeDaCondicao } from "../combate/condicoesUi";
import { usePrefsCombate } from "../combate/prefs";
import { useEfeitosVisuais } from "../combate/useEfeitosVisuais";
import { celulasDaArea } from "@/lib/regras/dnd5e/area";
import { criarZona, useCombatesEncerrados, useReacoes, useZonas } from "@/lib/combate/combates";
import { JanelaReacaoMestre } from "../combate/JanelaReacao";
import PropostasMestre, { RegistroCombate } from "../combate/PropostasMestre";
import { useAplicador, type Aplicador } from "../combate/useAplicador";
import { useMonstros } from "../combate/useMonstros";
import BuscaMonstros from "../combate/BuscaMonstros";
import SincronizaJogador, { type InfoJogador } from "../combate/SincronizaJogador";
import { useMesaAtual } from "../shell/MesaContext";
import { confirmar } from "../ui/Dialogos";
import { toast } from "../ui/Toasts";
import Titulo, { campo } from "./Titulo";

const Aviso = ({ children }: { children: React.ReactNode }) => (
  <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted">{children}</p>
);
const botao = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm hover:border-accent-hover disabled:opacity-50";
const botaoPrimario = "inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-white hover:bg-accent-strong disabled:opacity-50";
/** Condições mais usadas em mesa; as demais ficam atrás de "ver todas" (as ativas aparecem sempre). */
const CONDICOES_COMUNS = ["caido", "envenenado", "atordoado", "agarrado", "incapacitado", "invisivel"];
const d20 = () => 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 20);
const erro = (m: string) => () => toast(m, "erro");

/** Mesa de controle do combate (mestre): iniciar, rolar iniciativa, passar turnos, mexer em PV e condições, mover tokens. */
export default function TelaCombateMestre() {
  const mesa = useMesaAtual();
  const ligada = nativaLigada(mesa, "tracking-de-combate");
  const { combate, combatentes, segredos, carregado } = useCombateAtivo(mesa.id, true, ligada);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [preparo, setPreparo] = useState<{ modo: "iniciar" | "planejar"; planoId?: string } | null>(null);
  const { encontros } = useEncontros(mesa.id, ligada);
  const [pintando, setPintando] = useState(false);
  const [muro, setMuro] = useState<FerramentaMuro | null>(null);
  const [infos, setInfos] = useState<Record<string, InfoJogador>>({});
  const informar = useCallback((uid: string, i: InfoJogador) => setInfos((x) => (x[uid]?.dados === i.dados && x[uid]?.linha === i.linha ? x : { ...x, [uid]: i })), []);
  const ordem = useMemo(() => ordenarIniciativa(combatentes), [combatentes]);
  const { lista: bestiario } = useMonstros(mesa.id);
  const porId = useMemo(() => new Map(bestiario.map((m) => [m.id, m])), [bestiario]);
  const aplicador = useAplicador(mesa.id, combate, segredos, infos, porId);
  const zonas = useZonas(mesa.id, combate?.id, ligada);
  const reacoes = useReacoes(mesa.id, combate?.id, ligada);
  const anteriores = useCombatesEncerrados(mesa.id, ligada);
  const [encerrando, setEncerrando] = useState(false);
  const prefs = usePrefsCombate();
  const efeitosVisuais = useEfeitosVisuais(mesa.id, combate?.id, ligada, prefs.som);
  useTrilha(combate, prefs.musica);
  const [verReplay, setVerReplay] = useState(false);
  // zona criada à mão: o modelo escolhido no formulário e o ponto (e, para cone/linha, a direção) clicado no mapa
  const [modeloZona, setModeloZona] = useState<ModeloManual | null>(null);
  const [origemZona, setOrigemZona] = useState<{ col: number; row: number } | null>(null);
  const [passandoZona, setPassandoZona] = useState<{ col: number; row: number } | null>(null);

  if (!ligada) return <><Titulo titulo="Tracking de combate" texto="" /><Aviso>Extensão desligada ou indisponível. Ligue-a em Extensões (só em mesas de D&D 5e).</Aviso></>;
  if (!carregado) return <Aviso>Carregando o combate…</Aviso>;

  if (!combate) {
    const quantos = mesa.jogadores.filter((j) => j.uid).length;
    return (
      <>
        <Titulo titulo="Combate" texto="Mapa, iniciativa, turnos, PV e condições em tempo real para a mesa toda." />
        {preparo && <PrepararCombate key={`${preparo.modo}:${preparo.planoId ?? ""}`} mesa={mesa} modo={preparo.modo} planoId={preparo.planoId} aoFechar={() => setPreparo(null)} aoCriado={() => setPreparo(null)} />}
        <Aviso>
          Nenhum combate em andamento.
          <span className="mt-4 flex justify-center">
            <span className="flex flex-wrap justify-center gap-2">
              <button className={botaoPrimario} onClick={() => setPreparo({ modo: "iniciar" })}>
                <Swords size={16} /> Iniciar combate
              </button>
              <button className={botao} onClick={() => setPreparo({ modo: "planejar" })}>
                <ClipboardList size={16} /> Planejar batalha
              </button>
            </span>
          </span>
          <span className="mt-2 block text-xs">{quantos ? `Você escolhe o mapa, os jogadores e os inimigos antes de começar.` : "Nenhum jogador assumiu um personagem ainda; você pode adicionar combatentes depois."}</span>
        </Aviso>
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
          <BauDoGrupo mesaId={mesa.id} habilitado jogadores={mesa.jogadores.filter((j) => j.uid).map((j) => ({ uid: j.uid!, nome: j.personagem || j.nome }))} />
          <Cartao titulo="Batalhas planejadas">
            {encontros.length === 0 ? <p className="text-sm text-muted">Nenhuma batalha planejada. Use &quot;Planejar batalha&quot; para deixar mapa, inimigos, posições e notas prontos antes da sessão.</p> : (
              <ul className="space-y-2">
                {encontros.map((e) => {
                  const qtd = e.plano ? e.plano.entradas.reduce((t, x) => t + x.qtd, 0) : e.itens.reduce((t, x) => t + x.qtd, 0);
                  return (
                    <li key={e.id} className="rounded-lg border border-border px-3 py-2 text-sm">
                      <p className="flex flex-wrap items-center gap-2"><strong className="min-w-0 flex-1 truncate">{e.nome}</strong><span className="text-xs text-muted">{qtd} inimigo(s){e.plano?.mapaId ? " · com mapa" : ""}</span></p>
                      {e.notas && <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs text-muted">{e.notas}</p>}
                      <span className="mt-2 flex flex-wrap gap-2">
                        <button className={botaoPrimario} onClick={() => setPreparo({ modo: "iniciar", planoId: e.id })}><Swords size={14} /> Iniciar</button>
                        <button className={botao} onClick={() => setPreparo({ modo: "planejar", planoId: e.id })}><Pencil size={14} /> Editar</button>
                        <button className={`${botao} text-danger`} aria-label={`Excluir batalha ${e.nome}`} onClick={async () => { if (await confirmar({ perigo: true, titulo: "Excluir batalha planejada", texto: `“${e.nome}” será apagada.`, confirmar: "Excluir" })) excluirEncontro(mesa.id, e.id).catch(erro("Não foi possível excluir.")); }}><Trash2 size={14} /></button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Cartao>
          <Cartao titulo="Combates anteriores">
            {anteriores.length === 0 ? <p className="text-sm text-muted">Nenhum combate encerrado ainda.</p> : (
              <ul className="space-y-2">
                {anteriores.map((c) => <CombateAnterior key={c.id} mesaId={mesa.id} c={c} />)}
              </ul>
            )}
          </Cartao>
        </div>
      </>
    );
  }

  const cid = combate.id;
  const sel = combatentes.find((c) => c.id === selecionado) ?? null;
  const naVez = combatentes.find((c) => c.id === combate.turnoId);
  const preparando = combate.status === "preparando";
  const inimigos = combatentes.filter((c) => c.tipo === "monstro");
  const fimDeCombate = inimigos.length > 0 && inimigos.every((c) => c.derrotado);
  const nomeDe = (c: Combatente) => mesa.jogadores.find((j) => j.uid === c.uid)?.personagem || c.nome;

  function rolarFaltantes() {
    for (const c of combatentes) {
      if (c.iniciativa !== null) continue;
      const bonus = c.uid ? infos[c.uid]?.bonusIniciativa ?? 0 : c.desempate;
      atualizarCombatente(mesa.id, cid, c.id, { iniciativa: d20() + bonus }).catch(erro("Falha ao gravar a iniciativa."));
    }
  }
  function comecar() {
    const t = primeiroTurno(ordem);
    if (!t.turnoId) return toast("Defina a iniciativa de pelo menos um combatente.", "erro");
    atualizarCombate(mesa.id, cid, { status: "ativo", rodada: t.rodada, turnoId: t.turnoId }).catch(erro("Não foi possível começar."));
    iniciarTurnoDe(t.turnoId);
  }
  /** Começa o turno de alguém: economia, efeitos e movimento zeram; o monstro tenta recarregar as ações e recupera as lendárias. */
  function iniciarTurnoDe(id: string) {
    const prox = combatentes.find((x) => x.id === id);
    if (!prox) return;
    let extra: { gastos?: Record<string, number>; lend?: number } = {};
    const m = prox.monstroId ? porId.get(prox.monstroId) : undefined;
    if (m) {
      extra = { lend: 0 };
      if (prox.gastos) {
        const r = recarregar(prox.gastos, m.acoes);
        extra.gastos = r.gastos;
        for (const x of r.recarregadas) registrarEvento(mesa.id, cid, { rodada: combate!.rodada, tipo: "info", texto: `${prox.nome} recarregou ${x.nome} (d6 ${x.dado}).` }).catch(() => {});
      }
    }
    atualizarCombatente(mesa.id, cid, id, { ...reinicioDoTurno(), ...extra }).catch(() => {});
  }
  const passar = (volta: boolean) => {
    const t = (volta ? turnoAnterior : proximoTurno)(ordem, { turnoId: combate.turnoId, rodada: combate.rodada });
    atualizarCombate(mesa.id, cid, t).catch(erro("Não foi possível passar o turno."));
    if (t.turnoId) iniciarTurnoDe(t.turnoId);
  };

  // ---- mapa: terreno difícil, alcance de movimento e movimentação do mestre ----
  const terreno = new Set(combate.terreno ?? []);
  const regra = combate.regra ?? "livro";
  const alcance = sel && !pintando && sel.velocidade ? alcanceDoCombatente(sel, combate, combatentes, movimentoRestante(sel), zonas) : null;
  function alternarTerreno(c: { col: number; row: number }) {
    const k = chave(c);
    const novo = terreno.has(k) ? [...terreno].filter((x) => x !== k) : [...terreno, k];
    atualizarCombate(mesa.id, cid, { terreno: novo }).catch(erro("Não foi possível marcar o terreno."));
  }
  /** O mestre move qualquer token para qualquer célula livre; no turno do próprio combatente e dentro do alcance, o custo é descontado. */
  const direcional = modeloZona?.forma === "cone" || modeloZona?.forma === "linha";
  const celulasZonaNova = (() => {
    if (!modeloZona || !passandoZona) return null;
    if (direcional && !origemZona) return null;
    const origem = direcional ? origemZona! : passandoZona;
    return celulasDaArea({ forma: modeloZona.forma, metros: modeloZona.metros, origem, direcao: direcional ? passandoZona : undefined }, combate.grade);
  })();
  function fixarZona(c: { col: number; row: number }) {
    if (!modeloZona) return;
    if (direcional && !origemZona) return setOrigemZona(c);
    const { rodadas, ...resto } = modeloZona;
    criarZona(mesa.id, cid, { ...resto, origem: direcional ? origemZona! : c, ...(direcional ? { direcao: c } : {}), criadaRodada: combate!.rodada, ...(rodadas ? { expiraRodada: combate!.rodada + rodadas } : {}), concentracao: false, auto: false })
      .then(() => toast(`${modeloZona.nome} criada.`)).catch(erro("Não foi possível criar a zona."));
    setModeloZona(null); setOrigemZona(null); setPassandoZona(null);
  }
  /** Paredes e portas: cada aresta pintada grava só o próprio campo (arrastar não atropela). */
  function editarMuro(aresta: string) {
    if (!muro) return;
    const novo = tipoDaFerramenta(muro);
    const atual = combate!.paredes ?? {};
    if (novo === null ? !(aresta in atual) : atual[aresta] === novo) return;
    if (novo !== null && !(aresta in atual) && Object.keys(atual).length >= MAX_PAREDES) return toast(`No máximo ${MAX_PAREDES} paredes e portas.`, "erro");
    definirParede(mesa.id, cid, aresta, novo).catch(erro("Não foi possível gravar a parede."));
  }
  function alternarPortaMuro(aresta: string) {
    const t = combate!.paredes?.[aresta];
    if (t) definirParede(mesa.id, cid, aresta, alternarPorta(t)).catch(erro("Não foi possível mexer na porta."));
  }
  const gradeAtual = combate.grade;
  const turnoAtual = combate.turnoId;
  function moverMestre(c: Combatente, pos: { col: number; row: number }) {
    const tam = c.tam ?? 1;
    if (!cabeNaGrade(pos, tam, gradeAtual)) return toast("O token não cabe aí.", "erro");
    const ocupadas = celulasOcupadas(combatentes.filter((x) => x.id !== c.id && !x.derrotado));
    if (pegada(pos, tam).some((x) => ocupadas.has(chave(x)))) return toast("Já há alguém nessa célula.", "erro");
    if (c.pos && combate!.status === "ativo" && !(c.efeitos ?? []).includes("desengajando")) {
      const ladoJ = c.tipo === "jogador" || c.tipo === "aliado";
      const hostis = combatentes.filter((x) => x.id !== c.id && !x.derrotado && x.pos && (x.tipo === "jogador" || x.tipo === "aliado") !== ladoJ && x.tipo !== "objeto").map((x) => ({ id: x.id, pos: x.pos!, tam: x.tam }));
      const quem = ameacasAoSair(c.pos, pos, tam, hostis).map((id) => combatentes.find((x) => x.id === id)?.nome ?? "?");
      if (quem.length) {
        toast(`${c.nome} saiu do alcance de ${quem.join(", ")}: ataque de oportunidade possível.`, "info");
        registrarEvento(mesa.id, cid, { rodada: combate!.rodada, tipo: "oportunidade", texto: `${c.nome} saiu do alcance de ${quem.join(", ")} sem Desengajar: ataque de oportunidade possível.`, alvoId: c.id }).catch(() => {});
      }
    }
    const custo = c.id === turnoAtual ? alcance?.get(chave(pos)) : undefined;
    const antes = c.pos;
    const movAntes = c.movUsado ?? 0;
    moverToken(mesa.id, cid, c.id, pos, custo !== undefined ? movAntes + custo * METROS_POR_CELULA : undefined)
      .then(() => { if (antes) toast(`${c.nome} movido.`, "info", { rotulo: "Desfazer", aoClicar: () => { moverToken(mesa.id, cid, c.id, antes, custo !== undefined ? movAntes : undefined).catch(erro("Não foi possível desfazer.")); } }); })
      .catch(erro("Não foi possível mover o token."));
  }
  const encerrar = () => setEncerrando(true);

  return (
    <>
      {encerrando && <EncerrarCombate mesa={mesa} combate={combate} combatentes={combatentes} zonas={zonas} porId={porId} aoFechar={() => setEncerrando(false)} aoConcluido={() => { setEncerrando(false); setSelecionado(null); }} />}
      <AtalhosMestre ativo={combate.status === "ativo"} passar={passar} ordem={ordem} selecionado={sel} aoSelecionar={setSelecionado} mover={moverMestre} />
      {combatentes.filter((c) => c.tipo === "jogador" && c.uid).map((c) => (
        <SincronizaJogador key={c.id} mesaId={mesa.id} combateId={cid} combatente={c} nome={nomeDe(c)} opcoes={mesa.opcoesRegras} aoInformar={informar} />
      ))}
      <LayoutCombate
        abaInicial="acoes"
        status={
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3">
            <span className="flex items-center gap-2 font-display text-lg"><Swords size={18} className="text-gold" /> {preparando ? "Preparando" : `Rodada ${combate.rodada}`}</span>
            {fimDeCombate && !preparando && <span role="status" className="rounded-full border border-ok/50 bg-ok/10 px-3 py-0.5 text-xs text-ok">Todos os inimigos foram derrotados. Encerrar?</span>}
            {naVez && <span className="min-w-0 break-words text-sm text-muted">Vez de <strong className="text-foreground">{naVez.nome}</strong></span>}
            <span className="flex flex-wrap gap-2 sm:ml-auto">
              {preparando ? (
                <button className={botaoPrimario} onClick={comecar}><Play size={15} /> Começar combate</button>
              ) : (
                <>
                  <button className={botao} onClick={() => passar(true)} aria-label="Turno anterior"><ChevronLeft size={15} /></button>
                  <button className={botaoPrimario} onClick={() => passar(false)}>Próximo turno <ChevronRight size={15} /></button>
                </>
              )}
              <button className={botao} onClick={() => { prefs.setAvancado(!prefs.avancado); prefs.setDicaAvancado(true); }} aria-pressed={prefs.avancado} title="Mostra automações, zonas, replay e configurações da mesa"><Settings2 size={15} /> Modo avançado</button>
              <button className={botao} onClick={encerrar}><Flag size={15} /> Encerrar</button>
            </span>
          </div>
        }
        mapa={
          <>
          {!prefs.avancado && !prefs.dicaAvancado && (
            <p role="note" className="mb-2 flex items-center gap-2 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs">
              <span className="flex-1">Dica: ative o <strong>Modo avançado</strong> quando quiser macros, gatilhos, zonas, replay e configurações da mesa.</span>
              <button className="text-muted hover:text-foreground" onClick={() => prefs.setDicaAvancado(true)} aria-label="Dispensar dica"><X size={14} /></button>
            </p>
          )}
          <MapaCombate
            imagem={combate.mapa?.imagem}
            grade={combate.grade}
            combatentes={combatentes}
            turnoId={combate.turnoId}
            selecionadoId={selecionado}
            aoSelecionar={setSelecionado}
            podeMover={() => true}
            aoMover={moverMestre}
            terreno={terreno}
            zonas={zonas}
            ocultarDerrotados={combate.casa?.monstroAZero === "ocultar"}
            efeitos={efeitosVisuais}
            seguirPara={naVez?.pos ?? null}
            descricao={descreverMapa({ grade: combate.grade, combatentes, zonas, terreno, turnoId: combate.turnoId, regra })}
            atalhos={ATALHOS_MESTRE}
            mira={modeloZona ? { celulas: celulasZonaNova, aoPassar: (c) => setPassandoZona(c), aoClicar: fixarZona } : undefined}
            alcance={alcance}
            regra={regra}
            pintando={pintando}
            aoAlternarTerreno={alternarTerreno}
            muros={{ dados: combate.paredes, editando: !!muro, aoEditar: editarMuro, aoAlternarPorta: alternarPortaMuro }}
            ferramentas={
              <>
                <button type="button" onClick={() => { setPintando(!pintando); setMuro(null); }} aria-pressed={pintando} className={`rounded-md border px-2.5 py-1.5 ${pintando ? "border-warn bg-warn/15 text-warn" : "border-border hover:border-accent-hover"}`}>Terreno difícil</button>
                <FerramentasMuros valor={muro} aoMudar={(f) => { setMuro(f); if (f) setPintando(false); }} />
                <button type="button" onClick={() => atualizarCombate(mesa.id, cid, { nevoa: !combate.nevoa }).catch(erro("Falha ao gravar."))} aria-pressed={!!combate.nevoa} title="Névoa de guerra: os jogadores só veem o que o grupo enxerga (as paredes bloqueiam a visão) e o que já exploraram. Você continua vendo tudo." className={`rounded-md border px-2.5 py-1.5 ${combate.nevoa ? "border-accent bg-accent/15 text-accent-soft" : "border-border hover:border-accent-hover"}`}>Névoa de guerra</button>
              </>
            }
            maisFerramentas={
              <>
                <select value={regra} onChange={(e) => atualizarCombate(mesa.id, cid, { regra: e.target.value as RegraDiagonal }).catch(erro("Falha ao gravar."))} aria-label="Regra de diagonais" className="rounded-md border border-border bg-background px-2 py-1.5">
                  <option value="livro">Diagonais: regra do livro</option><option value="5-10-5">Diagonais: 5-10-5</option><option value="euclidiana">Diagonais: reais</option>
                </select>
              </>
            }
          />
          </>
        }
        ficha={sel ? <DetalheCombatente key={sel.id} mesaId={mesa.id} cid={cid} combate={combate} combatentes={combatentes} aplicador={aplicador} c={sel} segredo={segredos[sel.id]} info={sel.uid ? infos[sel.uid] : undefined} aoRemover={() => setSelecionado(null)} /> : <Cartao titulo="Combatente"><p className="text-sm text-muted">Toque num token ou na lista para ver PV, condições e ações dele.</p></Cartao>}
        acoes={
          <>
            {preparando && (
              <Cartao titulo="Iniciativa" acao={<button className={botao} onClick={rolarFaltantes}><Dices size={14} /> Rolar quem falta</button>}>
                <ul className="space-y-1.5">
                  {ordem.map((c) => (
                    <li key={c.id} className="flex items-center gap-2 text-sm">
                      <span className="min-w-0 flex-1 truncate">{c.nome}</span>
                      <input type="number" inputMode="numeric" aria-label={`Iniciativa de ${c.nome}`} value={c.iniciativa ?? ""} placeholder="–" onChange={(e) => atualizarCombatente(mesa.id, cid, c.id, { iniciativa: e.target.value === "" ? null : Math.trunc(Number(e.target.value)) }).catch(erro("Falha ao gravar."))} className={`${campo} w-20 text-center`} />
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-muted">Jogadores rolam com o bônus da ficha; monstros usam o bônus informado ao adicionar. Você pode digitar qualquer valor.</p>
              </Cartao>
            )}
            <JanelaReacaoMestre mesaId={mesa.id} combate={combate} combatentes={combatentes} reacoes={reacoes} />
            <PropostasMestre mesaId={mesa.id} combate={combate} combatentes={combatentes} aplicador={aplicador} />
            <ConjuracoesMestre mesaId={mesa.id} combate={combate} combatentes={combatentes} aplicador={aplicador} infos={infos} porId={porId} />
            <RegistroCombate mesaId={mesa.id} combate={combate} aplicador={aplicador} />
            <AdicionarCombatente mesaId={mesa.id} cid={cid} combatentes={combatentes} grade={combate.grade} />
            <Slot nome="combate.painel" />
            {/* sempre montado: gatilhos, trilha e zonas continuam valendo com o modo avançado desligado; só o painel some */}
            <div hidden={!prefs.avancado} className="space-y-3">
            <Cartao titulo="Replay" acao={<button className={botao} aria-pressed={verReplay} onClick={() => setVerReplay((v) => !v)}>{verReplay ? "Fechar" : "Abrir"}</button>}>
              {verReplay ? <ReplayCombate mesaId={mesa.id} cid={cid} titulo="Replay deste combate" /> : <p className="text-sm text-muted">Linha do tempo navegável do que já aconteceu e resumo para exportar.</p>}
            </Cartao>
            <AutomacaoMestre mesa={mesa} combate={combate} combatentes={combatentes} segredos={segredos} aplicador={aplicador} selecionadoId={selecionado} porId={porId} monstros={bestiario} />
            </div>
            <ZonasMestre ocultarLista={!prefs.avancado} mesaId={mesa.id} combate={combate} combatentes={combatentes} zonas={zonas} infos={infos} aplicador={aplicador} aoPreparar={(m) => { setModeloZona(m); setOrigemZona(null); toast("Passe o cursor no mapa e toque para posicionar a zona.", "info"); }} />
          </>
        }
        ordem={
          <>
            <OrdemIniciativa ordem={ordem} turnoId={combate.turnoId} rodada={combate.rodada} selecionadoId={selecionado} segredos={segredos} aoSelecionar={setSelecionado} />
            <BauDoGrupo mesaId={mesa.id} habilitado ocultarSeVazio jogadores={mesa.jogadores.filter((j) => j.uid).map((j) => ({ uid: j.uid!, nome: j.personagem || j.nome }))} />
          </>
        }
      />
    </>
  );
}

/** Combate encerrado: resumo e, sob demanda, o replay do registro. */
function CombateAnterior({ mesaId, c }: { mesaId: string; c: Combate }) {
  const [aberto, setAberto] = useState(false);
  return (
    <li className="rounded-lg border border-border px-3 py-2 text-sm">
      <p className="flex items-center justify-between gap-2 text-xs text-muted">{new Date(c.resumo?.encerradoEm ?? c.criadoEm).toLocaleString("pt-BR")}<button className={botao} aria-pressed={aberto} onClick={() => setAberto((v) => !v)}>{aberto ? "Fechar replay" : "Replay"}</button></p>
      <p className="whitespace-pre-line">{c.resumo?.texto ?? "Encerrado sem resumo."}</p>
      {aberto && <div className="mt-2"><ReplayCombate mesaId={mesaId} cid={c.id} titulo="Replay do combate" /></div>}
    </li>
  );
}

function AdicionarCombatente({ mesaId, cid, combatentes, grade }: { mesaId: string; cid: string; combatentes: Combatente[]; grade: { colunas: number; linhas: number } }) {
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<TipoCombatente>("monstro");
  const [pv, setPv] = useState("");
  const [ca, setCa] = useState("");
  const [bonus, setBonus] = useState("");
  const [qtd, setQtd] = useState("1");

  const { lista, carregado } = useMonstros(mesaId);
  async function adicionarDoBestiario(m: Monstro) {
    if (combatentes.length >= MAX_COMBATENTES) return toast(`No máximo ${MAX_COMBATENTES} combatentes.`, "erro");
    try {
      await adicionarCombatente(mesaId, cid, { tipo: "monstro", nome: m.nome, monstroId: m.id, iniciativa: null, desempate: iniciativaDoMonstro(m), tam: tamanhoEmCelulas(m.tamanho), velocidade: deslocamentoEmMetros(m.deslocamento), segredo: { pvAtual: pvDoMonstro(m, "media"), pvMax: pvDoMonstro(m, "media"), ca: m.ca } }, celulasOcupadas(combatentes), grade);
      toast(`${m.nome} entrou no combate.`);
    } catch { toast("Não foi possível adicionar.", "erro"); }
  }

  async function adicionar(e: React.FormEvent) {
    e.preventDefault();
    const n = Math.min(10, Math.max(1, Math.trunc(Number(qtd)) || 1));
    const pvMax = Math.max(0, Math.trunc(Number(pv)) || 0);
    if (combatentes.length + n > MAX_COMBATENTES) return toast(`No máximo ${MAX_COMBATENTES} combatentes (há ${combatentes.length}).`, "erro");
    const ocupadas = celulasOcupadas(combatentes);
    try {
      for (let i = 0; i < n; i++) {
        const novo = { tipo, nome: n > 1 ? `${nome.trim()} ${i + 1}` : nome.trim(), iniciativa: null, desempate: Math.trunc(Number(bonus)) || 0, segredo: { pvAtual: pvMax, pvMax, ca: Math.trunc(Number(ca)) || 10 } };
        const pos = await adicionarCombatente(mesaId, cid, novo, ocupadas, grade);
        ocupadas.add(chave(pos));
      }
      setNome("");
    } catch { toast("Não foi possível adicionar.", "erro"); }
  }

  return (
    <Cartao titulo="Adicionar combatente">
      <form onSubmit={adicionar} className="grid grid-cols-2 gap-2 text-sm">
        <input value={nome} onChange={(e) => setNome(e.target.value)} required placeholder="Nome (ex.: Goblin)" aria-label="Nome" className={`${campo} col-span-2`} />
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoCombatente)} aria-label="Tipo" className={campo}>
          <option value="monstro">Monstro</option><option value="npc">NPC</option><option value="aliado">Aliado</option><option value="objeto">Objeto</option>
        </select>
        <input type="number" min={1} max={10} value={qtd} onChange={(e) => setQtd(e.target.value)} aria-label="Quantidade" placeholder="Qtd." className={campo} />
        <input type="number" min={0} value={pv} onChange={(e) => setPv(e.target.value)} aria-label="PV máximo" placeholder="PV" className={campo} />
        <input type="number" min={0} value={ca} onChange={(e) => setCa(e.target.value)} aria-label="Classe de armadura" placeholder="CA" className={campo} />
        <input type="number" value={bonus} onChange={(e) => setBonus(e.target.value)} aria-label="Bônus de iniciativa" placeholder="Bônus de iniciativa" className={`${campo} col-span-2`} />
        <button className={`${botaoPrimario} col-span-2`}><Plus size={15} /> Adicionar</button>
      </form>
      <details className="mt-3 rounded-lg border border-border p-2">
        <summary className="cursor-pointer text-sm">Do bestiário</summary>
        <div className="mt-2"><BuscaMonstros lista={lista} carregado={carregado} aoEscolher={adicionarDoBestiario} acaoRotulo="Adicionar" altura="max-h-56" /></div>
      </details>
    </Cartao>
  );
}

function DetalheCombatente({ mesaId, cid, combate, combatentes, aplicador, c, segredo, info, aoRemover }: { mesaId: string; cid: string; combate: Combate; combatentes: Combatente[]; aplicador: Aplicador; c: Combatente; segredo?: { pvAtual: number; pvMax: number; pvTemp: number; ca: number; notas: string }; info?: InfoJogador; aoRemover: () => void }) {
  const [valor, setValor] = useState("");
  const [livre, setLivre] = useState("");
  const [anotacao, setAnotacao] = useState("");
  const [todasCondicoes, setTodasCondicoes] = useState(false);
  const jogador = !!c.uid;
  const linha = info?.linha;
  const pv = jogador ? linha?.pv : segredo?.pvAtual;
  const pvMax = jogador ? linha?.pvMax : segredo?.pvMax;
  const condicoes = jogador ? linha?.condicoes ?? [] : c.condicoes;
  const n = Math.max(0, Math.trunc(Number(valor)) || 0);

  async function dano(cura: boolean) {
    if (!n) return;
    try {
      if (jogador && info) {
        const { ficha, base, calc } = info.dados;
        const r = cura ? curaDoMestre(ficha, n, base) : danoDoMestre(ficha, calc, { valor: n }, base);
        await atualizarEstadoDaFicha(mesaId, c.uid!, r.patch);
        toast(r.texto[0] ?? "Aplicado.");
      } else if (segredo) {
        const novo = cura ? curaSimples(segredo, n) : danoSimples(segredo, n);
        await atualizarSegredo(mesaId, cid, c.id, novo);
        const pvNovo = novo.pvAtual;
        await atualizarCombatente(mesaId, cid, c.id, { faixa: faixaDeSaude(pvNovo, segredo.pvMax), derrotado: segredo.pvMax > 0 && pvNovo <= 0 });
      }
      setValor("");
      await registrarEvento(mesaId, cid, { rodada: combate.rodada, tipo: cura ? "cura" : "dano", valor: n, contra: c.tipo === "jogador" || c.tipo === "aliado" ? "jogadores" : "inimigos", alvoId: c.id, texto: `Mestre → ${c.nome}: ${cura ? "+" : "−"}${n} PV` });
    } catch { toast("Não foi possível aplicar.", "erro"); }
  }

  async function alternarCondicao(id: string) {
    try {
      if (jogador && info) await atualizarEstadoDaFicha(mesaId, c.uid!, alternarCondicaoDoMestre(info.dados.ficha, id));
      else await atualizarCombatente(mesaId, cid, c.id, { condicoes: c.condicoes.includes(id) ? c.condicoes.filter((x) => x !== id) : [...c.condicoes, id] });
      const ligar = !condicoes.includes(id);
      await registrarEvento(mesaId, cid, { rodada: combate.rodada, tipo: "condicao", alvoId: c.id, condicao: id, ligar, contra: c.tipo === "jogador" || c.tipo === "aliado" ? "jogadores" : "inimigos", texto: `${c.nome}: ${ligar ? "ganhou" : "perdeu"} ${id}` });
    } catch { toast("Não foi possível alterar a condição.", "erro"); }
  }

  async function remover() {
    if (!(await confirmar({ perigo: true, titulo: "Remover do combate", texto: `${c.nome} sai do combate (a ficha do jogador não é afetada).`, confirmar: "Remover" }))) return;
    await removerCombatente(mesaId, cid, c.id).catch(erro("Não foi possível remover."));
    aoRemover();
  }

  const mudar = (patch: Partial<Combatente>) => atualizarCombatente(mesaId, cid, c.id, patch).catch(erro("Falha ao gravar."));

  const arquivoToken = useRef<HTMLInputElement>(null);
  /** Token do monstro/NPC: o mestre troca a imagem do bestiário por uma própria (só deste combatente) ou volta à original. */
  async function trocarToken(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast("Escolha um arquivo de imagem.", "erro");
    try { await mudar({ imagem: await prepararToken(f) }); toast("Token atualizado."); } catch { toast("Não foi possível usar essa imagem.", "erro"); }
  }

  const naVez = combate.turnoId === c.id;
  const economia = c.economia ?? ECONOMIA_NOVA;
  const alternarEconomia = (k: "acao" | "bonus" | "reacao") => mudar({ economia: { ...economia, [k]: !economia[k] } });
  const visiveis = CONDICOES.filter((k) => todasCondicoes || CONDICOES_COMUNS.includes(k.id) || condicoes.includes(k.id));
  const proprias = condicoes.filter((x) => !CONDICOES.some((k) => k.id === x));
  const chip = (id: string, nome: string, resumo?: string) => {
    const g = gravidadeDaCondicao(id);
    const Icone = iconeDaCondicao(id);
    const ativa = condicoes.includes(id);
    return (
      <button key={id} onClick={() => alternarCondicao(id)} aria-pressed={ativa} title={resumo ?? "Condição personalizada: toque para remover"} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs ${ativa ? CLASSE_ATIVA[g] : "border-border text-muted hover:text-foreground"}`}>
        <Icone size={12} aria-hidden /> {nome}{g === "propria" ? " ×" : ""}
      </button>
    );
  };

  return (
    <>
      <div className={`min-w-0 rounded-2xl border bg-card p-3 sm:p-4 ${naVez ? "border-gold ring-1 ring-gold" : "border-border"}`}>
        {/* Cabeçalho: nome, "vez" e menu de ações raras */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="flex min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-gold">
            <span className="truncate">{c.nome}</span>
            {naVez && <span className="shrink-0 rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold tracking-normal text-background">NA VEZ</span>}
            {c.derrotado && <span className="shrink-0 rounded-full border border-danger/50 px-2 py-0.5 text-[10px] tracking-normal text-danger">derrotado</span>}
            {!c.visivel && <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[10px] tracking-normal text-muted">oculto</span>}
          </h2>
          <details className="relative">
            <summary aria-label="Mais ações do combatente" className="cursor-pointer list-none rounded-md border border-border p-1 text-muted hover:text-foreground"><MoreVertical size={15} /></summary>
            <div className="absolute right-0 z-10 mt-1 flex w-52 flex-col gap-1 rounded-xl border border-border bg-card p-2 text-sm shadow-2xl">
              <button className={botao} aria-pressed={!c.visivel} onClick={() => mudar({ visivel: !c.visivel })}><EyeOff size={14} /> {c.visivel ? "Ocultar dos jogadores" : "Revelar aos jogadores"}</button>
              <button className={botao} aria-pressed={c.derrotado} onClick={() => mudar({ derrotado: !c.derrotado })}><Skull size={14} /> {c.derrotado ? "Reerguer" : "Marcar derrotado"}</button>
              <button className={botao} aria-pressed={c.surpreso} onClick={() => mudar({ surpreso: !c.surpreso })}>{c.surpreso ? "Não está surpreso" : "Surpreso"}</button>
              {c.tipo !== "jogador" && (
                <>
                  <button className={botao} onClick={() => arquivoToken.current?.click()}><ImagePlus size={14} /> Trocar token</button>
                  {c.imagem && <button className={botao} onClick={() => { void mudar({ imagem: "" }); toast("Token original restaurado."); }}>Restaurar token</button>}
                  <input ref={arquivoToken} type="file" accept="image/*" className="hidden" onChange={(e) => { void trocarToken(e.target.files?.[0]); e.target.value = ""; }} />
                </>
              )}
              <button className={`${botao} border-danger/50 text-danger`} onClick={remover}><Trash2 size={14} /> Remover do combate</button>
            </div>
          </details>
        </div>

        {/* Zona 1: status vital */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-border bg-card-2 px-2 py-2"><p className="text-[10px] uppercase text-muted">PV</p><p className="font-display text-xl">{pv ?? "–"}<span className="text-sm text-muted">/{pvMax ?? "–"}</span></p></div>
          <div className="rounded-xl border border-border bg-card-2 px-2 py-2"><p className="text-[10px] uppercase text-muted">CA</p><p className="font-display text-xl">{(jogador ? linha?.ca : segredo?.ca) ?? "–"}</p></div>
          <div className="rounded-xl border border-border bg-card-2 px-2 py-2"><p className="text-[10px] uppercase text-muted">Iniciativa</p><p className="font-display text-xl">{c.iniciativa ?? "–"}</p></div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <input type="number" min={0} inputMode="numeric" value={valor} onChange={(e) => setValor(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") dano(false); }} aria-label="Valor de dano ou cura" placeholder="Valor" className={`${campo} w-24`} />
          <button className={`${botao} border-danger/50 text-danger`} disabled={!n || (jogador && !info)} onClick={() => dano(false)}>Dano</button>
          <button className={`${botao} border-ok/50 text-ok`} disabled={!n || (jogador && !info)} onClick={() => dano(true)}>Cura</button>
        </div>
        {jogador && <p className="mt-2 text-xs text-muted">Aplicado na ficha do jogador, com resistências e PV temporários do livro.</p>}

        {/* Zona 3: ações da vez (toque para marcar como gasta) */}
        <div className="mt-4 border-t border-border pt-3">
          <p className="mb-1.5 text-[10px] uppercase tracking-wider text-muted">Ações da vez</p>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(["acao", "bonus", "reacao"] as const).map((k) => (
              <button key={k} onClick={() => alternarEconomia(k)} aria-pressed={economia[k]} title={economia[k] ? "Gasta: toque para devolver" : "Disponível: toque para marcar como gasta"} className={`rounded-full border px-2.5 py-0.5 ${economia[k] ? "border-border text-muted line-through" : "border-ok/50 text-ok"}`}>{k === "acao" ? "Ação" : k === "bonus" ? "Bônus" : "Reação"}</button>
            ))}
            {(c.efeitos ?? []).map((e) => <span key={e} className="rounded-full border border-accent/50 px-2 py-0.5 text-accent-soft">{ROTULO_EFEITO[e] ?? e}</span>)}
            {c.movUsado ? <span className="rounded-full border border-border px-2 py-0.5 text-muted">andou {String(c.movUsado).replace(".", ",")} m</span> : null}
          </div>
        </div>
      </div>

      {c.monstroId && (
        <details className="rounded-2xl border border-border bg-card p-3" open>
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-[0.2em] text-gold">Ficha do monstro</summary>
          <div className="mt-3"><FichaDoMonstroCombate mesaId={mesaId} combate={combate} c={c} combatentes={combatentes} aplicador={aplicador} /></div>
        </details>
      )}

      {/* Zona 2: condições, agrupadas por gravidade */}
      <Cartao titulo="Condições">
        <div className="space-y-2">
          {proprias.length > 0 && <div className="flex flex-wrap gap-1.5">{proprias.map((x) => chip(x, x))}</div>}
          {(["grave", "media", "leve"] as const).map((g) => {
            const lista = visiveis.filter((k) => gravidadeDaCondicao(k.id) === g);
            return lista.length ? (
              <div key={g}>
                <p className="mb-1 text-[10px] uppercase tracking-wider text-muted">{ROTULO_GRAVIDADE[g]}</p>
                <div className="flex flex-wrap gap-1.5">{lista.map((k) => chip(k.id, k.nome, k.resumo))}</div>
              </div>
            ) : null;
          })}
          <button onClick={() => setTodasCondicoes((v) => !v)} aria-expanded={todasCondicoes} className="rounded-full border border-dashed border-border px-2.5 py-0.5 text-xs text-muted hover:text-foreground">{todasCondicoes ? "mostrar menos" : "ver todas as condições"}</button>
        </div>
        <details className="mt-3 rounded-lg border border-border p-2">
          <summary className="cursor-pointer text-xs text-muted">Condição própria</summary>
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const t = livre.trim().toLowerCase(); if (t) { void alternarCondicao(t); setLivre(""); } }}>
            <input value={livre} onChange={(e) => setLivre(e.target.value)} placeholder="Ex.: abençoado pelo deus-sol" aria-label="Condição personalizada" className={campo} />
            <button className={botao}>Aplicar</button>
          </form>
        </details>
      </Cartao>

      <Recolhivel titulo="Anotações">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const t = anotacao.trim(); if (!t) return; registrarEvento(mesaId, cid, { rodada: combate.rodada, tipo: "info", alvoId: c.id, texto: `${c.nome}: ${t}` }).then(() => setAnotacao("")).catch(erro("Não foi possível anotar.")); }}>
          <input value={anotacao} onChange={(e) => setAnotacao(e.target.value)} placeholder="Anotar no registro (ação livre, regra da casa…)" aria-label="Anotação no registro" className={campo} />
          <button className={botao}>Anotar</button>
        </form>
        {!jogador && segredo && (
          <textarea defaultValue={segredo.notas} onBlur={(e) => { if (e.target.value !== segredo.notas) atualizarSegredo(mesaId, cid, c.id, { notas: e.target.value }).catch(erro("Falha ao gravar.")); }} rows={3} placeholder="Notas do mestre (jogadores não veem)" aria-label="Notas do mestre" className={`${campo} mt-3`} />
        )}
      </Recolhivel>
    </>
  );
}
