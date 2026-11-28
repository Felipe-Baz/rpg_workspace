"use client";

import { useEffect, useState } from "react";
import { Crosshair, Dices, Sparkles, X } from "lucide-react";
import { cdMagia, circulosDisponiveis, expressaoParaRolar, testeAtaqueMagia, totalFixo, type Magia } from "@/lib/dnd5e";
import { areaDaZonaConhecida } from "@/lib/combate/zonas";
import { criarConjuracao, criarProposta } from "@/lib/combate/combates";
import { gastarEspacoEConcentrar } from "@/lib/combate/conjurar";
import type { Combate, Combatente, Conjuracao } from "@/lib/combate/tipos";
import { modoDoAtaque } from "@/lib/regras/dnd5e/acoes";
import { alcanceDaMagia, ehForma, origemDaArea, type AlcanceMagia, type AreaMagia, type OrigemArea } from "@/lib/regras/dnd5e/area";
import { modoDaJogada } from "@/lib/regras/dnd5e/combate";
import { planoDeConjuracao } from "@/lib/regras/dnd5e/conjuracao";
import { distanciaEntrePegadas, METROS_POR_CELULA } from "@/lib/regras/dnd5e/grade";
import { carregarMagias, type MagiaCat } from "@/lib/regras/dnd5e/magias";
import { aoSucessoDaMagia, conferirDivisao, repartir } from "@/lib/regras/dnd5e/magiaCombate";
import { useRolagem } from "../dados/RolagemProvider";
import { toast } from "../ui/Toasts";
import { Cartao } from "./LayoutCombate";
import type { DadosFicha } from "./PaineisJogador";

export type ConfigMira = { area: AreaMagia; origem: OrigemArea; alcance: AlcanceMagia };
const LADO_JOGADORES = new Set<Combatente["tipo"]>(["jogador", "aliado"]);

/**
 * Magias do jogador no combate. Escolhe a magia e o círculo (gasta o espaço e ajusta a concentração na própria ficha), mira a
 * área no mapa, confere os alvos, rola dano/cura uma vez e divide entre os alvos. O mestre resolve as salvaguardas e aplica.
 * Ataques de magia seguem o fluxo de ataque (o jogador não vê a CA). Magias sem mecânica no catálogo: resolução manual.
 */
