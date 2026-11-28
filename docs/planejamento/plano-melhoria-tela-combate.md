# Plano de Melhoria — Tela de Combate (RPGWorkspace)

**Objetivo:** elevar a tela de "Tracking de combate" a um padrão igual ou superior aos VTTs mais usados do mercado (Roll20, Foundry VTT, Owlbear Rodeo, Fantasy Grounds), tornando-a usual, autoexplicativa e fácil para um mestre iniciante, sem remover os recursos avançados já construídos.

> **Status:** plano (nada daqui existe ainda). Revisado após conferência com o código: ver "Premissas verificadas no código" na seção 1.

---

## 1. Diagnóstico resumido

Da análise da tela atual (preparar combate → combate ativo → encerrar combate):

- **Sobrecarga de informação**: até 12 blocos simultâneos na coluna lateral (Ordem de iniciativa, Janela de reação, Registro, Baú do grupo, Replay, Regras da casa, Macros, Gatilhos, Trilha sonora, Efeito personalizado, Modelos, Zonas no mapa), vários vazios ("Macros (0)", "Gatilhos (0)").
- **Barra de ferramentas do mapa** com 9+ controles no mesmo peso visual (zoom, terreno, diagonais, som, efeitos, música, alto contraste, régua, atalhos).
- **Card do combatente** mistura ação frequente (PV, dano/cura, passar turno) com ação rara (14 condições soltas, registro livre, ocultar dos jogadores).
- **Movimento de token sem confirmação/desfazer** — risco de erro por clique acidental.
- **Modal de encerrar combate** concentra resumo, XP, tesouro, itens e limpeza pós-combate em uma única tela longa.
- Nomenclatura e agrupamento nem sempre seguem a frequência de uso real em mesa.

### Premissas verificadas no código

- **Desfazer já existe para dano/cura** (`useAplicador.desfazer`, botão em `PropostasMestre.tsx`). O que falta é desfazer para **movimento de token**; o item correspondente fica restrito a isso e reaproveita o padrão existente.
- **Preferências de combate já são persistidas por navegador** (`prefs.ts`, via `usePersistido`, chaves `rpg:combate:*`). O toggle "Modo avançado" começa nesse mesmo mecanismo (por navegador). Persistir por mestre/mesa no Firestore é evolução opcional, não pré-requisito.
- Componentes existentes que serão reagrupados, sem reescrita de lógica: `OrdemIniciativa`, `JanelaReacao`, `BauDoGrupo`, `ReplayCombate`, `AutomacaoMestre`, `AtmosferaMestre`, `ZonasMestre`, `EncerrarCombate`, `PrepararCombate`, `AtalhosCombate`, `LayoutCombate`.

---

## 2. Benchmark rápido (o que os VTTs de mercado fazem bem)

| Produto | O que fazem bem | O que aprender |
|---|---|---|
| **Roll20** | HUD de combate minimalista: barra de turno fixa no topo, token selecionado mostra só HP/CA/condições essenciais | Esconder o resto atrás de um clique |
| **Foundry VTT** | Tudo é modular: módulos avançados (macros, automações) ficam fora do fluxo padrão, acessíveis via configurações | Separar "core loop" de "power tools" |
| **Owlbear Rodeo** | Interface extremamente enxuta, foco total no mapa; painéis laterais colapsáveis e sob demanda | Minimalismo radical como padrão, recursos extras via plugins |
| **Fantasy Grounds** | Painel de combate com ordem de turno sempre visível e compacto, detalhes do personagem em popover | Hierarquia clara: o que é "sempre visível" vs "sob demanda" |

**Conclusão do benchmark:** os líderes de mercado têm em comum **um núcleo mínimo sempre visível** (mapa, ordem de turno, HP do selecionado) e **tudo o mais é opcional/colapsado**. Esse é o princípio-guia deste plano.

---

## 3. Princípios de design que vão guiar as mudanças

1. **Progressive disclosure** — mostrar primeiro o que é usado a cada turno; o resto fica a um clique.
2. **Hierarquia visual por frequência de uso**, não por ordem de implementação.
3. **Modo iniciante por padrão, modo avançado opt-in** — nada de recurso avançado é removido, só reordenado.
4. **Reversibilidade** — toda ação que altera estado (mover token, aplicar dano) deve ser visivelmente desfazível.
5. **Consistência visual** — mesma tipografia, espaçamento e paleta em todos os painéis.
6. **Zero estado vazio exibido** — seções sem conteúdo (Macros (0), Gatilhos (0), Zonas (0)) não ocupam espaço até terem algo ou serem abertas intencionalmente.
7. **Cada recurso tem um único lar** — todo bloco da coluna lateral é classificado em exatamente uma categoria (ver matriz abaixo), evitando regras conflitantes entre fases.

