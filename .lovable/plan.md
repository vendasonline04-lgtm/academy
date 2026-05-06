## Objetivo

Garantir que Temas, Módulos e Aulas criados no fluxograma (aba Visualização) apareçam imediatamente visíveis na aba Conteúdo.

## Diagnóstico

`onRefresh={reload}` já recarrega as 3 tabelas após cada save no FlowBuilder, então os dados chegam ao state. O problema é que a coluna "Módulos" só aparece quando há `selectedCat`, e "Aulas" só com `selectedMod`. Se o tema/módulo pai nunca foi clicado, o item recém-criado parece sumir.

## Mudanças

### 1. `src/components/FlowBuilder.tsx`
- Ampliar a assinatura de `onRefresh`:
  ```ts
  onRefresh?: (created?: {
    kind: "category" | "module" | "lesson";
    id: string;
    categoryId?: string;
    moduleId?: string;
  }) => void | Promise<void>
  ```
- Em `handleSave`, trocar cada `insert(...)` por `insert(...).select("id").single()` para capturar o id criado, e chamar `onRefresh({ kind, id, categoryId, moduleId })` com a hierarquia correta.
- Em edits e em `handleDelete`, chamar `onRefresh()` sem payload (comportamento atual).

### 2. `src/routes/admin.tsx`
- Criar wrapper `reloadAndFocus`:
  ```ts
  const reloadAndFocus = async (created?: {...}) => {
    await reload();
    if (created?.kind === "category") { setSelectedCat(created.id); setSelectedMod(null); }
    if (created?.kind === "module")   { setSelectedCat(created.categoryId!); setSelectedMod(created.id); }
    if (created?.kind === "lesson")   { setSelectedCat(created.categoryId!); setSelectedMod(created.moduleId!); }
  };
  ```
- Passar para `<FlowBuilder onRefresh={reloadAndFocus} />`.

## Resultado

- Criar tema no fluxograma → aba Conteúdo já mostra o tema selecionado.
- Criar módulo → tema pai pré-selecionado, módulo visível e destacado.
- Criar aula → tema + módulo pré-selecionados, aula visível na coluna direita.
- Nenhuma mudança de banco, RLS ou nova tabela.
