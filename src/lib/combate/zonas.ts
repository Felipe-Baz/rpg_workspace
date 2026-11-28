// Zonas persistentes e cores dos efeitos. Puro (só tipos e geometria), testado em zonas.test.ts.
import { celulasDaArea, type FormaArea } from "../regras/dnd5e/area.ts";
import { chave, pegada, type Cel, type Dim } from "../regras/dnd5e/grade.ts";
import type { GatilhoZona, Zona } from "./tipos.ts";

// ---------- cores ----------
const CORES_DANO: Record<string, string> = {
  fogo: "#f97316", frio: "#67e8f9", "elétrico": "#facc15", trovejante: "#a78bfa", "ácido": "#84cc16", veneno: "#22c55e",
  "necrótico": "#a855f7", radiante: "#fde68a", "psíquico": "#ec4899", energia: "#60a5fa", cura: "#4ade80",
  cortante: "#e5e7eb", perfurante: "#e5e7eb", "concussão": "#d4d4d8",
};
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
/** Cor do efeito pelo tipo de dano (ou "cura"); neutra se desconhecido. */
export function corDoDano(tipo: string | undefined): string {
  const t = norm(tipo ?? "");
  const achado = Object.entries(CORES_DANO).find(([k]) => norm(k) === t);
  return achado?.[1] ?? "#e5e7eb";
}

// ---------- zonas conhecidas (magias do Livro do Jogador que deixam algo no mapa) ----------
export type ModeloZona = {
  nome: string;
  forma: FormaArea;
  metros: number;
  /** "conjurador": a área nasce no conjurador (Pessoal); "ponto": num ponto escolhido. */
  origem: "conjurador" | "ponto";
  tipo: Zona["tipo"];
  cor: string;
  terrenoDificil?: boolean;
  gatilho?: GatilhoZona;
  texto: string;
  /** Duração em rodadas (1 min = 10); ausente = até acabar a concentração. */
  rodadas?: number;
};

export const ZONAS_MAGIA: Record<string, ModeloZona> = {
  "nevoa-obscurecente": { nome: "Névoa Obscurecente", forma: "esfera", metros: 6, origem: "ponto", tipo: "obscurece", cor: "#9ca3af", texto: "Área muito obscurecida: criaturas nela estão às cegas para o que há além.", rodadas: 600 },
  teia: { nome: "Teia", forma: "cubo", metros: 6, origem: "ponto", tipo: "terreno", cor: "#e5e7eb", terrenoDificil: true, gatilho: { quando: ["entrar", "comecar-turno"], salvaguarda: { atributo: "des", aoSucesso: "nada" }, aviso: "Falhar na salvaguarda de Destreza deixa a criatura impedida." }, texto: "Terreno difícil; quem entra ou começa o turno nela faz salvaguarda de Destreza ou fica impedido.", rodadas: 600 },
  "muralha-de-fogo": { nome: "Muralha de Fogo", forma: "linha", metros: 18, origem: "ponto", tipo: "perigo", cor: "#f97316", gatilho: { quando: ["entrar", "comecar-turno"], dano: { dado: "5d8", tipo: "fogo" }, salvaguarda: { atributo: "des", aoSucesso: "metade" } }, texto: "Quem entra ou termina o turno junto à muralha sofre 5d8 de fogo (Des para metade).", rodadas: 10 },
  escuridao: { nome: "Escuridão", forma: "esfera", metros: 4.5, origem: "ponto", tipo: "obscurece", cor: "#111827", texto: "Escuridão mágica: nem visão no escuro enxerga nela.", rodadas: 100 },
  silencio: { nome: "Silêncio", forma: "esfera", metros: 6, origem: "ponto", tipo: "silencio", cor: "#93c5fd", texto: "Nenhum som é criado ou atravessa a área; não dá para conjurar magias com componente verbal.", rodadas: 100 },
  "espiritos-guardioes": { nome: "Espíritos Guardiões", forma: "esfera", metros: 4.5, origem: "conjurador", tipo: "perigo", cor: "#fde68a", terrenoDificil: true, gatilho: { quando: ["entrar", "comecar-turno"], dano: { dado: "3d8", tipo: "radiante" }, salvaguarda: { atributo: "sab", aoSucesso: "metade" } }, texto: "Inimigos tratam a área como terreno difícil e sofrem 3d8 ao entrar ou começar o turno nela (Sab para metade).", rodadas: 100 },
  "crescer-espinhos": { nome: "Crescer Espinhos", forma: "esfera", metros: 6, origem: "ponto", tipo: "terreno", cor: "#65a30d", terrenoDificil: true, gatilho: { quando: ["entrar"], dano: { dado: "2d4", tipo: "perfurante" } }, texto: "Terreno difícil; quem entra sofre 2d4 perfurante (por 1,5 m andados, aplique de novo à mão).", rodadas: 100 },
  "nevoa-fetida": { nome: "Névoa Fétida", forma: "esfera", metros: 6, origem: "ponto", tipo: "perigo", cor: "#a3a635", gatilho: { quando: ["entrar", "comecar-turno"], salvaguarda: { atributo: "con", aoSucesso: "nada" }, aviso: "Falhar na salvaguarda de Constituição: a criatura gasta a ação vomitando." }, texto: "Quem começa o turno nela faz salvaguarda de Constituição ou perde a ação.", rodadas: 100 },
  "nevoa-mortal": { nome: "Névoa Mortal", forma: "esfera", metros: 6, origem: "ponto", tipo: "perigo", cor: "#16a34a", gatilho: { quando: ["entrar", "comecar-turno"], dano: { dado: "5d8", tipo: "veneno" }, salvaguarda: { atributo: "con", aoSucesso: "metade" } }, texto: "Quem entra ou começa o turno nela sofre 5d8 de veneno (Con para metade).", rodadas: 100 },
  "nuvem-incendiaria": { nome: "Nuvem Incendiária", forma: "esfera", metros: 6, origem: "ponto", tipo: "perigo", cor: "#ea580c", gatilho: { quando: ["entrar", "comecar-turno"], dano: { dado: "10d8", tipo: "fogo" }, salvaguarda: { atributo: "des", aoSucesso: "metade" } }, texto: "Quem entra ou termina o turno nela sofre 10d8 de fogo (Des para metade).", rodadas: 10 },
  "muralha-de-espinhos": { nome: "Muralha de Espinhos", forma: "linha", metros: 18, origem: "ponto", tipo: "perigo", cor: "#4d7c0f", terrenoDificil: true, gatilho: { quando: ["entrar", "comecar-turno"], dano: { dado: "7d8", tipo: "perfurante" }, salvaguarda: { atributo: "des", aoSucesso: "metade" } }, texto: "Terreno difícil; quem entra ou começa o turno nela sofre 7d8 perfurante (Des para metade).", rodadas: 100 },
  nevasca: { nome: "Nevasca", forma: "cilindro", metros: 6, origem: "ponto", tipo: "obscurece", cor: "#bae6fd", terrenoDificil: true, texto: "Terreno difícil e muito obscurecido pelo gelo e pelo vento.", rodadas: 10 },
};

