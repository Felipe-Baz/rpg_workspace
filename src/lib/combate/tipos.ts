// Tipos do Tracking de combate (extensão nativa de D&D 5e). Puro: sem Firestore, para ser testado com `node --test`.
// Modelo em docs/planejamento/tracking-de-combate.md §4.

export type StatusCombate = "preparando" | "ativo" | "encerrado";
export type TipoCombatente = "jogador" | "monstro" | "npc" | "aliado" | "objeto";
/** O que o jogador vê da saúde de um combatente que não é dele (o PV exato fica só com o mestre). */
export type FaixaSaude = "ileso" | "ferido" | "grave" | "morrendo" | "derrotado";

import type { Paredes } from "./paredes";

export type Posicao = { col: number; row: number };
/** `desloc`: deslocamento da grade sobre a imagem, em fração de célula (0–1) para a direita e para baixo (calibração). */
export type GradeCombate = { colunas: number; linhas: number; desloc?: { x: number; y: number } };

export type FaseTrilha = "inicio" | "chefe" | "vitoria";
export type TrilhaConfig = { inicio?: string; chefe?: string; vitoria?: string; /** combatente cujo PV abaixo de 50% troca para a trilha do chefe */ chefeId?: string };

export type Combate = {
  id: string;
  status: StatusCombate;
  rodada: number;
  /** Combatente da vez (null enquanto está preparando). */
  turnoId: string | null;
  grade: GradeCombate;
  /** Mapa de fundo (cópia da imagem, para os jogadores não precisarem de acesso à coleção de mapas). Ausente = grade vazia. */
  mapa?: { mapaId: string; nome: string; imagem: string };
  /** Terreno difícil marcado pelo mestre: células "col,row" (cada célula entrada custa o dobro do movimento). */
  terreno?: string[];
  /** Paredes e portas nas arestas da grade (ver `paredes.ts`); só o mestre grava. Base para luz e visão. */
  paredes?: Paredes;
  /** Névoa de guerra ligada pelo mestre: os jogadores só veem o que o grupo enxerga (ver `visao.ts`) e o que já explorou. */
  nevoa?: boolean;
  /** Como contar diagonais na medição e no movimento (padrão: regra do livro). */
  regra?: "livro" | "5-10-5" | "euclidiana";
  /** Regras da casa deste combate (ver `automacao.ts`). */
  casa?: { criticoMaximo?: boolean; salvaguardaNaturais?: boolean; monstroAZero?: "derrotado" | "ocultar" };
  /** Preenchido ao encerrar: resumo do que aconteceu (consultável depois, em leitura). */
  /** Trilha sonora do combate (links de áudio escolhidos pelo mestre, por fase) e a fase tocando agora (sincronizada). */
  trilha?: TrilhaConfig;
  trilhaAtual?: { fase: FaseTrilha | null; em: number };
  resumo?: { rodadas: number; derrotados: string[]; danoCausado: number; danoSofrido: number; xp: number; texto: string; encerradoEm: number };
  criadoEm: number;
};

/** Parte pública do combatente: o que todos os jogadores da mesa podem ler. */
export type Combatente = {
  id: string;
  tipo: TipoCombatente;
  nome: string;
  /** Dono (jogador): a ficha dele é a fonte de PV, CA e condições. */
  uid?: string;
  /** Monstro do bestiário (catálogo `mm/monstros.json`) de onde veio; a ficha dele aparece para o mestre. */
  monstroId?: string;
  /** Rolada na tela do combate; null = ainda sem iniciativa. */
  iniciativa: number | null;
  /** Desempate (modificador de Destreza). */
  desempate: number;
  pos: Posicao | null;
  /** Células por lado (Miúdo a Médio = 1, Grande = 2…). `pos` é o canto superior esquerdo. */
  tam?: number;
  /** Deslocamento em metros (jogador: lido da ficha pelo mestre; monstro: do bestiário). */
  velocidade?: number;
  /** Metros já andados neste turno (zera quando o turno do combatente começa). */
  movUsado?: number;
  /** Movimento extra do turno (Correr soma o deslocamento). */
  movExtra?: number;
  /** Ação, ação bônus e reação gastas (a reação só reinicia no início do próprio turno). */
  economia?: { acao: boolean; bonus: boolean; reacao: boolean };
  /** Efeitos de turno ativos: correndo, desengajando, esquivando (acabam no início do próximo turno do combatente). */
  efeitos?: string[];
  /** Monstro: ações com recarga/uso por dia gastas (nome → vezes) e pontos de ação lendária gastos nesta rodada. */
  gastos?: Record<string, number>;
  lend?: number;
  condicoes: string[];
  faixa: FaixaSaude;
  /** false = oculto aos jogadores (as regras do Firestore negam a leitura). */
  visivel: boolean;
  /** Imagem do token: data URL pequena (jogador, copiada da ficha) ou token do bestiário. Ver `token.ts`; vazio = iniciais. */
  imagem?: string;
  derrotado: boolean;
  surpreso: boolean;
  cor?: string;
};