export default function MagiasJogador({ mesaId, combate, meu, combatentes, dados, uid, minhaVez, selecionado, sugeridos, fixada, foraDoAlcance, aoMirar, aoLimparMira, aoGastar, ultima, areaFixada }: {
  mesaId: string;
  combate: Combate;
  meu: Combatente;
  combatentes: Combatente[];
  dados: DadosFicha;
  uid: string;
  minhaVez: boolean;
  /** Token tocado no mapa (para "adicionar o selecionado"). */
  selecionado: Combatente | null;
  /** Tokens dentro da área já fixada no mapa. */
  sugeridos: string[];
  fixada: boolean;
  foraDoAlcance: boolean;
  aoMirar: (c: ConfigMira | null) => void;
  aoLimparMira: () => void;
  /** Gasta ação (ou ação bônus). */
  aoGastar: (tipo: "acao" | "bonus") => void;
  ultima?: Conjuracao;
  /** Onde a área foi fixada no mapa (origem e, para cone/linha, a direção). */
  areaFixada: { origem: { col: number; row: number }; direcao?: { col: number; row: number } } | null;
}) {
  const { rolar, rolando } = useRolagem();
  const { ficha, calc } = dados;
  const [catalogo, setCatalogo] = useState<MagiaCat[]>([]);
  useEffect(() => { let vivo = true; carregarMagias().then((l) => vivo && setCatalogo(l)).catch(() => {}); return () => { vivo = false; }; }, []);

  const [magiaId, setMagiaId] = useState("");
  const [circulo, setCirculo] = useState(0);
  const [manual, setManual] = useState<string[] | null>(null); // alvos escolhidos à mão; `null` = os da área fixada no mapa
  const [rolado, setRolado] = useState<{ danos: { total: number; tipo: string }[]; cura?: number } | null>(null);
  const [editados, setEditados] = useState<Record<string, number> | null>(null); // divisão ajustada à mão; `null` = automática
  const [maisUm, setMaisUm] = useState(false); // outro raio da mesma magia: não gasta espaço
  const [enviando, setEnviando] = useState(false);

  const magia: Magia | undefined = ficha.magias.find((m) => m.id === magiaId);
  const cat = magia?.catalogoId ? catalogo.find((c) => c.id === magia.catalogoId) : undefined;
  const mec = cat?.mecanica;
  const circulos = magia ? circulosDisponiveis(ficha, magia.nivel) : [];
  const circuloEf = magia && magia.nivel === 0 ? 0 : circulo;
  const plano = magia ? planoDeConjuracao(ficha, magia, cat, circuloEf) : null;
  const aoSucesso = aoSucessoDaMagia(cat?.descricao ?? "", !!plano?.danos.length);
  const tipo: Conjuracao["tipo"] | "ataque" = !plano ? "manual" : plano.ataque ? "ataque" : plano.salvaguarda ? "salvaguarda" : plano.cura ? "cura" : plano.danos.length ? "auto" : "manual";
  const dardos = plano?.dardos;
  const vivos = combatentes.filter((c) => !c.derrotado && c.pos);
  const alcance = cat ? alcanceDaMagia(cat.alcance) : null;
  const areaMagia = mec?.area ?? areaDaZonaConhecida(cat?.id);
  const criaZona = !!areaDaZonaConhecida(cat?.id);

  function escolher(id: string) {
    const m = ficha.magias.find((x) => x.id === id);
    setMagiaId(id); setRolado(null); setEditados(null); setManual(null); setMaisUm(false); aoLimparMira();
    if (!m) return aoMirar(null);
    setCirculo(m.nivel === 0 ? 0 : circulosDisponiveis(ficha, m.nivel)[0] ?? m.nivel);
    const c = catalogo.find((x) => x.id === m.catalogoId);
    const a = c?.mecanica?.area ?? areaDaZonaConhecida(c?.id);
    const origemZona = areaDaZonaConhecida(c?.id)?.origem;
    aoMirar(a && ehForma(a.forma) ? { area: { forma: a.forma, metros: a.metros }, origem: origemZona ?? origemDaArea(a.forma, c!.alcance), alcance: origemZona === "conjurador" ? { tipo: "pessoal", metros: 0 } : alcanceDaMagia(c!.alcance) } : null);
  }
  function cancelar() { setMagiaId(""); setRolado(null); setManual(null); setEditados(null); aoMirar(null); aoLimparMira(); }

  // os alvos vêm da área fixada no mapa até o jogador mexer nas caixas; uma área nova recomeça a escolha
  const chaveSug = sugeridos.join("|");
  const [vistaSug, setVistaSug] = useState(chaveSug);
  if (vistaSug !== chaveSug) { setVistaSug(chaveSug); setManual(null); setRolado(null); setEditados(null); }
  const alvos = manual ?? (fixada ? sugeridos : []);
  const alternar = (id: string) => { setManual(alvos.includes(id) ? alvos.filter((x) => x !== id) : [...alvos, id]); setRolado(null); setEditados(null); };

  // divisão do total entre os alvos (cura ou dardos): automática até o jogador ajustar
  const totalDividivel = tipo === "cura" ? rolado?.cura ?? 0 : dardos ?? 0;
  const dividir = (tipo === "cura" && !!rolado?.cura) || (!!dardos && tipo !== "ataque");
  const padrao = repartir(totalDividivel, alvos.length);
  const valores: Record<string, number> = editados ?? Object.fromEntries(alvos.map((id, i) => [id, padrao[i]]));
  const partes = alvos.map((id) => valores[id] ?? 0);
  const divisao = conferirDivisao(totalDividivel, partes);

  async function rolarTudo() {
    if (!plano || !magia) return;
    const nome = ficha.nome || "Personagem";
    const danos: { total: number; tipo: string }[] = [];
    for (let i = 0; i < plano.danos.length; i++) {
      const d = plano.danos[i];
      const r = await rolar(expressaoParaRolar(d.dado, d.partes), `${nome}: ${d.titulo}`);
      if (!r) return toast("Não foi possível rolar.", "erro");
      danos.push({ total: r.total, tipo: mec?.danos?.[i]?.tipo ?? "" });
    }
    let cura: number | undefined;
    if (plano.cura) {
      const r = await rolar(expressaoParaRolar(plano.cura.dado, plano.cura.partes), `${nome}: ${plano.cura.titulo}`);
      if (!r) return toast("Não foi possível rolar.", "erro");
      cura = r.total;
    }
    setEditados(null);
    setRolado({ danos, cura });
  }

  const tempoBonus = /b[oô]nus/i.test(cat?.tempo ?? magia?.tempo ?? "");
  const precisaAlvo = tipo !== "manual" && !(alcance?.tipo === "pessoal" && !areaMagia);
  const pronto = !!magia && minhaVez && !enviando && (!precisaAlvo || alvos.length > 0) && (!criaZona || fixada) && !(fixada && foraDoAlcance)
    && (tipo === "manual" || tipo === "ataque" || (tipo === "cura" ? !!rolado?.cura && divisao.ok : tipo === "salvaguarda" && !plano?.danos.length ? true : !!rolado && (!dardos || divisao.ok)));

  async function gastar(): Promise<boolean> {
    if (!magia) return false;
    if (maisUm) return true;
    const r = await gastarEspacoEConcentrar(mesaId, uid, magia.id, circuloEf);
    if (!r.ok) { toast(r.motivo, "erro"); return false; }
    if (r.encerrou) toast(`A concentração em ${r.encerrou} terminou.`, "info");
    return true;
  }

  async function conjurar() {
    if (!magia || !plano) return;
    setEnviando(true);
    try {
      if (tipo === "ataque") {
        const alvo = selecionado && selecionado.id !== meu.id ? selecionado : null;
        if (!alvo || !alvo.pos || !meu.pos) return toast("Toque no token do alvo no mapa para atacar.", "erro");
        if (!(await gastar())) return;
        const dist = distanciaEntrePegadas(meu.pos, meu.tam ?? 1, alvo.pos, alvo.tam ?? 1, combate.regra ?? "livro");
        const distancia = mec?.ataque !== "corpo";
        const ficha1 = modoDaJogada({ ...ficha, armaduraSemProf: calc?.armaduraSemProf }, { tipo: "ataque", corpo: !distancia, atributo: "int" });
        const hostilAdj = combatentes.some((c) => c.id !== meu.id && !c.derrotado && c.pos && LADO_JOGADORES.has(c.tipo) !== LADO_JOGADORES.has(meu.tipo) && distanciaEntrePegadas(meu.pos!, meu.tam ?? 1, c.pos, c.tam ?? 1, combate.regra ?? "livro") <= 1);
        const m = modoDoAtaque({ extras: { vantagens: ficha1.vantagens, desvantagens: ficha1.desvantagens }, condicoesAlvo: alvo.condicoes, efeitosAlvo: alvo.efeitos, distancia, adjacente: dist <= 1, hostilAdjacenteAoAtacante: hostilAdj });
        const t = plano.ataque ?? testeAtaqueMagia(ficha, magia);
        const r = await rolar(expressaoParaRolar(t.dado, t.partes, { vantagem: m.modo }), `${ficha.nome || "Personagem"}: ${t.titulo} → ${alvo.nome}`);
        if (!r) return toast("Não foi possível rolar.", "erro");
        const d = plano.danos[0];
        await criarProposta(mesaId, combate.id, {
          de: meu.id, deUid: uid, alvoId: alvo.id, ataque: magia.nome, bonus: totalFixo(t.partes), naturais: r.grupos[0]?.dados ?? [], modo: m.modo,
          razoes: [...m.vantagens, ...m.desvantagens], critAuto: m.critAuto,
          ...(d ? { danoExpr: expressaoParaRolar(d.dado, d.partes), danoTipo: mec?.danos?.[0]?.tipo ?? "" } : {}),
        });
        aoGastar(tempoBonus ? "bonus" : "acao");
        setMaisUm(true); // outros raios da mesma magia não gastam o espaço de novo
        return;
      }
      if (!(await gastar())) return;
      await criarConjuracao(mesaId, combate.id, {
        de: meu.id, deUid: uid, magia: magia.nome, ...(magia.catalogoId ? { magiaId: magia.catalogoId } : {}), circulo: circuloEf,
        tipo: tipo as Conjuracao["tipo"],
        alvos: alvos.map((id) => ({ id, ...(dividir ? { valor: valores[id] ?? 0 } : {}) })),
        danos: rolado?.danos ?? [], ...(dardos ? { dardos } : {}), ...(rolado?.cura ? { cura: rolado.cura } : {}),
        ...(plano.salvaguarda ? { salvaguarda: { atributo: plano.salvaguarda.atributo, cd: plano.salvaguarda.cd, aoSucesso } } : {}),
        concentracao: !!magia.concentracao,
        cd: cdMagia(ficha, magia),
        ...(areaMagia && areaFixada && ehForma(areaMagia.forma) ? { area: { forma: areaMagia.forma, metros: areaMagia.metros, origem: areaFixada.origem, ...(areaFixada.direcao ? { direcao: areaFixada.direcao } : {}) } } : {}),
        ...(mec || criaZona ? {} : { nota: "Sem mecânica no catálogo: resolva à mão." }),
      });
      aoGastar(tempoBonus ? "bonus" : "acao");
      toast(`${magia.nome} conjurada. O mestre vai resolver os efeitos.`);
      cancelar();
    } catch { toast("Não foi possível conjurar.", "erro"); } finally { setEnviando(false); }
  }

  const pool = ficha.magias.filter((m) => m.ativa || m.sempre);
  const nomeDe = (id: string) => combatentes.find((c) => c.id === id)?.nome ?? "?";
  const distAlvo = (c: Combatente) => (meu.pos && c.pos ? Math.round(distanciaEntrePegadas(meu.pos, meu.tam ?? 1, c.pos, c.tam ?? 1, combate.regra ?? "livro") * METROS_POR_CELULA * 10) / 10 : null);

  return (
    <Cartao titulo="Magias" acao={magia ? <button onClick={cancelar} aria-label="Cancelar a conjuração" className="text-muted hover:text-foreground"><X size={15} /></button> : undefined}>
      {!magia ? (
        pool.length === 0 ? <p className="text-sm text-muted">Nenhuma magia ativa na ficha.</p> : (
          <ul className="space-y-1.5">
            {pool.map((m) => (
              <li key={m.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm">
                <Sparkles size={13} className="shrink-0 text-gold" />
                <span className="min-w-0 flex-1 truncate">{m.nome}</span>
                <span className="text-xs text-muted">{m.nivel === 0 ? "truque" : `${m.nivel}º`}</span>
                <button disabled={!minhaVez} onClick={() => escolher(m.id)} title={minhaVez ? "Conjurar" : "Só na sua vez"} className="rounded-md bg-accent px-2.5 py-1 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50">Conjurar</button>
              </li>
            ))}
          </ul>
        )
      ) : (
        <div className="space-y-3 text-sm">
          <p className="font-medium">{magia.nome} <span className="text-xs font-normal text-muted">{cat ? `${cat.alcance} · ${cat.duracao}` : magia.alcance}</span></p>
          {magia.nivel > 0 && (
            <label className="flex items-center gap-2 text-xs text-muted">Círculo
              <select value={circulo} onChange={(e) => { setCirculo(Number(e.target.value)); setRolado(null); setEditados(null); }} aria-label="Círculo da magia" className="rounded-md border border-border bg-background px-2 py-1 text-foreground">
                {circulos.map((c) => <option key={c} value={c}>{c}º{c > magia.nivel ? " (maior)" : ""}</option>)}
              </select>
              {circulos.length === 0 && <span className="text-danger">sem espaços livres</span>}
            </label>
          )}
          {magia.concentracao && ficha.concentracao && ficha.concentracao.magiaId !== magia.id && <p className="rounded-lg bg-warn/10 px-2 py-1 text-xs text-warn">Conjurar encerra a sua concentração em {ficha.concentracao.nome}.</p>}
          {criaZona && <p className="rounded-lg border border-dashed border-border px-2 py-1 text-xs text-muted">Esta magia deixa uma zona no mapa: fixe a área e conjure; o mestre acompanha a duração e os efeitos.</p>}
          {!mec && !criaZona && <p className="rounded-lg border border-dashed border-border px-2 py-1 text-xs text-muted">Esta magia não tem efeito automático: ao conjurar, o espaço é gasto e o mestre resolve à mão.</p>}
          {areaMagia && <p className="text-xs text-muted">Área: {areaMagia.forma} de {areaMagia.metros} m. {fixada ? (foraDoAlcance ? <strong className="text-warn">Fora do alcance da magia.</strong> : "Fixada no mapa; toque de novo para mudar.") : "Passe o cursor no mapa e toque para fixar."}</p>}
          {tipo === "ataque" && <p className="text-xs text-muted">Ataque de magia: toque no token do alvo no mapa. A CA é do mestre; você só rola.</p>}

          {tipo !== "ataque" && tipo !== "manual" && (
            <div>
              <p className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-muted"><Crosshair size={12} /> Alvos ({alvos.length})</p>
              <ul className="max-h-40 space-y-1 overflow-y-auto pr-1">
                {vivos.map((c) => (
                  <li key={c.id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-2 py-1 text-xs">
                      <input type="checkbox" checked={alvos.includes(c.id)} onChange={() => alternar(c.id)} />
                      <span className="min-w-0 flex-1 truncate">{c.nome}{c.id === meu.id ? " (você)" : ""}</span>
                      <span className="text-muted">{distAlvo(c) ?? "–"} m</span>
                    </label>
                  </li>
                ))}
              </ul>
              {selecionado && selecionado.id !== meu.id && !alvos.includes(selecionado.id) && <button onClick={() => alternar(selecionado.id)} className="mt-1 text-xs text-accent-soft hover:underline">+ Adicionar {selecionado.nome} (selecionado)</button>}
            </div>
          )}

          {(plano?.danos.length || plano?.cura) && tipo !== "ataque" && (
            <div className="space-y-2">
              <button disabled={rolando || !minhaVez} onClick={rolarTudo} className="inline-flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50"><Dices size={13} /> {rolado ? "Rolar de novo" : tipo === "cura" ? "Rolar a cura" : "Rolar o dano"}</button>
              {rolado && <p className="text-xs">{rolado.danos.map((d) => `${d.total} de dano ${d.tipo}`).join(" + ")}{rolado.cura ? `${rolado.danos.length ? " · " : ""}${rolado.cura} de cura` : ""}{plano?.salvaguarda ? ` · CD ${plano.salvaguarda.cd} ${plano.salvaguarda.atributo.toUpperCase()}, ${aoSucesso === "metade" ? "metade se passar" : "nada se passar"}` : ""}</p>}
            </div>
          )}
          {tipo === "salvaguarda" && !plano?.danos.length && plano?.salvaguarda && <p className="text-xs text-muted">Sem dano: o site rola as salvaguardas (CD {plano.salvaguarda.cd}) e o mestre aplica a condição em quem falhar.</p>}

          {dividir && alvos.length > 0 && (rolado || (dardos && tipo !== "cura")) && (
            <div className="rounded-lg border border-border p-2">
              <p className="mb-1 text-xs text-muted">{tipo === "cura" ? `Dividir ${rolado?.cura} de cura` : `Distribuir ${dardos} dardos`}:</p>
              <ul className="space-y-1">
                {alvos.map((id) => (
                  <li key={id} className="flex items-center gap-2 text-xs">
                    <span className="min-w-0 flex-1 truncate">{nomeDe(id)}</span>
                    <input type="number" min={0} value={valores[id] ?? 0} onChange={(e) => setEditados({ ...valores, [id]: Math.max(0, Math.trunc(Number(e.target.value)) || 0) })} aria-label={`Parte de ${nomeDe(id)}`} className="w-16 rounded-md border border-border bg-background px-2 py-1 text-right" />
                  </li>
                ))}
              </ul>
              <p className={`mt-1 text-xs ${divisao.ok ? "text-ok" : "text-warn"}`}>{divisao.ok ? "Divisão completa." : divisao.resto > 0 ? `Faltam ${divisao.resto}.` : `Passou ${-divisao.resto}.`}</p>
            </div>
          )}

          {tipo === "ataque" && <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={maisUm} onChange={(e) => setMaisUm(e.target.checked)} /> Outro raio/ataque da mesma magia (não gasta espaço)</label>}
          <button disabled={!pronto || rolando} onClick={conjurar} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 font-semibold text-white hover:bg-accent-strong disabled:opacity-50">
            <Sparkles size={14} /> {enviando ? "Conjurando…" : tipo === "ataque" ? "Conjurar e rolar o ataque" : "Conjurar e enviar ao mestre"}
          </button>
          {!minhaVez && <p className="text-xs text-muted">Só na sua vez.</p>}
        </div>
      )}

      {ultima && !magia && (
        <div className="mt-3 rounded-lg border border-border bg-card-2 px-3 py-2 text-xs" role="status" aria-live="polite">
          <p className="text-muted">Última magia: {ultima.magia}</p>
          {ultima.status === "pendente" ? <p>Aguardando o mestre…</p> : <p className={ultima.status === "recusada" ? "text-warn" : "whitespace-pre-line"}>{ultima.resultado}</p>}
        </div>
      )}
    </Cartao>
  );
}
