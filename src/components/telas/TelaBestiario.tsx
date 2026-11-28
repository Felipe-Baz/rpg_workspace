"use client";

import { useState } from "react";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { excluirMonstro, salvarMonstro } from "@/lib/combate/monstrosMesa";
import { nativaLigada } from "@/lib/extensoes/nativas";
import { duplicarMonstro, MAX_MONSTROS_PERSONALIZADOS, monstroEmBranco } from "@/lib/regras/dnd5e/monstroPersonalizado";
import type { Monstro } from "@/lib/regras/dnd5e/monstros";
import BuscaMonstros from "../combate/BuscaMonstros";
import EditorMonstro from "../combate/EditorMonstro";
import StatBlock from "../combate/StatBlock";
import { useMonstros } from "../combate/useMonstros";
import { useMesaAtual } from "../shell/MesaContext";
import { toast } from "../ui/Toasts";
import Titulo from "./Titulo";

const botao = "inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm hover:border-accent-hover disabled:opacity-50";

/** Bestiário do mestre: busca por nome, ND, tipo e tamanho, com a ficha completa; cria, duplica, edita e exclui monstros da mesa. */
export default function TelaBestiario() {
  const mesa = useMesaAtual();
  const ligada = nativaLigada(mesa, "tracking-de-combate");
  const { lista, carregado, personalizados } = useMonstros(ligada ? mesa.id : undefined);
  const [id, setId] = useState("");
  const [editando, setEditando] = useState<Monstro | null>(null);
  const atual = lista.find((m) => m.id === id);
  if (!ligada) {
    return <><Titulo titulo="Bestiário" texto="" /><p className="rounded-xl border border-dashed border-border p-8 text-center text-muted">Extensão desligada ou indisponível. Ligue o Tracking de combate em Extensões (só em mesas de D&D 5e).</p></>;
  }
  const cheio = personalizados.length >= MAX_MONSTROS_PERSONALIZADOS;
  async function salvar(m: Monstro) {
    if (!(await salvarMonstro(mesa.id, m))) throw new Error("inválido");
    setId(m.id);
    toast("Monstro salvo na mesa.");
  }
  async function excluir(m: Monstro) {
    if (!window.confirm(`Excluir "${m.nome}"? Combates que já o usam perdem a ficha dele.`)) return;
    try { await excluirMonstro(mesa.id, m.id); setId(""); } catch { toast("Não foi possível excluir.", "erro"); }
  }
  return (
    <>
      <Titulo titulo="Bestiário" texto="Manual dos Monstros e os monstros da sua mesa. Para usar num combate, adicione ao preparar o combate." />
      <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" disabled={cheio} onClick={() => setEditando(monstroEmBranco())} className={botao}><Plus size={14} /> Novo monstro</button>
        {atual && <button type="button" disabled={cheio} onClick={() => setEditando(duplicarMonstro(atual))} className={botao}><Copy size={14} /> Duplicar como variante</button>}
        {atual?.personalizado && <button type="button" onClick={() => setEditando(atual)} className={botao}><Pencil size={14} /> Editar</button>}
        {atual?.personalizado && <button type="button" onClick={() => excluir(atual)} className={`${botao} hover:border-danger hover:text-danger`}><Trash2 size={14} /> Excluir</button>}
        {cheio && <span className="self-center text-xs text-warn">Limite de {MAX_MONSTROS_PERSONALIZADOS} monstros da mesa.</span>}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <BuscaMonstros lista={lista} carregado={carregado} selecionadoId={id} aoEscolher={(m) => setId(m.id)} altura="max-h-[65vh]" />
        {atual ? <StatBlock m={atual} /> : <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted">Escolha um monstro na lista para ver a ficha.</p>}
      </div>
      {editando && <EditorMonstro key={editando.id} inicial={editando} aoSalvar={salvar} aoFechar={() => setEditando(null)} />}
    </>
  );
}
