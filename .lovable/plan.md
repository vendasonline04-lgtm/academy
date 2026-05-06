# Publicar no subdomínio curso.simplifica-ai.com via GitHub → Hostinger

O projeto **já tem o workflow pronto** em `.github/workflows/deploy.yml`. Ele faz build do TanStack Start e envia via FTP para `/public_html/curso/` na Hostinger (pasta padrão de subdomínio). Não preciso editar código — só conectar GitHub, criar o subdomínio e cadastrar 3 secrets.

---

## Passo 1 — Conectar o projeto ao GitHub (no Lovable)

1. Lovable → **Connectors → GitHub → Connect project**.
2. Autorize o app do Lovable na sua conta/organização.
3. Clique **Create Repository**. O Lovable empurra todo o código (incluindo o workflow) para a branch `main`.

A partir daqui, todo push em `main` dispara deploy automático.

---

## Passo 2 — Criar o subdomínio na Hostinger

No hPanel da Hostinger:

1. **Domains → Subdomains**.
2. Subdomínio: `curso` (sob `simplifica-ai.com`).
3. **Document Root**: `public_html/curso` (mesmo caminho que o workflow já usa).
4. Salvar. DNS é criado automático; aguardar alguns minutos.

---

## Passo 3 — Pegar credenciais FTP da Hostinger

No hPanel → **Files → FTP Accounts**:

- Use a conta principal ou crie uma restrita à pasta `/public_html/curso`.
- Anote: **FTP Hostname**, **Username**, **Password**.

---

## Passo 4 — Cadastrar secrets no GitHub

No repositório criado → **Settings → Secrets and variables → Actions → New repository secret**. Crie exatamente estes 3 nomes (já referenciados no workflow):

- `FTP_HOST`
- `FTP_USER`
- `FTP_PASS`

---

## Passo 5 — Disparar o primeiro deploy

Faça qualquer pequena edição no Lovable (push automático) **ou** no GitHub vá em **Actions → "Deploy Lovable via FTP na Hostinger" → Run workflow**.

Acompanhe o log em **Actions**. Ao final, abra `https://curso.simplifica-ai.com`. Ative **Force HTTPS** no hPanel para SSL grátis (Let's Encrypt).

---

## Detalhes técnicos (referência)

- Workflow já configurado: Node 22, `npm ci --legacy-peer-deps`, `npm run build`, gera `.htaccess` SPA, faz upload de `dist/client/` para `/public_html/curso/`.
- Se a Hostinger exigir FTP sobre TLS, troco `protocol: ftp` por `ftps` no workflow.
- Não preciso alterar nenhum arquivo do código para isso funcionar — só preciso da sua aprovação para confirmar o caminho.
