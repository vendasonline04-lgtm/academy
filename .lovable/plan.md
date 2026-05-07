Eu recarreguei a prévia do projeto agora e ela abriu corretamente. A rota `/admin` redirecionou para a tela de login `ÁreaMembros`, o que é esperado quando a sessão não está autenticada.

O que está acontecendo: quando seu computador fica offline, o iframe da prévia do Lovable pode manter uma tela antiga/cacheada, inclusive a mensagem de “Publish or update...”. O servidor da prévia está rodando sem erros; então o problema mais provável é cache/estado do navegador após reconexão, não uma quebra da aplicação em si.

Plano para resolver de forma mais definitiva:

1. Adicionar uma recuperação automática no app quando a internet voltar
   - Detectar o evento `online` do navegador.
   - Se o projeto estiver rodando dentro da prévia do Lovable e a página tiver ficado offline, forçar uma única recarga controlada quando a conexão voltar.
   - Evitar loop infinito de reload usando `sessionStorage` com marcador temporário.

2. Limpar caches problemáticos do navegador na inicialização da prévia
   - No boot do app, remover caches da `CacheStorage` quando estiver no ambiente de prévia.
   - Tentar cancelar service workers antigos do mesmo domínio, caso algum tenha ficado registrado por versões anteriores ou por cache do navegador.
   - Fazer isso de forma segura: se o navegador não suportar a API, o app continua carregando normalmente.

3. Adicionar metatags anti-cache no `index.html`
   - Incluir `Cache-Control`, `Pragma` e `Expires` para reduzir a chance do navegador reaproveitar uma tela antiga depois de ficar offline.
   - Isso ajuda principalmente no ambiente de preview/editor.

4. Melhorar a tela de carregamento/erro de autenticação
   - Garantir que, ao acessar `/admin` sem sessão ativa, o usuário seja redirecionado para `/auth` sem ficar preso em “Carregando...”.
   - Manter o comportamento atual de segurança: área admin continua protegida.

5. Validar após a alteração
   - Abrir `/admin` na prévia.
   - Confirmar que redireciona para login quando deslogado.
   - Confirmar que não há erros no console.
   - Simular reconexão/reload e garantir que a tela antiga não fique presa.

Arquivos que pretendo alterar:

- `index.html`
- `src/main.tsx`
- possivelmente `src/routes/__root.tsx` ou a rota/admin, somente se a proteção de rota estiver contribuindo para a tela presa.

Não vou mexer no deploy da Hostinger, no banco de dados, nem nas configurações de domínio para essa correção.

<lov-actions>
<lov-link url="https://docs.lovable.dev/tips-tricks/troubleshooting">Troubleshooting docs</lov-link>
</lov-actions>