### Matriz de destino dos blocos (fonte única; as fases abaixo seguem esta tabela)

| Bloco | Iniciante | Avançado | Observação |
|---|---|---|---|
| Mapa + ordem de iniciativa + card do combatente | Visível | Visível | Núcleo |
| Registro (feed de eventos) | Visível | Visível | Feed compacto (Fase 3) |
| Baú do grupo | Só quando houver itens | Idem | Colapsa se vazio |
| Replay | Oculto | Visível | Útil só após/entre combates |
| Janela de reação | Aparece só quando houver reação pendente | Sempre acessível | Evento, não painel fixo |
| Macros, Gatilhos | Oculto | Aba "Automação" | Empty state orientado |
| Zonas no mapa | Oculto | Visível | Colapsa se vazio |
| Trilha sonora, Efeito personalizado | Oculto | "Configurações da mesa" | Fora do fluxo de combate |
| Regras da casa, Modelos | Oculto | "Configurações da mesa" | Idem |

---

## 4. Plano de ação em fases

### Fase 0 — Quick wins (baixo esforço, alto impacto)
- [ ] Colapsar por padrão qualquer bloco vazio (Macros, Gatilhos, Zonas no mapa, Baú do grupo quando vazio).
- [ ] Criar o painel único "Configurações da mesa" (ícone de engrenagem) e mover para ele Trilha sonora, Efeito personalizado, Modelos e Regras da casa, conforme a matriz da seção 3.
- [ ] Reduzir a barra de ferramentas do mapa a: Zoom, Terreno difícil, e um botão "⋯ Mais opções" agrupando Diagonais/Som/Efeitos/Música/Alto contraste/Régua/Atalhos.
- [ ] Mover token: mostrar toast "Token movido — desfazer" (dano/cura já tem desfazer; estender o mesmo padrão ao movimento). Confirmação prévia só para movimentos longos, se o teste de usabilidade mostrar erro frequente.
- [ ] No card do combatente, exibir só 5–6 condições mais comuns (Caído, Envenenado, Atordoado, Agarrado, Incapacitado, Invisível) com link "ver todas as condições".

**Entrega estimada:** 3–5 dias de UI, sem mudança de modelo de dados.

### Fase 1 — Modo iniciante vs. avançado
- [ ] Toggle global "Modo avançado", persistido por navegador no início (mesmo mecanismo de `prefs.ts`); persistência por mestre/mesa fica como evolução opcional.
- [ ] Modo iniciante e avançado seguem a matriz da seção 3 (não redefinir listas aqui).
- [ ] Onboarding inline na primeira vez: tooltip "Ative o Modo avançado quando quiser automações e efeitos" em vez de exibir tudo de cara.
- [ ] Garantir que o modo iniciante nunca esconda algo que o jogador precisa ver (visão do jogador não muda; o toggle afeta só a tela do mestre).

**Entrega estimada:** 3–5 dias.

### Fase 2 — Redesenho do card do combatente
- [ ] Reorganizar em 3 zonas claras: **Status vital** (PV/CA/Iniciativa, dano/cura), **Condições** (chips com cor e ícone, agrupadas por gravidade), **Ações da vez** (Ação/Bônus/Reação como stepper, não só tags).
- [ ] Mover "Ocultar dos jogadores", "Marcar derrotado" e "Surpreso" para um menu de contexto (⋮) no cabeçalho do card, não como botões permanentes.
- [ ] Reforçar o indicador "é a vez dele" (hoje `VEZ`) com borda/ícone no card **e** destaque no token do mapa.

### Fase 3 — Redesenho da coluna lateral
- [ ] Ordem por frequência: 1) Ordem de iniciativa, 2) Registro, 3) Baú do grupo (quando houver itens), 4) resto em acordeão fechado (modo avançado).
- [ ] Transformar "Registro" em feed compacto tipo chat de ações ("Rato atacou Teste: -4 PV"), no padrão de Roll20/Foundry.
- [ ] Converter Macros/Gatilhos em aba "Automação" (só modo avançado), com empty state orientado ("Crie sua primeira macro: dano em área com salvaguarda").

### Fase 4 — Redesenho do fluxo de preparar/encerrar combate
- [ ] Preparar combate: destacar no topo da lista os monstros de ND compatível com o grupo (hoje mistura ND 0 a 17), com badge de dificuldade por monstro adicionado. Reaproveitar o cálculo de encontro já existente em `src/lib/regras/dnd5e/encontro.ts`.
- [ ] Encerrar combate em 2 passos: **(1) Resumo e confirmação rápida** (rodadas, dano, botão "Encerrar"); **(2) Recompensas** (XP, tesouro, itens) como etapa opcional ("Adicionar recompensas"). Encerrar sem recompensas não pode perder dados do combate (resumo continua disponível).
- [ ] Checkboxes de limpeza (zonas, condições, resumo nas notas) com padrões sensatos e explicação de 1 linha cada.

