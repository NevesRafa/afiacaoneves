# Ponte Pet — MVP de conexão entre freelancers e estabelecimentos de banho e tosa

Área nova do site **afiacoesneves.com.br** para conectar donos de banho e tosa a
tosadores/banhistas freelancers da região de Louveira, Campinas e entorno.

- **Frontend:** HTML + CSS + JavaScript puro (sem build, sem framework)
- **Banco/Auth:** Supabase (Postgres + Auth + RLS), cliente JS via CDN jsDelivr
- **Hospedagem:** Netlify (o site atual já publica esta pasta)
- **Público:** formulários anônimos, sem login
- **Admin:** login por e-mail/senha no Supabase Auth + painel de cruzamento

---

## 1. Estrutura de pastas

```
afiacaoneves-site/
├── index.html                     # site atual (recebeu o link e o destaque da Ponte Pet)
├── netlify.toml
├── _redirects                     # atalhos /ponte, /freela e /admin
├── robots.txt                     # bloqueia o painel nos buscadores
├── ponte-pet/
│   ├── index.html                 # página pública + formulário A + formulário B
│   ├── admin.html                 # login + painel administrativo
│   ├── privacidade.html           # política de privacidade / LGPD
│   ├── assets/
│   │   ├── config.js              # ← COLOQUE AQUI A URL E A ANON KEY DO SUPABASE
│   │   ├── shared.js              # Supabase, máscara, score, WhatsApp, clipboard
│   │   ├── app.js                 # envio dos dois formulários públicos
│   │   ├── admin.js               # login, vagas, matches e ações do painel
│   │   ├── styles.css             # visual da Ponte Pet (mobile-first)
│   │   ├── logo-ponte-pet.svg
│   │   └── favicon.svg
│   ├── sql/
│   │   └── schema.sql             # tabelas + constraints + RLS + admin
│   └── README.md                  # este arquivo
```

### Rotas

| Rota | Conteúdo |
|---|---|
| `/ponte-pet/` | Página pública com os dois formulários |
| `/ponte-pet/?form=freelancer` | Abre rolando no formulário de freelancer |
| `/ponte-pet/?form=dono` | Abre rolando no formulário de banho e tosa |
| `/ponte-pet/admin.html` | Painel administrativo |
| `/admin` | Atalho (redirect) para o painel |
| `/ponte` e `/freela` | Atalhos para a página pública |
| `/ponte-pet/privacidade.html` | Política de privacidade |

---

## 2. Configurar o Supabase (10 minutos)

### 2.1 Criar o projeto

1. Acesse <https://supabase.com> e crie um projeto gratuito.
2. Guarde a senha do banco.
3. Aguarde o provisionamento.

### 2.2 Criar as tabelas e as regras

1. No painel do Supabase, abra **SQL Editor → New query**.
2. Cole todo o conteúdo de `ponte-pet/sql/schema.sql`.
3. Clique em **Run**.
4. Confira em **Table Editor** se apareceram `freelancers`, `vagas` e `admins`.

O script cria:

- `public.freelancers` — cadastro público de profissionais
- `public.vagas` — pedidos públicos dos banhos e tosas (`status` padrão `aberta`)
- `public.admins` — quem pode ler/editar
- `public.is_admin()` — função usada pelas políticas
- RLS: `anon` só pode **INSERT**; `SELECT/UPDATE/DELETE` só para admin autenticado

### 2.3 Copiar as credenciais públicas

1. Vá em **Project Settings → API**.
2. Copie **Project URL** e **anon public**.
3. Abra `ponte-pet/assets/config.js` e preencha:

```js
export const SUPABASE_URL = "https://SEU-PROJETO.supabase.co";
export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...";
```

> A chave `anon` é pública por natureza. Quem protege os dados é o RLS do
> `schema.sql`. **Nunca** coloque a chave `service_role` no frontend.

### 2.4 Criar o usuário administrador

