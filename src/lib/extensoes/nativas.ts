// Extensões nativas: módulos completos (código React + dados próprios) que o app entrega,
// mas que só aparecem nas mesas autorizadas. Usam os mesmos "encaixes" das extensões criadas com IA
// (sidebar, Diário do jogador…), então são o primeiro exemplo de extensão que muda outras telas.
import { ehDnd5e } from "../dnd5e.ts";
import { MESA_PADRAO } from "../marcas-const.ts";

export type IdNativa = "marcas-de-pacto" | "tracking-de-combate";

export type ExtensaoNativa = {
  id: IdNativa;
  titulo: string;
  /** Mesas onde a extensão existe (exclusiva). Fora delas ela não aparece em lugar nenhum. */
  mesas?: readonly string[];
  /** Alternativa a `mesas`: existe em qualquer mesa de um destes sistemas ("dnd5e"), mas só depois que o mestre a liga (`Mesa.extensoesNativas`). */
  sistemas?: readonly "dnd5e"[];
  /** Rota (relativa a /mesas/{id}) da tela principal. */
  rota: string;
};

export const NATIVAS: readonly ExtensaoNativa[] = [
  // "O Juramento de Cinzas": as Marcas pertencem somente a esta mesa.
  { id: "marcas-de-pacto", titulo: "Marcas de Pacto", mesas: [MESA_PADRAO], rota: "marcas" },
  // Opt-in por sistema: o mestre liga na criação da mesa ou em Extensões (docs/planejamento/tracking-de-combate.md).
  { id: "tracking-de-combate", titulo: "Tracking de combate", sistemas: ["dnd5e"], rota: "combate" },
];

export const nativasDaMesa = (mesaId: string): ExtensaoNativa[] => NATIVAS.filter((n) => n.mesas?.includes(mesaId));
export const nativaAtiva = (mesaId: string, id: IdNativa): boolean => nativasDaMesa(mesaId).some((n) => n.id === id);

/** Escolhas do mestre por mesa (mesas/{id}/extensoesNativas/{idNativa}). Sem registro = visível aos jogadores (como sempre foi); o mestre pode ocultar. */
export type ConfigNativas = Record<string, { visivelJogadores: boolean } | undefined>;

export type PapelNativa = "mestre" | "jogador";

/** O mestre sempre vê as nativas da mesa; o jogador vê, a menos que o mestre as tenha ocultado (`visivelJogadores: false`). */
export const nativaVisivel = (mesaId: string, id: IdNativa, papel: PapelNativa, config: ConfigNativas): boolean =>
  nativaAtiva(mesaId, id) && (papel === "mestre" || config[id]?.visivelJogadores !== false);

export const nativasVisiveis = (mesaId: string, papel: PapelNativa, config: ConfigNativas): ExtensaoNativa[] =>
  nativasDaMesa(mesaId).filter((n) => nativaVisivel(mesaId, n.id, papel, config));

// ---------- nativas opt-in por sistema (guardadas na própria mesa: `Mesa.extensoesNativas`) ----------

export type EstadoNativaMesa = { ativa: boolean; visivelJogadores?: boolean };
export type MesaNativas = { sistema: string; extensoesNativas?: Record<string, EstadoNativaMesa | undefined> };

/** A extensão pode existir nesta mesa? (o sistema confere; as exclusivas por mesa seguem `nativasDaMesa`). */
export function nativaElegivel(mesa: Pick<MesaNativas, "sistema">, id: IdNativa): boolean {
  const n = NATIVAS.find((x) => x.id === id);
  return !!n?.sistemas?.includes("dnd5e") && ehDnd5e(mesa.sistema);
}

/** Elegível e ligada pelo mestre. Desligar preserva os dados; só some das telas. */
export const nativaLigada = (mesa: MesaNativas, id: IdNativa): boolean => nativaElegivel(mesa, id) && mesa.extensoesNativas?.[id]?.ativa === true;

/** O mestre vê sempre que está ligada; o jogador só se o mestre não a ocultou (`visivelJogadores`, padrão: visível). */
export const nativaLigadaVisivel = (mesa: MesaNativas, id: IdNativa, papel: PapelNativa): boolean =>
  nativaLigada(mesa, id) && (papel === "mestre" || mesa.extensoesNativas?.[id]?.visivelJogadores !== false);

/** Itens opt-in desta mesa já ligados (para sidebar e Ctrl+K). */
export const nativasLigadas = (mesa: MesaNativas, papel: PapelNativa): ExtensaoNativa[] =>
  NATIVAS.filter((n) => n.sistemas && nativaLigadaVisivel(mesa, n.id, papel));