/** Forma e tamanho da área de uma magia de zona (útil quando o catálogo não traz `area`). */
export const areaDaZonaConhecida = (magiaId: string | undefined) => (magiaId && ZONAS_MAGIA[magiaId] ? { forma: ZONAS_MAGIA[magiaId].forma, metros: ZONAS_MAGIA[magiaId].metros, origem: ZONAS_MAGIA[magiaId].origem } : null);

/** Monta a zona a partir de uma magia conhecida e da área escolhida no mapa. */
export function zonaDaMagia(magiaId: string, o: { origem: Cel; direcao?: Cel; donoId?: string; cd?: number; rodada: number; concentracao: boolean }): Omit<Zona, "id" | "criadaEm"> | null {
  const m = ZONAS_MAGIA[magiaId];
  if (!m) return null;
  return {
    nome: m.nome, magiaId, forma: m.forma, metros: m.metros, origem: o.origem, ...(o.direcao ? { direcao: o.direcao } : {}),
    ...(o.donoId ? { donoId: o.donoId } : {}), cor: m.cor, tipo: m.tipo, terrenoDificil: !!m.terrenoDificil, ...(m.gatilho ? { gatilho: m.gatilho } : {}),
    ...(o.cd ? { cd: o.cd } : {}), texto: m.texto, criadaRodada: o.rodada, ...(m.rodadas ? { expiraRodada: o.rodada + m.rodadas } : {}), concentracao: o.concentracao, auto: false,
  };
}

// ---------- consultas ----------
export const celulasDaZona = (z: Pick<Zona, "forma" | "metros" | "origem" | "direcao">, grade: Dim) => celulasDaArea(z, grade);

/** A pegada do token toca alguma célula da zona? */
export function zonaContem(celulas: ReadonlySet<string>, pos: Cel | null | undefined, tam = 1): boolean {
  return !!pos && pegada(pos, tam).some((c) => celulas.has(chave(c)));
}

/** Zonas (ids) que contêm o token numa posição. */
export function zonasEm(zonas: readonly Zona[], grade: Dim, pos: Cel | null | undefined, tam = 1): string[] {
  return zonas.filter((z) => zonaContem(celulasDaZona(z, grade), pos, tam)).map((z) => z.id);
}

/** Zonas em que o token ENTROU ao se mover (estava fora e agora está dentro). */
export function zonasEntradas(zonas: readonly Zona[], grade: Dim, de: Cel | null | undefined, para: Cel | null | undefined, tam = 1): Zona[] {
  const antes = new Set(zonasEm(zonas, grade, de, tam));
  return zonas.filter((z) => !antes.has(z.id) && zonaContem(celulasDaZona(z, grade), para, tam));
}

/** A zona acaba ao começar `expiraRodada`. */
export const zonaExpirou = (z: Pick<Zona, "expiraRodada">, rodada: number) => z.expiraRodada !== undefined && rodada >= z.expiraRodada;

/** Células de terreno difícil: as marcadas pelo mestre mais as das zonas que o impõem. */
export function terrenoDificilTotal(terreno: readonly string[] | undefined, zonas: readonly Zona[], grade: Dim): Set<string> {
  const s = new Set(terreno ?? []);
  for (const z of zonas) if (z.terrenoDificil) for (const c of celulasDaZona(z, grade)) s.add(c);
  return s;
}