1. No Supabase, vá em **Authentication → Users → Add user**.
2. Informe o e-mail e uma senha forte.
3. Marque **Auto Confirm User** (ou confirme pelo e-mail).
4. Copie o **UUID** do usuário criado.
5. No **SQL Editor**, rode:

```sql
insert into public.admins (user_id)
values ('COLE-O-UUID-AQUI')
on conflict (user_id) do nothing;
```

Ou, pelo e-mail:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'admin@afiacoesneves.com.br'
on conflict (user_id) do nothing;
```

6. Acesse `/admin` e entre com esse e-mail e senha.

> Para liberar outra pessoa, repita o insert com o e-mail dela. Para remover,
> apague a linha correspondente em `public.admins`.

### 2.5 Ajustar a URL do site no Auth (recomendado)

Em **Authentication → URL Configuration**:

- **Site URL:** `https://afiacoesneves.com.br`
- **Redirect URLs:** `https://afiacoesneves.com.br/**`

Isso evita bloqueios de login em produção. Para testes locais, adicione também
`http://localhost:8000/**`.

---

## 3. Testar localmente

O projeto é 100% estático. Na raiz do repositório:

```bash
# Python (já vem no Windows/Mac/Linux na maioria dos casos)
python -m http.server 8000
```

Depois abra:

- Página pública: <http://localhost:8000/ponte-pet/>
- Painel: <http://localhost:8000/ponte-pet/admin.html>

> Abrir o arquivo com duplo clique (`file://`) **não funciona** porque os
> módulos JS e o Supabase precisam de HTTP. Use o servidor acima.

### Checklist rápido de teste

1. Envie um cadastro de freelancer com todos os campos.
2. Confira a linha em **Table Editor → freelancers**.
3. Envie um pedido de banho e tosa.
4. Confira a linha em **Table Editor → vagas** com `status = aberta`.
5. Entre em `/admin` com o usuário administrador.
6. Abra a vaga, confira o score e clique em **Chamar no WhatsApp**.
7. Clique em **Copiar resumo para o Dono** (com e sem telefone).
8. Altere o status da vaga para `em_andamento` e depois `fechada`.
9. Saia do painel e tente acessar `/admin` de novo: deve pedir login.
10. Tente ler `freelancers` ou `vagas` sem login (via console do navegador):
    o Supabase deve retornar vazio/erro por causa do RLS.

---

## 4. Como o match é calculado

O score é calculado no navegador do administrador, com os dados que o RLS já
liberou para ele. Escala de 0 a 100:

| Critério | Peso |
|---|---|
| Especialidades em comum | até 50 (proporção das exigidas) |
| Cidade/região compatível | até 25 (mesma cidade = 25; região = 15) |
| Material próprio | até 15 (quem tem material é priorizado) |
| Disponibilidade | até 10 (fim de semana ou data específica) |

- Se a vaga exigir material próprio e o freelancer não tiver, ele continua na
  lista, mas com score menor e um aviso vermelho.
- Por padrão, só aparecem perfis com **pelo menos uma especialidade em comum**.
  Há um checkbox para mostrar todos.
- O botão **Copiar resumo para o Dono** monta um texto formatado. O telefone só
  entra se a caixa “Incluir telefone no resumo” estiver marcada.

### Mensagem do WhatsApp

O botão **Chamar no WhatsApp** abre:

```
https://wa.me/55{whatsapp}?text=Olá {nome}, tudo bem? Surgiu uma vaga de
{especialidades} em {cidade_bairro} para {urgencia_data}, pagando
{pagamento_oferecido}. Você tem disponibilidade?
```

---

## 5. Segurança e LGPD

- Visitantes só podem **inserir**. Não conseguem listar, alterar ou apagar.
- O painel exige login e confere `public.is_admin()` antes de carregar dados.
- A tabela `admins` não tem política de acesso: só a função `SECURITY DEFINER`
  consegue consultá-la.
- O formulário exige o aceite de LGPD; o banco também tem `check (aceite_lgpd is true)`.
- O telefone do freelancer não aparece na página pública.

Limitações deste MVP (conscientes):

