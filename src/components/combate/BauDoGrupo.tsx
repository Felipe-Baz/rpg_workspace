"use client";

import { useState } from "react";
import { Coins, Gift } from "lucide-react";
import { entregarAoPersonagem, tirarItemDoBau, tirarMoedasDoBau, useBau } from "@/lib/combate/recompensas";
import { MOEDAS, ROTULO_MOEDA, dividirMoedas, temMoedas } from "@/lib/regras/dnd5e/recompensas";
import { toast } from "../ui/Toasts";
import { Cartao } from "./LayoutCombate";

const botao = "inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:border-accent-hover disabled:opacity-50";

/**
 * Baú do grupo: o tesouro compartilhado que o mestre guarda ao encerrar combates. Todos veem; só o mestre entrega
 * (item a um personagem, moedas divididas entre os personagens).
 */
export default function BauDoGrupo({ mesaId, habilitado, jogadores, ocultarSeVazio }: { mesaId: string; habilitado: boolean; /** Quem recebe (só o mestre passa). */ jogadores?: { uid: string; nome: string }[]; /** Não mostra o cartão enquanto o baú está vazio. */ ocultarSeVazio?: boolean }) {
  const bau = useBau(mesaId, habilitado);
  const [destino, setDestino] = useState<Record<string, string>>({});
  const vazio = !temMoedas(bau.moedas) && bau.itens.length === 0;
  if (vazio && (!jogadores || ocultarSeVazio)) return null;

  async function entregarItem(itemId: string) {
    const uid = destino[itemId] ?? jogadores?.[0]?.uid;
    if (!uid) return;
    try {
      const item = await tirarItemDoBau(mesaId, itemId);
      if (!item) return;
      const r = await entregarAoPersonagem(mesaId, uid, { itens: [item] });
      toast(`${item.nome} entregue a ${r.nome || "personagem"}.${r.excedeuCarga ? ` Atenção: ${r.peso} kg passa da carga (${r.capacidade} kg).` : ""}`, r.excedeuCarga ? "info" : undefined);
    } catch { toast("Não foi possível entregar o item.", "erro"); }
  }

  async function dividirMoedasDoBau() {
    if (!jogadores?.length) return;
    try {
      const todas = await tirarMoedasDoBau(mesaId);
      const partes = dividirMoedas(todas, jogadores.length);
      await Promise.all(jogadores.map((j, i) => entregarAoPersonagem(mesaId, j.uid, { moedas: partes[i] })));
      toast("Moedas do baú divididas entre os personagens.");
    } catch { toast("Não foi possível dividir as moedas.", "erro"); }
  }

  return (
    <Cartao titulo="Baú do grupo" acao={jogadores && temMoedas(bau.moedas) ? <button className={botao} onClick={dividirMoedasDoBau}><Coins size={12} /> Dividir moedas</button> : undefined}>
      {vazio ? <p className="text-sm text-muted">Vazio. O que o mestre guardar ao encerrar um combate aparece aqui.</p> : (
        <div className="space-y-3 text-sm">
          {temMoedas(bau.moedas) && <p className="flex flex-wrap gap-x-3 gap-y-1">{MOEDAS.filter((k) => bau.moedas[k] > 0).map((k) => <span key={k}><strong className="text-gold">{bau.moedas[k]}</strong> <span className="text-xs text-muted">{ROTULO_MOEDA[k]}</span></span>)}</p>}
          {bau.itens.length > 0 && (
            <ul className="space-y-1.5">
              {bau.itens.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-2.5 py-1.5">
                  <Gift size={13} className="shrink-0 text-gold" />
                  <span className="min-w-0 flex-1 truncate">{i.nome}{i.quantidade > 1 ? ` ×${i.quantidade}` : ""}<span className="ml-1 text-xs text-muted">{i.peso ? `${i.peso} kg` : ""}</span></span>
                  {jogadores && jogadores.length > 0 && (
                    <>
                      <select value={destino[i.id] ?? jogadores[0].uid} onChange={(e) => setDestino((d) => ({ ...d, [i.id]: e.target.value }))} aria-label={`Quem recebe ${i.nome}`} className="rounded-md border border-border bg-background px-1.5 py-1 text-xs">
                        {jogadores.map((j) => <option key={j.uid} value={j.uid}>{j.nome}</option>)}
                      </select>
                      <button className={botao} onClick={() => entregarItem(i.id)}>Entregar</button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Cartao>
  );
}
