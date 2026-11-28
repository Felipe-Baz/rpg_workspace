// Eventos do combate (Fase 8): detecção por DIFERENÇA entre dois instantâneos do combate. Alimenta as extensões criadas com IA
// (via o broker) e os gatilhos sem código do mestre. Puro e testado; só roda no cliente do mestre, com a mesa aberta.
import type { Combate, Combatente, Conjuracao, Evento, Zona } from "./tipos.ts";
import { celulasDaZona, zonaContem } from "./zonas.ts";

export type SnapshotCombate = {
  combate: Combate | null;
  combatentes: readonly Combatente[];
  zonas: readonly Zona[];
  /** Registro do mestre (recentes primeiro): dano e cura aplicados. */
  eventos: readonly Evento[];
  conjuracoes: readonly Conjuracao[];
};

export type EventoCombate = {
  evento:
    | "combate.iniciado" | "combate.encerrado" | "rodada.avancada" | "turno.iniciado" | "dano.aplicado" | "cura.aplicada"
    | "condicao.aplicada" | "condicao.removida" | "magia.conjurada" | "token.movido" | "combatente.derrotado" | "zona.criada" | "zona.entrou";
  dados: Record<string, unknown>;
  /** Extensão que causou o evento (não volta para ela: sem laço). */
  origemExtensao?: string;
};

const ref = (c: Pick<Combatente, "id" | "nome" | "tipo">) => ({ id: c.id, nome: c.nome, tipo: c.tipo });

/** Eventos que aconteceram entre `antes` e `depois`. `antes = null` é a primeira leitura (só serve de base). */
export function diffCombate(antes: SnapshotCombate | null, depois: SnapshotCombate): EventoCombate[] {
  if (!antes) return [];
  const out: EventoCombate[] = [];
  const a = antes.combate;
  const d = depois.combate;
  const mesmo = !!a && !!d && a.id === d.id;

  if (d && d.status === "ativo" && (!mesmo || a!.status !== "ativo")) out.push({ evento: "combate.iniciado", dados: { combate: d.id, rodada: d.rodada, combatentes: depois.combatentes.map(ref) } });
  if (a && a.status !== "encerrado" && (!d || !mesmo || d.status === "encerrado")) out.push({ evento: "combate.encerrado", dados: { combate: a.id, rodada: d && mesmo ? d.rodada : a.rodada } });

  if (mesmo && d) {
    if (d.status === "ativo" && a!.status === "ativo" && d.rodada > a!.rodada) out.push({ evento: "rodada.avancada", dados: { rodada: d.rodada } });
    if (d.status === "ativo" && d.turnoId && d.turnoId !== a!.turnoId) {
      const c = depois.combatentes.find((x) => x.id === d.turnoId);
      if (c) out.push({ evento: "turno.iniciado", dados: { combatente: ref(c), rodada: d.rodada } });
    }
  }

  const antesPor = new Map(antes.combatentes.map((c) => [c.id, c]));
  for (const c of depois.combatentes) {
    const p = antesPor.get(c.id);
    if (!p) continue;
    if (!p.derrotado && c.derrotado) out.push({ evento: "combatente.derrotado", dados: { combatente: ref(c) } });
    for (const x of c.condicoes) if (!p.condicoes.includes(x)) out.push({ evento: "condicao.aplicada", dados: { combatente: ref(c), condicao: x } });
    for (const x of p.condicoes) if (!c.condicoes.includes(x)) out.push({ evento: "condicao.removida", dados: { combatente: ref(c), condicao: x } });
    if (p.pos && c.pos && (p.pos.col !== c.pos.col || p.pos.row !== c.pos.row)) {
      out.push({ evento: "token.movido", dados: { combatente: ref(c), de: p.pos, para: c.pos } });
      if (depois.combate) for (const z of depois.zonas) {
        const celulas = celulasDaZona(z, depois.combate.grade);
        if (!zonaContem(celulas, p.pos, c.tam ?? 1) && zonaContem(celulas, c.pos, c.tam ?? 1)) out.push({ evento: "zona.entrou", dados: { combatente: ref(c), zona: { id: z.id, nome: z.nome } } });
      }
    }
  }

  const zonasAntes = new Set(antes.zonas.map((z) => z.id));
  for (const z of depois.zonas) if (!zonasAntes.has(z.id)) out.push({ evento: "zona.criada", dados: { zona: { id: z.id, nome: z.nome, forma: z.forma, metros: z.metros } } });

  const eventosAntes = new Set(antes.eventos.map((e) => e.id));
  for (const e of [...depois.eventos].reverse()) { // mais antigos primeiro
    if (eventosAntes.has(e.id) || e.desfeito) continue;
    const alvo = e.alvoId ? depois.combatentes.find((c) => c.id === e.alvoId) : undefined;
    if (e.tipo === "dano" && alvo) out.push({ evento: "dano.aplicado", dados: { alvo: ref(alvo), valor: e.valor ?? 0, ...(e.tipoDano ? { tipo: e.tipoDano } : {}) }, origemExtensao: e.origem });
    if (e.tipo === "cura" && alvo) out.push({ evento: "cura.aplicada", dados: { alvo: ref(alvo), valor: e.valor ?? 0 }, origemExtensao: e.origem });
  }

  const conjAntes = new Set(antes.conjuracoes.filter((c) => c.status !== "pendente").map((c) => c.id));
  for (const c of [...depois.conjuracoes].reverse()) {
    if (c.status !== "aplicada" || conjAntes.has(c.id)) continue;
    const conj = depois.combatentes.find((x) => x.id === c.de);
    out.push({ evento: "magia.conjurada", dados: { conjurador: conj ? ref(conj) : { id: c.de, nome: "?", tipo: "jogador" }, magia: c.magia, circulo: c.circulo, alvos: c.alvos.map((x) => x.id) } });
  }
  return out;
}

