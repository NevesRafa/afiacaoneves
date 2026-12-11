-- ============================================================================
-- Ponte Pet — schema Supabase (Postgres)
-- Rode este arquivo inteiro no SQL Editor do seu projeto Supabase.
--
-- Resultado:
--   • public.freelancers  → cadastro público (INSERT anônimo)
--   • public.vagas        → pedidos dos banhos e tosas (INSERT anônimo)
--   • public.admins       → lista de administradores (sem acesso pelo site)
--   • RLS: anon só INSERT; SELECT/UPDATE/DELETE apenas admin autenticado.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tabelas
-- ----------------------------------------------------------------------------

create table if not exists public.freelancers (
  id uuid primary key default gen_random_uuid(),

  nome text not null check (length(trim(nome)) between 2 and 120),

  -- Guardamos com máscara para facilitar a leitura no painel.
  -- A validação aceita (XX) 9XXXX-XXXX e exige 11 dígitos com o 9 na posição 3.
  whatsapp text not null check (
    regexp_replace(whatsapp, '\D', '', 'g') ~ '^[0-9]{11}$'
    and substring(regexp_replace(whatsapp, '\D', '', 'g') from 3 for 1) = '9'
  ),

  cidade_base text not null check (length(trim(cidade_base)) between 2 and 80),
  regioes_atendidas text not null check (length(trim(regioes_atendidas)) between 2 and 140),

  especialidades text[] not null check (
    cardinality(especialidades) > 0
    and especialidades <@ array[
      'Banho/Secagem',
      'Tosa Higiênica',
      'Tosa Máquina',
      'Tosa Tesoura',
      'Raças Grandes',
      'Felinos'
    ]::text[]
  ),

  experiencia text not null check (
    experiencia in ('Menos de 1 ano', '1 a 3 anos', 'Mais de 3 anos')
  ),

  material_proprio text[] not null check (
    cardinality(material_proprio) > 0
    and material_proprio <@ array[
      'Tenho máquina/lâminas',
      'Tenho tesouras',
      'Não tenho (uso do local)'
    ]::text[]
  ),

  dias_disponiveis text[] not null check (
    cardinality(dias_disponiveis) > 0
    and dias_disponiveis <@ array[
      'Seg a Sex',
      'Sábado',
      'Domingo',
      'Qualquer dia (com aviso prévio)'
    ]::text[]
  ),

  modelo_preferido text not null check (
    modelo_preferido in ('Diária fixa', 'Porcentagem', 'Ambos')
  ),

  pretensao_diaria text check (
    pretensao_diaria is null or length(trim(pretensao_diaria)) between 1 and 60
  ),
  instagram_portfolio text check (
    instagram_portfolio is null or length(trim(instagram_portfolio)) between 1 and 120
  ),

  aceite_lgpd boolean not null default false check (aceite_lgpd is true),
  created_at timestamptz not null default now()
);