- Sem CAPTCHA/rate limit: se houver spam, adicionar Cloudflare Turnstile ou
  reCAPTCHA no formulário e uma Netlify Function de validação.
- Sem envio automático de e-mail: a Ponte Pet é avisada manualmente pelo
  WhatsApp (o formulário do estabelecimento já oferece esse atalho).
- Sem pagamentos: o combinado é direto entre o banho e tosa e o freelancer.
- Sem edição de perfil pelo freelancer: para o piloto, a equipe ajusta no
  Table Editor do Supabase se necessário.

---

## 6. Deploy no Netlify

O site atual já está na Netlify. Basta:

```bash
git add .
git commit -m "Adiciona Ponte Pet: cadastro de freelancers, chamados de banhos e tosas e painel admin"
git push
```

A Netlify publica a pasta raiz (`publish = "."` no `netlify.toml`), então
`/ponte-pet/` e `/admin` entram no ar automaticamente.

### Variáveis de ambiente

Não são necessárias: a URL e a `anon key` ficam em `assets/config.js` (público).
Se preferir, troque por variáveis de build no futuro, mas o site é estático e
não tem etapa de build hoje.

---

## 7. Integração com o site atual

Já foi feita em `index.html`:

- Barra de anúncio no topo com link para `/ponte-pet/`
- Link **Ponte Pet** no menu
- Bloco de destaque antes do CTA final
- Link no rodapé
- Atalhos em `_redirects` (`/ponte`, `/freela`, `/admin`)

Se quiser desativar a promoção na home, remova o bloco `<section class="ponte-promo">`
e os links correspondentes.

---

## 8. Próximos passos sugeridos

1. **Notificação automática** de novo chamado por e-mail/WhatsApp (Netlify Function
   + Resend/Evolution API).
2. **Rate limit + Turnstile** nos formulários públicos.
3. **Perfil editável** para o freelancer (magic link) e histórico de vagas.
4. **Métricas do piloto:** cadastros por cidade, tempo até a ponte, taxa de aceite.
5. **Termo de uso** separado e revisão jurídica da política de privacidade.

---

## 9. Solução de problemas

| Mensagem / sintoma | Causa provável | O que fazer |
|---|---|---|
| “Banco ainda não conectado” | `config.js` vazio ou com placeholders | Preencha `SUPABASE_URL` e `SUPABASE_ANON_KEY` |
| “A função is_admin não existe” | `schema.sql` não foi executado | Rode o arquivo inteiro no SQL Editor |
| “As tabelas ainda não foram criadas” | Mesmo caso acima | Confira em **Table Editor** se `freelancers` e `vagas` existem |
| “new row violates row-level security policy” | RLS/grants não aplicados | Rode o `schema.sql` novamente (ele recria as policies) |
| “Esta conta não tem permissão de administrador” | Usuário existe, mas não está em `public.admins` | Rode o `insert into public.admins ...` da seção 2.4 |
| “E-mail ou senha incorretos” | Usuário não criado ou senha errada | Crie/redefina em **Authentication → Users** |
| Painel abre vazio, sem erro | Sessão de outro projeto ou cache | Saia, limpe o storage do site e entre de novo |
| Formulário não envia nada | Abriu o arquivo via `file://` | Use `python -m http.server` e acesse por `http://localhost` |
| WhatsApp abre número errado | Número sem DDD ou com formatação estranha | O campo exige `(XX) 9XXXX-XXXX`; o painel normaliza para `55...` |

### Teste rápido das políticas

No console do navegador, **sem estar logado**, na página da Ponte Pet, tente:

```js
const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
const { SUPABASE_URL, SUPABASE_ANON_KEY } = await import('/ponte-pet/assets/config.js');
const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const { data, error } = await client.from('freelancers').select('*');
console.log(data, error);
```

O esperado é `data` vazio e/ou erro de permissão. Se retornar os cadastros,
reveja se o RLS está habilitado e se as policies foram criadas.

Com o admin logado, a mesma consulta deve retornar os registros.

