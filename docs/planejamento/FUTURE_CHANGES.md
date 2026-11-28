# FUTURE_CHANGES: ideias adiadas

> Lista de ideias e melhorias **conscientemente deixadas para depois**, para não se perderem. **Nada aqui está planejado em detalhe nem tem data.** Quando uma ideia for priorizada, ela vira um planejamento em `docs/planejamento/` e sai daqui. Itens ligados ao combate nasceram de [`tracking-de-combate.md`](tracking-de-combate.md).

## Tracking de combate: V2

Escopo reservado para uma segunda versão da extensão (a V1 são as Fases 0 a 9 do plano).

### Visão, luz e névoa de guerra
- **Linha de visão e luz** a partir das `paredes` da cena (e paredes desenhadas sobre mapa-imagem calibrado).
- **Visão por token:** normal, no escuro, vidência; luz de tochas e magias (objeto `@luz`), escuridão mágica.
- **Névoa de guerra por jogador** (o que cada um já viu), revelada ao andar; o mestre revela/oculta à mão.
- Pontos a decidir quando chegar a hora: reaproveitar o editor de paredes da cena, custo de recalcular visão em tempo real, e o que o jogador vê de tokens fora do alcance.

### Cobertura automática
- Meia, três quartos e total entre atacante e alvo, por geometria e paredes, sempre sobrescrevível pelo mestre (na V1 a cobertura é marcada à mão).

## Tracking de combate: adiado da V1 (verificado em 2026-11-28)

Itens do plano original que **não** foram feitos na V1, por custo alto ou por o que existe já funcionar.

### Mapa
- **Grade hex** (quadrada e hex no plano, só quadrada implementada) e **camada PixiJS** (o mapa é CSS/DOM e atende até 40 tokens). Reavaliar se o desempenho em navegador real ou o hex virarem necessidade.
- **Calibração por dois cliques** e **sugestão automática de grade** por análise da imagem (hoje: células na largura + deslocamento fino com pré-visualização).
- **Marcações do mestre** (pinos, desenhos, pontos de interesse) e usar a **cena do site** como mapa vivo (hoje o combate copia a imagem e a grade).

### Combate
- **Alcance de arma por ataque** (hoje corpo a corpo = adjacente) e **ações de covil** na iniciativa 20 (o catálogo de monstros não traz ações de covil nem efeitos regionais).
- **Resolução automática de reações** (Escudo Arcano, Contrafeitiço, Parada): a janela de reação pergunta e gasta a reação, mas o efeito é do mestre.
- **Condições de magia com fim automático**: expirar pela duração e cair com a concentração (hoje o mestre tira à mão); cobrir as magias de controle fora de `CONDICAO_POR_MAGIA`.
- **Magias de monstros pelo bestiário** (CD, círculos, usos por dia), **itens com cargas** e **concentração de monstros**.
- **Zonas** que seguem o conjurador (Espíritos Guardiões), zonas de monstros, aplicar condições das zonas e **sprite/GIF por magia** criado por extensões; partículas por escola.

### Bestiário
- **"Escalar ND"** (sugestão de PV/CA/ataque pelas tabelas do DMG), **vincular ficha de NPC/inimigo ao bestiário**, **Ctrl+K** para monstros e **posições iniciais** no encontro salvo.

### Recompensas
- Sorteio de **gemas, arte e itens mágicos** dos montes; XP de NPCs e de missão por combate; entrega parcial; **conferir as tabelas de tesouro do DMG com o livro** (transcritas de PDF).

### Qualidade
- Verificação **em navegador** de todas as fases e medição real de desempenho com 40 tokens e 10 zonas (hoje só as funções puras são testadas).

## Tracking de combate: outras ideias

### Mapa no celular
- Gestos próprios no mapa de combate (pinça/zoom, arrastar token com o dedo, seleção de alvo e de área), layout de painéis para telas pequenas. A ficha já tem modo combate para celular; o mapa ainda não. Na V1 a verificação é só em desktop. (Já existe arrastar o token com ponteiro e `touch-action` no token; faltam pinça/zoom, seleção de área por toque e a verificação em aparelho real.)

### Aplicação sem o mestre online
- Rota de servidor (`/api/combate/aplicar`, padrão `exigirMestre`/admin SDK) para aplicar solicitações **fora da sessão**. Hoje a aprovação do mestre é obrigatória e acontece com ele online; só faz sentido se surgir caso de uso fora de sessão, e exigiria rever a regra de aprovação.

### Ideias soltas (não priorizadas)
- Configuração para o jogador desfazer a **própria** ação logo após aplicar (hoje o undo é do mestre).
- Replays e resumos narrativos gerados por IA a partir do log do combate.
- Compartilhar encontros e macros entre mestres (biblioteca pública), além da exportação/importação entre mesas do mesmo mestre.
- Modo "espectador" para jogadores ausentes.

## Como usar este arquivo
- Adicione a ideia com um título curto, o **porquê** e o que precisaria ser decidido.
- Ao priorizar, mova para um planejamento próprio e remova daqui (ou marque como "movido para `<arquivo>`").
- Isto é planejamento: não vai para a base de conhecimento como se já existisse.