### Fase 5 — Polish visual (paridade estética com VTTs de mercado)
- [ ] Unificar tipografia e densidade entre todos os cartões.
- [ ] Paleta semântica: vermelho = dano/perigo, verde = cura/sucesso, âmbar = alerta/condição, roxo = ação primária (já usado — manter).
- [ ] Ícones consistentes para cada condição (hoje só texto) — idealmente entregues junto com os chips da Fase 2 para não refazer.
- [ ] Micro-animações sutis em mudança de turno e dano/cura, respeitando `prefers-reduced-motion` e a preferência "efeitos reduzidos" já existente.
- [ ] Validar contraste do tema padrão contra WCAG AA (já existe "Alto contraste"; o padrão deve atender sem ele).

### Fase 6 — Validação com usuários
- [ ] Teste com 3–5 mestres iniciantes rodando um combate simples do zero, sem explicação prévia.
- [ ] Medir: tempo até o primeiro "próximo turno", número de cliques até aplicar dano, taxa de erro ao mover token.
- [ ] Iterar antes de remover o layout antigo. Rollout gradual com uma flag própria "nova UI" **separada** do toggle "Modo avançado" (são conceitos distintos: um troca de layout, o outro de profundidade).
- **Quando rodar:** primeira rodada logo após a Fase 1 (valida o corte iniciante/avançado cedo e barato); segunda rodada após a Fase 2/3. Fase 5 só depois.

---

## 5. Critérios de sucesso

- Redução de ≥ 50% na altura total de rolagem da coluna lateral no modo padrão (medir antes/depois com o mesmo combate de referência: 4 combatentes, sem macros/gatilhos).
- Mestre iniciante conclui um combate completo (preparar → 2 turnos → encerrar) sem ajuda externa em teste de usabilidade.
- Zero seções vazias visíveis por padrão.
- Nenhuma perda de funcionalidade avançada — tudo acessível via Modo avançado ou Configurações da mesa.
- Taxa de erro ao mover token (movimentos desfeitos) abaixo da linha de base medida na Fase 6.

---

## 6. Backlog detalhado (para quebrar em tickets)

| # | Item | Fase | Esforço | Prioridade |
|---|---|---|---|---|
| 1 | Colapsar seções vazias por padrão | 0 | P | Alta |
| 2 | Painel "Configurações da mesa" (mover trilha/efeito/modelos/regras) | 0 | P | Alta |
| 3 | Agrupar toolbar do mapa em "Mais opções" | 0 | P | Alta |
| 4 | Toast com desfazer ao mover token | 0 | P | Alta |
| 5 | Condições: top 6 + "ver todas" | 0 | P | Média |
| 6 | Toggle Modo avançado (por navegador) + matriz de blocos | 1 | M | Alta |
| 7 | Onboarding do Modo avançado (tooltip 1ª vez) | 1 | P | Média |
| 8 | Redesenho do card do combatente (3 zonas + menu ⋮) | 2 | M | Alta |
| 9 | Destaque de "vez atual" no card e no token | 2 | P | Média |
| 10 | Reordenar coluna lateral por frequência | 3 | M | Média |
| 11 | Registro como feed de ações | 3 | M | Média |
| 12 | Aba "Automação" (Macros/Gatilhos) com empty state | 3 | G | Baixa |
| 13 | Encerrar combate em 2 passos | 4 | M | Alta |
| 14 | Preparar combate: destaque por ND compatível | 4 | P | Média |
| 15 | Teste de usabilidade (rodada 1, após Fase 1) | 6 | M | Alta |
| 16 | Ícones e chips de condição | 2/5 | M | Média |
| 17 | Unificação visual (tipografia/cores) e micro-animações | 5 | G | Média |
| 18 | Teste de usabilidade (rodada 2, após Fases 2/3) | 6 | M | Média |

*P = pequeno (1–2 dias), M = médio (3–5 dias), G = grande (1–2 semanas).*

---

## 7. Próximos passos imediatos

1. **Sprint 1:** Fase 0 (itens 1–5) + item 6 (toggle e matriz). Resolve a maior parte da sobrecarga percebida. Estimativa realista: ~1,5 semana.
2. **Teste de usabilidade rodada 1** (item 15) com o resultado do Sprint 1, antes de investir em redesenho do card (Fase 2).
3. Só então Fases 2–4, e por último a Fase 5 (polish), para não gastar tempo de design em layout que ainda pode mudar.
4. Ao implementar cada fase, atualizar `docs/base-conhecimento/features/tracking-de-combate.md` e o `CHANGELOG.md` (regra do projeto) quando houver mudança de comportamento, regra ou dado (ex.: preferência persistida do Modo avançado).
