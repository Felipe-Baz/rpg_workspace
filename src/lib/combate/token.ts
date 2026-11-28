// Imagem de token: pura (sem Firebase nem JSON), testada em token.test.ts.
// Duas origens: caminho do token gerado para um monstro do bestiário (`/tokens/monstros/<id>.webp`) ou uma imagem
// pequena enviada pelo jogador, guardada como data URL na ficha e copiada para o combatente.

/** Teto da imagem enviada (caracteres do data URL): cabe com folga no documento do combatente. */
export const MAX_TOKEN_DATA_URL = 60_000;

const RE_DATA = /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;
const RE_CAMINHO = /^\/tokens\/monstros\/[a-z0-9-]+\.webp$/;

/** Só aceita o que o app gera: data URL de imagem pequena ou token de monstro do próprio site. Nunca URL externa. */
export const urlTokenValida = (s: unknown): s is string =>
  typeof s === "string" && ((s.length <= MAX_TOKEN_DATA_URL && RE_DATA.test(s)) || RE_CAMINHO.test(s));

/** Caminho do token do monstro, se o índice gerado o tem. */
export const tokenDoMonstro = (monstroId: string | undefined, indice: Readonly<Record<string, string>>): string | undefined =>
  monstroId && indice[monstroId] ? `/tokens/monstros/${indice[monstroId]}` : undefined;

/** "Goblin 2" → "goblin": nome do combatente sem acento, sem a numeração que o app acrescenta e no formato do id do bestiário. */
export const idPeloNome = (nome: string): string =>
  nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+\d+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Imagem a desenhar para um combatente: a própria (jogador), a do monstro do bestiário (pelo `monstroId`) ou, num monstro
 * criado à mão sem `monstroId`, a do bestiário com o mesmo nome. `undefined` = mostrar as iniciais.
 */
export function imagemDoCombatente(c: { imagem?: string; monstroId?: string; nome?: string; uid?: string }, indice: Readonly<Record<string, string>>): string | undefined {
  if (urlTokenValida(c.imagem)) return c.imagem;
  const doBestiario = tokenDoMonstro(c.monstroId, indice);
  if (doBestiario || c.monstroId || c.uid || !c.nome) return doBestiario; // jogador ou monstro do bestiário sem imagem: iniciais
  return tokenDoMonstro(idPeloNome(c.nome), indice);
}
