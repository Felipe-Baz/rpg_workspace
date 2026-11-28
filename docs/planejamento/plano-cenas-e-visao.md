# Plano — Cenas pré-montadas, paredes, névoa e visão dos jogadores

**Origem:** feedback de teste do mestre (2026-11-28). **Status:** plano; nada daqui existe ainda.

## Problema
Hoje o mestre monta o combate na hora (mapa + jogadores + inimigos) e todos veem o mapa inteiro. Faltam: preparar cenas antes da sessão, delimitar paredes e portas, esconder áreas e controlar o que cada jogador enxerga. Também não há imagem nos tokens, e a lista de iniciativa mostra todos os inimigos mesmo quando a cena não é uma batalha.

## Pedidos do feedback
| # | Pedido | Fase |
|---|---|---|
| 1 | Planejar cenas antes da sessão: inimigos já posicionados, áreas obscurecidas, cenas salvas para reabrir | A |
| 2 | Pôr os jogadores no mapa antes de entrarem na cena | A |
| 3 | Mapa nem sempre é batalha: modo "exploração" sem iniciativa, e inimigos não listados para os jogadores | A |
| 4 | Paredes e portas desenhadas pelo mestre; token não atravessa parede; portas abrem e fecham | B |
| 5 | Zonas/salas que o mestre libera aos poucos | B |
| 6 | Visão do jogador simula a realidade: só vê o que já descobriu ou está em linha de visão | C |
| 7 | Imagem nos tokens (jogadores e monstros do bestiário) | D (independente) |

## Fases
### A — Cena como entidade (base de tudo)
- Nova coleção `mesas/{id}/cenas/{cenaId}`: mapa, grade, combatentes posicionados (inclui jogadores), terreno, zonas, regiões ocultas. Distinta do combate: **combate é uma sessão de turnos sobre uma cena**.
- "Preparar cena" (fora de sessão), "Abrir cena" (cria/ativa o combate ou o modo exploração), "Salvar como cena" a partir de um combate.
- Modo exploração: sem iniciativa. Jogadores veem só os tokens `visivel`; a lista de ordem só existe no combate.
- Regras do Firestore: cenas só do mestre; o que o jogador lê é uma projeção (ver C).
- Decisão a tomar: reaproveitar o documento `combates/{id}` com `status: "exploracao"` ou criar `cenas/` separado. **Recomendação:** `cenas/` separado, para o mestre poder reabrir a mesma cena em sessões diferentes.

### B — Paredes, portas e regiões
- Editor de cena: desenhar segmentos de parede nas **arestas** da grade, portas (aberta/fechada/trancada), janelas.
- O alcance de movimento (`lib/combate/alcance.ts`, `grade.ts`) passa a respeitar arestas bloqueadas; diagonais não cortam quinas de parede.
- Regiões (salas) derivadas das paredes ou desenhadas à mão, com estado oculta/revelada.
- Testes unitários da geometria (puros), como já existem para o alcance.

### C — Névoa e visão (maior risco)
- Revelação **por região** (simples, mestre clica "revelar sala") antes da visão dinâmica.
- Depois: linha de visão por jogador (raycast contra paredes), com memória do que já foi visto.
- **Segurança:** esconder só no cliente vaza o mapa. A parte oculta precisa ficar fora do que o jogador lê (imagem recortada ou camadas separadas no documento só do mestre). Decisão e custo a validar antes de implementar: o mapa hoje é uma imagem única copiada no combate.
- Tokens inimigos em áreas ocultas não vão ao jogador (a regra `visivel` já existe; passa a ser calculada).

### D — Imagem nos tokens
- Campo opcional `imagem` no combatente (retrato do personagem na ficha; imagem do monstro no bestiário, upload do mestre). Fallback: iniciais (como hoje).
- Independente das outras fases; pode ser feita primeiro.

## Ordem sugerida
D (rápida) → A → B → C. A e B já entregam "mapas prontos" e "paredes que bloqueiam"; C é a que exige decisão de segurança.

## Perguntas em aberto
- Imagens de monstros: o mestre envia as suas, ou usamos um conjunto próprio? (direitos de imagem do Monster Manual).
- Visão: basta revelar por sala, ou o mestre quer visão dinâmica por token (escuridão, infravisão)?
