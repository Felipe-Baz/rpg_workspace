"use client";

import { useState } from "react";
import { Music, Sparkles, Square } from "lucide-react";
import { atualizarCombate, emitirEfeito } from "@/lib/combate/combates";
import type { Combate, Combatente, FaseTrilha } from "@/lib/combate/tipos";
import { FASES_TRILHA, ROTULO_FASE, trilhaValida, urlImagemValida } from "@/lib/combate/trilha";
import { toast } from "../ui/Toasts";
import { campo } from "../telas/Titulo";
import { Cartao } from "./LayoutCombate";

const botao = "inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:border-accent-hover disabled:opacity-50";
const agora = () => Date.now();
const erro = (e: unknown) => toast(e instanceof Error ? e.message : "Algo falhou.", "erro");

/**
 * Trilha sonora por fase do combate: o mestre cola um link de áudio (https) para início, chefe abaixo de 50% e vitória e escolhe
 * o chefe. A troca de fase é automática (eventos do combate, ver `AutomacaoMestre`); aqui também dá para tocar uma fase ou parar.
 * Cada jogador pode silenciar a música no próprio navegador.
 */
export function TrilhaMestre({ mesaId, combate, combatentes }: { mesaId: string; combate: Combate; combatentes: Combatente[] }) {
  const [rascunho, setRascunho] = useState<Record<FaseTrilha, string>>({ inicio: combate.trilha?.inicio ?? "", chefe: combate.trilha?.chefe ?? "", vitoria: combate.trilha?.vitoria ?? "" });
  const [chefeId, setChefeId] = useState(combate.trilha?.chefeId ?? "");
  const atual = combate.trilhaAtual?.fase ?? null;

  function salvar() {
    const bruto = { ...rascunho, chefeId };
    const t = trilhaValida(bruto);
    const invalidas = FASES_TRILHA.filter((f) => rascunho[f].trim() && !t[f]);
    if (invalidas.length) return toast(`Link inválido em: ${invalidas.map((f) => ROTULO_FASE[f]).join(", ")}. Use um endereço https.`, "erro");
    atualizarCombate(mesaId, combate.id, { trilha: t }).then(() => toast("Trilha salva.")).catch(erro);
  }
  function tocar(fase: FaseTrilha | null) { atualizarCombate(mesaId, combate.id, { trilhaAtual: { fase, em: agora() } }).catch(erro); }

  return (
    <Cartao titulo="Trilha sonora">
      <div className="space-y-1.5 text-sm">
        {FASES_TRILHA.map((f) => (
          <label key={f} className="block text-xs text-muted">{ROTULO_FASE[f]}
            <input value={rascunho[f]} onChange={(e) => setRascunho((r) => ({ ...r, [f]: e.target.value }))} placeholder="https://… (link direto de áudio)" aria-label={`Link da trilha: ${ROTULO_FASE[f]}`} className={`${campo} mt-0.5 text-sm`} />
          </label>
        ))}
        <label className="block text-xs text-muted">Chefe (a trilha muda quando ele cai abaixo de 50%)
          <select value={chefeId} onChange={(e) => setChefeId(e.target.value)} aria-label="Chefe" className={`${campo} mt-0.5 text-sm`}>
            <option value="">Nenhum</option>
            {combatentes.filter((c) => c.tipo === "monstro").map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <button className={botao} onClick={salvar}>Salvar trilha</button>
          {FASES_TRILHA.map((f) => <button key={f} className={`${botao} ${atual === f ? "border-accent text-accent-soft" : ""}`} disabled={!combate.trilha?.[f]} onClick={() => tocar(f)} aria-pressed={atual === f}><Music size={11} /> {ROTULO_FASE[f]}</button>)}
          <button className={botao} disabled={!atual} onClick={() => tocar(null)}><Square size={11} /> Parar</button>
        </div>
        <p className="text-xs text-muted">Troca sozinha: começo do combate, chefe abaixo de 50% e último inimigo derrotado. Os jogadores podem silenciar a música na barra do mapa.</p>
      </div>
    </Cartao>
  );
}

/** Efeito personalizado: uma imagem ou GIF (link https) que aparece sobre o token selecionado, para todos, e some sozinho. */
export function SpriteMestre({ mesaId, combate, selecionadoId }: { mesaId: string; combate: Combate; selecionadoId: string | null }) {
  const [url, setUrl] = useState("");
  const [escala, setEscala] = useState("2");

  function disparar() {
    if (!urlImagemValida(url.trim())) return toast("Use o endereço https de uma imagem ou GIF.", "erro");
    if (!selecionadoId) return toast("Selecione um token no mapa: o efeito aparece sobre ele.", "erro");
    void emitirEfeito(mesaId, combate.id, { tipo: "sprite", dano: "", imagem: url.trim(), escala: Number(escala), alvoId: selecionadoId });
  }

  return (
    <Cartao titulo="Efeito personalizado">
      <div className="flex flex-wrap gap-1.5 text-sm">
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… imagem ou GIF" aria-label="Link da imagem do efeito" className={`${campo} min-w-0 flex-1 text-sm`} />
        <select value={escala} onChange={(e) => setEscala(e.target.value)} aria-label="Tamanho do efeito" className={`${campo} w-auto text-sm`}>
          <option value="1">1 célula</option><option value="2">2 células</option><option value="3">3 células</option><option value="5">5 células</option>
        </select>
        <button className={botao} onClick={disparar}><Sparkles size={12} /> Disparar no token selecionado</button>
      </div>
      <p className="mt-1.5 text-xs text-muted">Cada jogador carrega a imagem do link no próprio navegador; o efeito some em 2 s e respeita “Efeitos reduzidos”.</p>
    </Cartao>
  );
}