/** Exemplos de dados de cada evento (para o prompt da IA e a simulação no criador). */
export const EXEMPLO_COMBATE: Record<EventoCombate["evento"], Record<string, unknown>> = {
  "combate.iniciado": { combate: "c1", rodada: 1, combatentes: [{ id: "a", nome: "Lia", tipo: "jogador" }, { id: "b", nome: "Goblin 1", tipo: "monstro" }] },
  "combate.encerrado": { combate: "c1", rodada: 4 },
  "rodada.avancada": { rodada: 2 },
  "turno.iniciado": { combatente: { id: "b", nome: "Goblin 1", tipo: "monstro" }, rodada: 2 },
  "dano.aplicado": { alvo: { id: "b", nome: "Goblin 1", tipo: "monstro" }, valor: 7, tipo: "cortante" },
  "cura.aplicada": { alvo: { id: "a", nome: "Lia", tipo: "jogador" }, valor: 5 },
  "condicao.aplicada": { combatente: { id: "b", nome: "Goblin 1", tipo: "monstro" }, condicao: "amedrontado" },
  "condicao.removida": { combatente: { id: "b", nome: "Goblin 1", tipo: "monstro" }, condicao: "amedrontado" },
  "magia.conjurada": { conjurador: { id: "a", nome: "Lia", tipo: "jogador" }, magia: "Bola de Fogo", circulo: 3, alvos: ["b"] },
  "token.movido": { combatente: { id: "a", nome: "Lia", tipo: "jogador" }, de: { col: 2, row: 3 }, para: { col: 4, row: 3 } },
  "combatente.derrotado": { combatente: { id: "b", nome: "Goblin 1", tipo: "monstro" } },
  "zona.criada": { zona: { id: "z1", nome: "Névoa Obscurecente", forma: "esfera", metros: 6 } },
  "zona.entrou": { combatente: { id: "b", nome: "Goblin 1", tipo: "monstro" }, zona: { id: "z1", nome: "Muralha de Fogo" } },
};
