"use client";

import { useEffect, useRef, useState } from "react";
import { Swords } from "lucide-react";
import { useFichaEfetiva } from "@/lib/fichaPersonagem";
import { alcanceDoCombatente } from "@/lib/combate/alcance";
import { usePrefsCombate } from "../combate/prefs";
import { tocarSom } from "../combate/somCombate";
import { useEfeitosVisuais } from "../combate/useEfeitosVisuais";
import { atualizarCombatente, moverToken, useZonas, registrarEvento, useCombateAtivo, useConjuracoes, usePropostas, useReacoes } from "@/lib/combate/combates";
import { JanelaReacaoJogador } from "../combate/JanelaReacao";
import { ECONOMIA_NOVA, ameacasAoSair } from "@/lib/regras/dnd5e/acoes";
import AtaquesJogador from "../combate/AtaquesJogador";
import { AtalhosJogador } from "../combate/AtalhosCombate";
import { useTrilha } from "../combate/useTrilha";
import { useNevoa } from "../combate/useNevoa";
import { ATALHOS_JOGADOR, descreverMapa } from "@/lib/combate/acessibilidade";
import BauDoGrupo from "../combate/BauDoGrupo";
import Slot from "../shell/Slot";
import MagiasJogador, { type ConfigMira } from "../combate/MagiasJogador";
import { celulasDaArea, noAlcance, tokensNaArea } from "@/lib/regras/dnd5e/area";
import { METROS_POR_CELULA, cabeNaGrade, celulasOcupadas, chave, deslocamentoEmMetros, pegada } from "@/lib/regras/dnd5e/grade";
import { nativaLigadaVisivel } from "@/lib/extensoes/nativas";
import { ordenarIniciativa } from "@/lib/regras/dnd5e/turno";
import LayoutCombate from "../combate/LayoutCombate";
import MapaCombate from "../combate/MapaCombate";
import OrdemIniciativa from "../combate/OrdemIniciativa";
import { AcoesCombate, FichaCombate } from "../combate/PaineisJogador";
import { useMesaAtual } from "../shell/MesaContext";
import { useUidJogador } from "../shell/VisaoJogadorContext";
import { confirmar } from "../ui/Dialogos";
import { toast } from "../ui/Toasts";
import Titulo from "./Titulo";

const Aviso = ({ children }: { children: React.ReactNode }) => (
  <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted">{children}</p>
);