create table if not exists public.vagas (
  id uuid primary key default gen_random_uuid(),

  nome_petshop text not null check (length(trim(nome_petshop)) between 2 and 120),
  nome_responsavel text not null check (length(trim(nome_responsavel)) between 2 and 120),

  whatsapp text not null check (
    regexp_replace(whatsapp, '\D', '', 'g') ~ '^[0-9]{11}$'
    and substring(regexp_replace(whatsapp, '\D', '', 'g') from 3 for 1) = '9'
  ),

  cidade_bairro text not null check (length(trim(cidade_bairro)) between 2 and 120),

  urgencia_data text not null check (
    urgencia_data in ('Hoje/Amanhã (Urgente)', 'Este fim de semana', 'Data específica')
  ),

  data_especifica date,

  especialidades_necessarias text[] not null check (
    cardinality(especialidades_necessarias) > 0
    and especialidades_necessarias <@ array[
      'Banho/Secagem',
      'Tosa Higiênica',
      'Tosa Máquina',
      'Tosa Tesoura',
      'Raças Grandes',
      'Felinos'
    ]::text[]
  ),

  exige_material text not null check (
    exige_material in ('Sim, precisa levar', 'Não, fornecemos aqui', 'Tanto faz')
  ),

  pagamento_oferecido text not null check (
    length(trim(pagamento_oferecido)) between 2 and 80
  ),

  observacoes text check (
    observacoes is null or length(observacoes) <= 700
  ),

  aceite_lgpd boolean not null default false check (aceite_lgpd is true),

  status text not null default 'aberta' check (
    status in ('aberta', 'em_andamento', 'fechada')
  ),

  created_at timestamptz not null default now(),

  -- Se escolheu "Data específica", a data é obrigatória.
  constraint vagas_data_especifica_check check (
    urgencia_data <> 'Data específica' or data_especifica is not null
  )
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. Índices úteis para o painel
-- ----------------------------------------------------------------------------

create index if not exists freelancers_created_at_idx on public.freelancers (created_at desc);
create index if not exists freelancers_cidade_idx on public.freelancers (lower(cidade_base));
create index if not exists freelancers_especialidades_idx on public.freelancers using gin (especialidades);

create index if not exists vagas_created_at_idx on public.vagas (created_at desc);
create index if not exists vagas_status_idx on public.vagas (status);
create index if not exists vagas_cidade_idx on public.vagas (lower(cidade_bairro));

-- ----------------------------------------------------------------------------
-- 3. Função que identifica o administrador
-- ----------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admins
    where user_id = auth.uid()
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- ----------------------------------------------------------------------------
-- 4. Row Level Security (RLS)
-- ----------------------------------------------------------------------------

alter table public.freelancers enable row level security;
alter table public.vagas enable row level security;
alter table public.admins enable row level security;

-- freelancers: qualquer visitante pode INSERIR; ninguém anônimo pode LER.
drop policy if exists "freelancers_public_insert" on public.freelancers;
create policy "freelancers_public_insert"
  on public.freelancers
  for insert
  to anon, authenticated
  with check (aceite_lgpd is true);

drop policy if exists "freelancers_admin_select" on public.freelancers;
create policy "freelancers_admin_select"
  on public.freelancers
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "freelancers_admin_update" on public.freelancers;
create policy "freelancers_admin_update"
  on public.freelancers
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "freelancers_admin_delete" on public.freelancers;
create policy "freelancers_admin_delete"
  on public.freelancers
  for delete
  to authenticated
  using (public.is_admin());

-- vagas: qualquer visitante pode INSERIR (sempre como "aberta").
drop policy if exists "vagas_public_insert" on public.vagas;
create policy "vagas_public_insert"
  on public.vagas
  for insert
  to anon, authenticated
  with check (aceite_lgpd is true and status = 'aberta');

drop policy if exists "vagas_admin_select" on public.vagas;
create policy "vagas_admin_select"
  on public.vagas
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "vagas_admin_update" on public.vagas;
create policy "vagas_admin_update"
  on public.vagas
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "vagas_admin_delete" on public.vagas;
create policy "vagas_admin_delete"
  on public.vagas
  for delete
  to authenticated
  using (public.is_admin());

-- admins: sem políticas = nenhum acesso direto pelo site.
-- A função is_admin() (security definer) é a única leitora.

-- ----------------------------------------------------------------------------
-- 5. Grants
--    RLS continua sendo a barreira real; os grants só liberam a operação.
-- ----------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;

-- Visitantes: apenas INSERT.
grant insert on public.freelancers to anon, authenticated;
grant insert on public.vagas to anon, authenticated;

-- Administradores autenticados: leitura e edição (RLS filtra is_admin).
grant select, update, delete on public.freelancers to authenticated;
grant select, update, delete on public.vagas to authenticated;

-- Admins não precisam (e não devem) ler a tabela public.admins pelo site.
revoke all on public.admins from anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. Promover a conta administradora
-- ----------------------------------------------------------------------------
-- PASSO 1: crie o usuário em Authentication → Users → Add user
--          (informe e-mail e senha; marque "Auto Confirm User").
--
-- PASSO 2: rode o comando abaixo trocando pelo e-mail do administrador:
--
--   insert into public.admins (user_id)
--   select id from auth.users where email = 'admin@afiacoesneves.com.br'
--   on conflict (user_id) do nothing;
--
-- Para conceder acesso a mais de uma pessoa, repita o insert com o e-mail dela.
-- Para remover o acesso:
--   delete from public.admins
--   where user_id = (select id from auth.users where email = 'admin@afiacoesneves.com.br');
-- ----------------------------------------------------------------------------

-- Recarrega o cache do PostgREST para o painel enxergar as tabelas na hora.
notify pgrst, 'reload schema';
