import { Ban, Eye, EyeOff, FlaskConical, Ghost, Hand, Heart, Link2, Moon, Mountain, Snowflake, Tag, TrendingDown, VolumeX, Zap, type LucideIcon } from "lucide-react";

/** Gravidade de uma condição, usada para agrupar e colorir os chips. */
export type Gravidade = "grave" | "media" | "leve" | "propria";

export const GRAVIDADE_CONDICAO: Record<string, Gravidade> = {
  atordoado: "grave", paralisado: "grave", petrificado: "grave", inconsciente: "grave", incapacitado: "grave",
  agarrado: "media", impedido: "media", caido: "media", cego: "media", surdo: "media", amedrontado: "media",
  envenenado: "leve", enfeiticado: "leve", invisivel: "leve",
};

export const ICONE_CONDICAO: Record<string, LucideIcon> = {
  atordoado: Zap, paralisado: Snowflake, petrificado: Mountain, inconsciente: Moon, incapacitado: Ban,
  agarrado: Hand, impedido: Link2, caido: TrendingDown, cego: EyeOff, surdo: VolumeX, amedrontado: Ghost,
  envenenado: FlaskConical, enfeiticado: Heart, invisivel: Eye,
};

export const iconeDaCondicao = (id: string): LucideIcon => ICONE_CONDICAO[id] ?? Tag;
export const gravidadeDaCondicao = (id: string): Gravidade => GRAVIDADE_CONDICAO[id] ?? "propria";

/** Classes (cor da borda/fundo/texto) do chip ativo, por gravidade. Vermelho = grave, âmbar = limitante, roxo = leve. */
export const CLASSE_ATIVA: Record<Gravidade, string> = {
  grave: "border-danger bg-danger/15 text-danger",
  media: "border-warn bg-warn/15 text-warn",
  leve: "border-accent bg-accent/15 text-accent-soft",
  propria: "border-warn bg-warn/15 text-warn",
};

export const ROTULO_GRAVIDADE: Record<Gravidade, string> = { grave: "Graves", media: "Limitantes", leve: "Leves", propria: "Próprias" };