/** Visão do jogador no combate: mapa em cima e, ao redor, a ficha em modo combate, as ações e a ordem de iniciativa. */
export default function TelaCombateJogador() {
  const mesa = useMesaAtual();
  const { uid } = useUidJogador();
  const ligada = nativaLigadaVisivel(mesa, "tracking-de-combate", "jogador");
  const { combate, combatentes, carregado } = useCombateAtivo(mesa.id, false, ligada);
  const dados = useFichaEfetiva(mesa.id, uid, mesa.opcoesRegras, ligada && !!uid);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const propostas = usePropostas(mesa.id, combate?.id, uid, false);
  const conjuracoes = useConjuracoes(mesa.id, combate?.id, uid, false);
  const zonas = useZonas(mesa.id, combate?.id, ligada);
  const reacoes = useReacoes(mesa.id, combate?.id, ligada);
  const prefs = usePrefsCombate();
  const efeitosVisuais = useEfeitosVisuais(mesa.id, combate?.id, ligada, prefs.som);
  useTrilha(combate, prefs.musica);
  const nevoa = useNevoa(combate, combatentes, uid);
  // sinal sonoro quando a vez chega ao jogador
  const meuId = combatentes.find((c) => c.uid === uid)?.id;
  const ehMinhaVez = !!combate && combate.status === "ativo" && !!meuId && combate.turnoId === meuId;
  const vezAnterior = useRef(false);
  useEffect(() => { if (ehMinhaVez && !vezAnterior.current) tocarSom("vez", prefs.som); vezAnterior.current = ehMinhaVez; }, [ehMinhaVez, prefs.som]);
  // mira da magia: o cursor desenha a área; o toque a fixa (ponto para esfera/cubo/cilindro; direção para cone/linha)
  const [mira, setMira] = useState<ConfigMira | null>(null);
  const [passando, setPassando] = useState<{ col: number; row: number } | null>(null);
  const [alvoId, setAlvoId] = useState<string | null>(null);
  const [fixada, setFixada] = useState<{ col: number; row: number } | null>(null);

  if (!ligada) return <><Titulo titulo="Tracking de combate" texto="" /><Aviso>Extensão indisponível nesta mesa.</Aviso></>;
  if (!carregado) return <Aviso>Carregando o combate…</Aviso>;
  if (!combate) return <><Titulo titulo="Combate" texto="Quando o mestre iniciar um combate, esta tela abre sozinha." /><Aviso>Nenhum combate em andamento.</Aviso><div className="mt-4"><BauDoGrupo mesaId={mesa.id} habilitado /></div></>;

  // o jogador só lê combatentes visíveis (regra do Firestore); aqui também some da ordem o que o mapa já esconde (monstro a 0 PV na regra "some do mapa")
  const escondeDerrotados = combate.casa?.monstroAZero === "ocultar";
  const ordem = ordenarIniciativa(combatentes).filter((c) => !(escondeDerrotados && c.derrotado && c.tipo !== "jogador" && c.tipo !== "aliado")).filter((c) => !nevoa || c.tipo === "jogador" || c.tipo === "aliado" || nevoa.vistos.has(c.id)); // névoa: só entra na iniciativa quem o grupo já avistou
  const meu = combatentes.find((c) => c.uid === uid);
  const naVez = combatentes.find((c) => c.id === combate.turnoId);
  const naVezConhecido = !naVez || !nevoa || naVez.tipo === "jogador" || naVez.tipo === "aliado" || nevoa.vistos.has(naVez.id);
  const minhaVez = !!meu && combate.turnoId === meu.id;
  const nome = mesa.jogadores.find((j) => j.uid === uid)?.personagem || "";

  // movimento: o deslocamento vem da ficha (sempre atual); o jogador anda até o que resta no turno, pelo menor caminho
  const velocidade = dados.carregado ? deslocamentoEmMetros(dados.ficha.deslocamento) : meu?.velocidade ?? 0;
  const usado = meu?.movUsado ?? 0;
  const total = velocidade + (meu?.movExtra ?? 0); // Correr soma o deslocamento
  const restante = Math.max(0, total - usado);
  const economia = meu?.economia ?? ECONOMIA_NOVA;
  const efeitos = meu?.efeitos ?? [];
  const mudar = (patch: Parameters<typeof atualizarCombatente>[3]) => { if (meu) atualizarCombatente(mesa.id, combate!.id, meu.id, patch).catch(() => toast("Não foi possível atualizar.", "erro")); };
  const ponto = fixada ?? passando;
  const areaCelulas = (() => {
    if (!mira || !meu?.pos || !combate) return null;
    if (mira.origem === "ponto") return ponto ? celulasDaArea({ ...mira.area, origem: ponto }, combate.grade) : null;
    return celulasDaArea({ ...mira.area, origem: meu.pos, direcao: ponto ?? undefined }, combate.grade);
  })();
  const foraDoAlcance = !!mira && mira.origem === "ponto" && !!ponto && !!meu?.pos && !noAlcance(mira.alcance, meu.pos, meu.tam ?? 1, ponto, combate?.regra ?? "livro");
  const sugeridos = fixada && areaCelulas ? tokensNaArea(combatentes.filter((c) => !c.derrotado), areaCelulas, "qualquer") : [];
  const alvoSel = combatentes.find((c) => c.id === alvoId && c.id !== meu?.id) ?? null;
  /** Toque no próprio token: abre o movimento. Toque em outro (inimigo ou aliado): marca como alvo, sem fechar o movimento. */
  const escolher = (id: string | null) => {
    if (id === null || id === meu?.id) { setSelecionado(id); return; }
    setAlvoId((a) => (a === id ? null : id));
  };
  const preparando = combate.status === "preparando";
  const meuSelecionado = !!meu && selecionado === meu.id;
  const alcance = meuSelecionado && meu && !preparando && minhaVez ? alcanceDoCombatente(meu, combate, combatentes, restante, zonas) : null;
  async function moverMeu(c: typeof combatentes[number], pos: { col: number; row: number }) {
    const tam = c.tam ?? 1;
    if (!cabeNaGrade(pos, tam, combate!.grade)) return toast("O token não cabe aí.", "erro");
    const ocupadas = celulasOcupadas(combatentes.filter((x) => x.id !== c.id && !x.derrotado));
    if (pegada(pos, tam).some((x) => ocupadas.has(chave(x)))) return toast("Já há alguém nessa célula.", "erro");

    // 1) alcance: além do movimento restante, oferece Correr (gasta a ação e dobra o movimento do turno) se isso bastar
    let custo = preparando ? 0 : alcance?.get(chave(pos));
    let correr = false;
    if (custo === undefined) {
      const podeCorrer = !economia.acao && !efeitos.includes("correndo") && total > 0 && minhaVez;
      const comCorrida = podeCorrer ? alcanceDoCombatente(c, combate!, combatentes, restante + total, zonas).get(chave(pos)) : undefined;
      if (comCorrida !== undefined && await confirmar({ titulo: "Correr para chegar lá?", texto: `Esse destino passa do seu movimento restante. Correr usa sua ação e dá mais ${String(total).replace(".", ",")} m neste turno.`, confirmar: "Correr e mover" })) {
        correr = true;
        custo = comCorrida;
      } else {
        return toast(!minhaVez ? "Só dá para mover na sua vez." : restante <= 0 ? "Seu movimento acabou neste turno." : comCorrida !== undefined ? "Movimento cancelado." : "Fora do seu alcance de movimento (nem correndo).", "erro");
      }
    }

    // 2) sair do alcance de um hostil sem Desengajar provoca ataque de oportunidade: o jogador decide se aceita o risco
    const hostis = combatentes.filter((x) => x.id !== c.id && !x.derrotado && x.pos && (x.tipo === "monstro" || x.tipo === "npc")).map((x) => ({ id: x.id, pos: x.pos!, tam: x.tam }));
    if (c.pos && !efeitos.includes("desengajando") && !preparando) {
      const quem = ameacasAoSair(c.pos, pos, tam, hostis).map((id) => combatentes.find((x) => x.id === id)?.nome ?? "?");
      if (quem.length) {
        const dica = economia.acao || correr ? "" : " Para evitar, use Desengajar (em Ações) antes de mover.";
        if (!(await confirmar({ titulo: "Ataque de oportunidade", texto: `Sair do alcance de ${quem.join(", ")} provoca ataque de oportunidade.${dica} Mover mesmo assim?`, confirmar: "Mover mesmo assim" }))) return;
        registrarEvento(mesa.id, combate!.id, { rodada: combate!.rodada, tipo: "oportunidade", texto: `${c.nome} saiu do alcance de ${quem.join(", ")} sem Desengajar: ataque de oportunidade possível.`, alvoId: c.id }).catch(() => {});
      }
    }

    if (correr) mudar({ economia: { ...economia, acao: true }, efeitos: [...new Set([...efeitos, "correndo"])], movExtra: total });
    const gasto = preparando ? undefined : usado + custo * METROS_POR_CELULA;
    moverToken(mesa.id, combate!.id, c.id, pos, gasto).catch(() => toast("Não foi possível mover o token.", "erro"));
  }

  return (
    <>
    <AtalhosJogador meu={meu ?? null} selecionadoId={selecionado} aoSelecionar={escolher} mover={moverMeu} />
    <LayoutCombate
      abaInicial={minhaVez ? "acoes" : "ficha"}
      status={
        <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border px-4 py-3 ${minhaVez ? "border-gold bg-gold/10" : "border-border bg-card"}`}>
          <span className="flex items-center gap-2 font-display text-lg"><Swords size={18} className="text-gold" /> {combate.status === "preparando" ? "Preparando o combate" : `Rodada ${combate.rodada}`}</span>
          <span className="text-sm text-muted">
            {combate.status === "preparando" ? "O mestre está definindo a iniciativa. Posicione seu token." : minhaVez ? "É a sua vez!" : naVez ? (naVezConhecido ? `Vez de ${naVez.nome}` : "Vez de algo que você não vê") : ""}
          </span>
        </div>
      }
      mapa={
        <MapaCombate
          imagem={combate.mapa?.imagem}
          grade={combate.grade}
          combatentes={combatentes}
          turnoId={combate.turnoId}
          selecionadoId={selecionado}
          alvoId={alvoSel?.id ?? null}
          meuUid={uid}
          aoSelecionar={escolher}
          // o jogador move só o PRÓPRIO token, e só na própria vez (ou enquanto o combate se prepara)
          podeMover={(c) => c.uid === uid && !c.derrotado && (combate.status === "preparando" || combate.turnoId === c.id)}
          aoMover={moverMeu}
          terreno={new Set(combate.terreno ?? [])}
          muros={{ dados: combate.paredes }}
          nevoa={nevoa}
          zonas={zonas}
          ocultarDerrotados={combate.casa?.monstroAZero === "ocultar"}
          efeitos={efeitosVisuais}
          seguirPara={naVez?.pos ?? null}
          alcance={alcance}
          regra={combate.regra ?? "livro"}
          descricao={descreverMapa({ grade: combate.grade, combatentes, zonas, terreno: combate.terreno, turnoId: combate.turnoId, regra: combate.regra ?? "livro" })}
          atalhos={ATALHOS_JOGADOR}
          mira={mira ? { celulas: areaCelulas, fora: foraDoAlcance, aoPassar: (c) => { if (!fixada) setPassando(c); }, aoClicar: (c) => setFixada((f) => (f && f.col === c.col && f.row === c.row ? null : c)) } : undefined}
        />
      }
      ficha={<FichaCombate mesaId={mesa.id} uid={uid} nome={nome} opcoes={mesa.opcoesRegras} dados={dados} />}
      acoes={<>
          {meu && <JanelaReacaoJogador mesaId={mesa.id} combate={combate} meu={meu} uid={uid} reacoes={reacoes} />}
          <AcoesCombate dados={dados} minhaVez={minhaVez} economia={economia} efeitos={efeitos} movimento={total > 0 ? { usado, total } : undefined} aoMudar={mudar} />
          {meu && (
            <MagiasJogador
              mesaId={mesa.id} combate={combate} meu={meu} combatentes={combatentes} dados={dados} uid={uid} minhaVez={minhaVez && combate.status === "ativo"}
              selecionado={alvoSel} sugeridos={sugeridos} fixada={!!fixada} foraDoAlcance={foraDoAlcance}
              aoMirar={(c) => { setMira(c); setFixada(null); setPassando(null); }}
              aoLimparMira={() => { setFixada(null); setPassando(null); }}
              aoGastar={(t) => mudar({ economia: { ...economia, [t]: true } })}
              ultima={conjuracoes[0]}
              areaFixada={fixada && mira ? (mira.origem === "ponto" ? { origem: fixada } : meu.pos ? { origem: meu.pos, direcao: fixada } : null) : null}
            />
          )}
          {meu && <AtaquesJogador mesaId={mesa.id} combate={combate} meu={meu} combatentes={combatentes} alvo={alvoSel} dados={dados} uid={uid} minhaVez={minhaVez && combate.status === "ativo"} ultima={propostas[0]} aoGastarAcao={() => mudar({ economia: { ...economia, acao: true } })} />}
        </>}
      ordem={<><Slot nome="combate.jogador" /><OrdemIniciativa ordem={ordem} turnoId={combate.turnoId} rodada={combate.rodada} selecionadoId={alvoSel?.id ?? selecionado} meuUid={uid} aoSelecionar={escolher} /></>}
    />
    </>
  );
}