/** Parte só do mestre (combates/{id}/mestre/{combatenteId}): números exatos e notas. Jogadores nunca leem. */
export type SegredoCombatente = { id: string; pvAtual: number; pvMax: number; pvTemp: number; ca: number; notas: string };

export const GRADE_PADRAO: GradeCombate = { colunas: 20, linhas: 12 };
export const MAX_COMBATENTES = 40;

// ---------- Fase 4: ações, ataques e log ----------
export type EconomiaCombatente = { acao: boolean; bonus: boolean; reacao: boolean };

/**
 * Ataque de um jogador, do clique ao dano aplicado. O jogador não conhece a CA do alvo: ele só rola, e o mestre (cliente)
 * compara com a CA e responde. Fluxo: "ataque" → ("acertou" | "errou") → "dano" → "aplicada". "recusada" fecha em qualquer ponto.
 */
export type Proposta = {
  id: string;
  de: string;
  deUid: string;
  alvoId: string;
  ataque: string;
  bonus: number;
  /** d20 rolados (dois com vantagem ou desvantagem). */
  naturais: number[];
  modo: "v" | "d" | null;
  razoes: string[];
  /** Alvo paralisado/inconsciente a 1,5 m: acerto vira crítico. */
  critAuto: boolean;
  /** Ataque de magia: expressão do dano pronta para rolar (círculo e modificadores já somados) e o tipo. */
  danoExpr?: string;
  danoTipo?: string;
  status: "ataque" | "acertou" | "errou" | "dano" | "aplicada" | "recusada";
  critico?: boolean;
  dano?: { total: number; tipo: string };
  /** Texto para o jogador (sem revelar CA nem PV). */
  resultado?: string;
  em: number;
};

/** Registro do que aconteceu no combate (só o mestre lê). `antes` guarda o necessário para desfazer. */
export type Evento = {
  id: string;
  em: number;
  rodada: number;
  tipo: "ataque" | "dano" | "cura" | "condicao" | "oportunidade" | "info";
  texto: string;
  /** Dano ou cura efetivamente aplicados e de que lado (para o resumo ao encerrar). */
  valor?: number;
  contra?: "jogadores" | "inimigos";
  /** Tipo do dano aplicado (fogo, cortante…). */
  tipoDano?: string;
  /** Extensão que causou a ação (não recebe de volta o evento que ela mesma causou). */
  origem?: string;
  alvoId?: string;
  /** JSON do estado anterior: `{ k: "monstro", pvAtual, pvTemp, derrotado, faixa }` ou `{ k: "ficha", uid, patch }`. */
  antes?: string;
  desfeito?: boolean;
  /** Condição aplicada ou removida (para o replay e para gravar macros). */
  condicao?: string;
  ligar?: boolean;
};

// ---------- Fase 5: magias ----------
/**
 * Magia conjurada no combate (que não é uma jogada de ataque: essas usam `Proposta`). O jogador escolhe magia, círculo, área e
 * alvos e rola dano/cura uma vez; o mestre (cliente) resolve a salvaguarda de cada alvo, aplica metade/nada, cura e dano, e
 * registra. `alvos[].valor` = dardos ou cura destinados àquele alvo (a divisão feita pelo jogador).
 */
