## Objetivo

Na aba **Visualização** (fluxograma), persistir as posições das caixas (Tema/Módulo/Aula) que você arrastar, com um botão **Salvar** fixo no canto superior direito do canvas.

## Como vai funcionar

1. **Botão "Salvar layout"** posicionado em `position: absolute; top: 12px; right: 12px` dentro do canvas do `FlowBuilder`.
  - Fica **desabilitado** quando não há alterações pendentes.
  - Quando você arrasta uma caixa, o botão fica **ativo e destacado** (cor primária) com um ponto indicando "alterações não salvas".
  - Ao clicar, salva as posições e mostra toast "Layout salvo!".
2. **Persistência**: as posições `{nodeId: {x, y}}` são salvas em `localStorage` sob a chave `flow-layout-v1` (escopo por navegador/usuário). Sem mudança de schema no banco, sem latência de rede — instantâneo.
  - Ao recarregar a página, o `buildLayout` aplica as posições salvas por cima do layout calculado, mantendo cada caixa onde você deixou.
  - Caixas novas (criadas depois) usam o layout automático até serem arrastadas.
3. **Botão "Reorganizar"** (já existente) passa a também limpar o layout salvo do `localStorage`, voltando ao layout automático original.

## Arquivos alterados

- `src/components/FlowBuilder.tsx`:
  - Novo state `dirty: boolean` que vira `true` no `onMouseUp` quando uma caixa foi arrastada.
  - Novas funções `loadSavedPositions()` e `savePositions()` usando `localStorage`.
  - `load()` e `buildLayout` aplicam overrides salvos.
  - Botão **Salvar** flutuante no canto superior direito do canvas (acima do indicador de zoom).
  - `resetLayout` também remove o item do `localStorage`.

## Observação

Se mais tarde você quiser que o layout seja compartilhado entre dispositivos/usuários, eu adiciono colunas `pos_x`/`pos_y` em `categories`/`modules`/`lessons` (ou uma tabela `flow_layouts`) e troco o storage. Por ora, `localStorage` resolve o pedido de forma rápida e sem risco. Acrescente: salve todas as caixas criadas na aba visualização, tb para aba conteúdo