export type Conjuracao = {
  id: string;
  de: string;
  deUid: string;
  magia: string;
  magiaId?: string;
  circulo: number;
  tipo: "salvaguarda" | "auto" | "cura" | "manual";
  alvos: { id: string; valor?: number }[];
  /** Dano rolado (um item por tipo de dano). Magias por dardo: o total de todos os dardos. */
  danos: { total: number; tipo: string }[];
  dardos?: number;
  cura?: number;
  salvaguarda?: { atributo: string; cd: number; aoSucesso: "metade" | "nada" };
  /** Área escolhida no mapa (para criar a zona persistente quando a magia deixa uma). */
  area?: { forma: "esfera" | "cilindro" | "cubo" | "cone" | "linha"; metros: number; origem: Posicao; direcao?: Posicao };
  /** CD da magia na ficha do conjurador. */
  cd?: number;
  concentracao: boolean;
  /** Descrição curta do efeito para o mestre aplicar o que não é automático (condições). */
  nota?: string;
  status: "pendente" | "aplicada" | "recusada";
  resultado?: string;
  em: number;
};

// ---------- Fase 6: zonas e efeitos ----------
export type GatilhoZona = {
  /** Quando a zona age sobre uma criatura. */
  quando: ("entrar" | "comecar-turno")[];
  dano?: { dado: string; tipo: string };
  salvaguarda?: { atributo: string; aoSucesso: "metade" | "nada" };
  /** Texto para o mestre quando não há dano (condição a aplicar à mão). */
  aviso?: string;
};

/** Efeito persistente no mapa (Névoa, Teia, Muralha de Fogo, Espíritos Guardiões…), visível a todos. */
export type Zona = {
  id: string;
  nome: string;
  magiaId?: string;
  forma: "esfera" | "cilindro" | "cubo" | "cone" | "linha";
  metros: number;
  origem: Posicao;
  direcao?: Posicao;
  /** Quem criou (combatente); a concentração dele sustenta a zona. */
  donoId?: string;
  cor: string;
  tipo: "obscurece" | "silencio" | "perigo" | "terreno" | "outro";
  /** Cada célula entrada custa o dobro do movimento (entra no cálculo de alcance). */
  terrenoDificil: boolean;
  gatilho?: GatilhoZona;
  /** CD da magia (da ficha do conjurador). */
  cd?: number;
  texto: string;
  criadaRodada: number;
  /** A zona acaba ao começar esta rodada (ausente = até acabar a concentração ou o mestre remover). */
  expiraRodada?: number;
  concentracao: boolean;
  /** Aplica dano/condições sozinha ao disparar; senão avisa o mestre com um clique. */
  auto: boolean;
  criadaEm: number;
};

/** Efeito visual de um instante (sincronizado: cada cliente toca a partir do documento). */
export type Efeito = {
  id: string;
  em: number;
  tipo: "numero" | "projetil" | "area" | "cura" | "sprite";
  /** Efeito personalizado (`tipo: "sprite"`): imagem ou GIF (https) que aparece sobre o alvo ou a célula e some sozinho. */
  imagem?: string;
  /** Tamanho do sprite em células (padrão 1). */
  escala?: number;
  /** Tipo de dano ("fogo", "frio"…) ou "cura": define a cor. */
  dano: string;
  valor?: number;
  alvoId?: string;
  de?: Posicao;
  para?: Posicao;
  celulas?: string[];
};

/**
 * Janela de reação (`combates/{id}/reacoes/{rid}`): o mestre pergunta "alguém quer reagir?" (Escudo Arcano, Contrafeitiço,
 * Parada…) e cada jogador convocado responde. Usar gasta a reação dele (a economia). Só o mestre cria e fecha.
 */
export type Reacao = {
  id: string;
  texto: string;
  /** Jogadores convocados (uid). Vazio = todos os jogadores do combate. */
  uids: string[];
  status: "aberta" | "fechada";
  /** uid → o que respondeu. */
  respostas: Record<string, "usou" | "nao">;
  criadaEm: number;
};
