-- ============================================================
-- VALENTINA LEARNING HUB — Schema completo
-- Execute no SQL Editor do novo projeto Supabase
-- ============================================================

-- ── Enums ────────────────────────────────────────────────────
create type public.access_tier as enum ('free', 'basic', 'premium');
create type public.app_role    as enum ('admin', 'student');

-- ── Tabelas ──────────────────────────────────────────────────

create table public.profiles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  full_name  text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id)
);

create table public.user_roles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       public.app_role not null,
  created_at timestamptz not null default now(),
  unique(user_id, role)
);

create table public.user_subscriptions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  tier             public.access_tier not null default 'free',
  status           text not null default 'active',
  payment_provider text,
  external_id      text,
  started_at       timestamptz not null default now(),
  expires_at       timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique(user_id)
);

create table public.allowed_emails (
  id                uuid primary key default gen_random_uuid(),
  email             text not null,
  tier              public.access_tier not null default 'basic',
  status            text not null default 'active',
  external_order_id text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique(email)
);

create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  slug        text not null unique,
  description text,
  cover_url   text,
  access_tier public.access_tier not null default 'free',
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.modules (
  id                uuid primary key default gen_random_uuid(),
  category_id       uuid not null references public.categories(id) on delete cascade,
  title             text not null,
  description       text,
  cover_url         text,
  access_tier       public.access_tier not null default 'free',
  sort_order        integer not null default 0,
  unlock_delay_days integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table public.lessons (
  id               uuid primary key default gen_random_uuid(),
  category_id      uuid not null references public.categories(id) on delete cascade,
  module_id        uuid references public.modules(id) on delete set null,
  title            text not null,
  description      text,
  panda_embed_url  text not null,
  duration_seconds integer,
  access_tier      public.access_tier not null default 'free',
  published        boolean not null default false,
  sort_order       integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.lesson_progress (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  lesson_id    uuid not null references public.lessons(id) on delete cascade,
  completed_at timestamptz not null default now(),
  unique(user_id, lesson_id)
);

create table public.lesson_favorites (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  lesson_id  uuid not null references public.lessons(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(user_id, lesson_id)
);

create table public.lesson_comments (
  id         uuid primary key default gen_random_uuid(),
  lesson_id  uuid not null references public.lessons(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  parent_id  uuid references public.lesson_comments(id) on delete cascade,
  body       text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.lesson_admin_notes (
  id         uuid primary key default gen_random_uuid(),
  lesson_id  uuid not null references public.lessons(id) on delete cascade,
  body       text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.lesson_resources (
  id         uuid primary key default gen_random_uuid(),
  lesson_id  uuid not null references public.lessons(id) on delete cascade,
  title      text not null,
  url        text not null,
  kind       text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- ── Funções ──────────────────────────────────────────────────

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  );
$$;

create or replace function public.get_user_tier(_user_id uuid)
returns public.access_tier language sql security definer stable as $$
  select coalesce(
    (select tier from public.user_subscriptions
     where user_id = _user_id and status = 'active'
     order by created_at desc limit 1),
    'free'::public.access_tier
  );
$$;

create or replace function public.tier_allows(_user_id uuid, _required public.access_tier)
returns boolean language sql security definer stable as $$
  select case _required
    when 'free'    then true
    when 'basic'   then public.get_user_tier(_user_id) in ('basic','premium')
    when 'premium' then public.get_user_tier(_user_id) = 'premium'
    else false
  end;
$$;

create or replace function public.is_email_allowed(_email text)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.allowed_emails
    where lower(email) = lower(_email) and status = 'active'
  );
$$;

-- Trigger: cria profile + subscription automático ao cadastrar
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
declare
  _allowed record;
begin
  -- Cria perfil
  insert into public.profiles(user_id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (user_id) do nothing;

  -- Verifica whitelist e cria subscription se encontrar
  select * into _allowed
  from public.allowed_emails
  where lower(email) = lower(new.email) and status = 'active'
  limit 1;

  if found then
    insert into public.user_subscriptions(user_id, tier, status, payment_provider, external_id)
    values (new.id, _allowed.tier, 'active', 'cackto', _allowed.external_order_id)
    on conflict (user_id) do update
      set tier = excluded.tier,
          status = 'active',
          updated_at = now();

    -- Marca papel de student
    insert into public.user_roles(user_id, role)
    values (new.id, 'student')
    on conflict do nothing;
  else
    -- Usuário free
    insert into public.user_subscriptions(user_id, tier, status)
    values (new.id, 'free', 'active')
    on conflict (user_id) do nothing;
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ── RLS ──────────────────────────────────────────────────────

alter table public.profiles           enable row level security;
alter table public.user_roles         enable row level security;
alter table public.user_subscriptions enable row level security;
alter table public.allowed_emails     enable row level security;
alter table public.categories         enable row level security;
alter table public.modules            enable row level security;
alter table public.lessons            enable row level security;
alter table public.lesson_progress    enable row level security;
alter table public.lesson_favorites   enable row level security;
alter table public.lesson_comments    enable row level security;
alter table public.lesson_admin_notes enable row level security;
alter table public.lesson_resources   enable row level security;

-- profiles
create policy "users read own profile"    on public.profiles for select using (auth.uid() = user_id);
create policy "users update own profile"  on public.profiles for update using (auth.uid() = user_id);
create policy "admin read all profiles"   on public.profiles for select using (public.has_role(auth.uid(), 'admin'));

-- user_roles
create policy "users read own role"       on public.user_roles for select using (auth.uid() = user_id);
create policy "admin manage roles"        on public.user_roles for all using (public.has_role(auth.uid(), 'admin'));

-- user_subscriptions
create policy "users read own sub"        on public.user_subscriptions for select using (auth.uid() = user_id);
create policy "admin manage subs"         on public.user_subscriptions for all using (public.has_role(auth.uid(), 'admin'));

-- allowed_emails
create policy "admin manage allowed"      on public.allowed_emails for all using (public.has_role(auth.uid(), 'admin'));

-- categories (leitura pública, escrita admin)
create policy "anyone read categories"    on public.categories for select using (true);
create policy "admin manage categories"   on public.categories for all using (public.has_role(auth.uid(), 'admin'));

-- modules
create policy "anyone read modules"       on public.modules for select using (true);
create policy "admin manage modules"      on public.modules for all using (public.has_role(auth.uid(), 'admin'));

-- lessons
create policy "anyone read published"     on public.lessons for select using (published = true);
create policy "admin manage lessons"      on public.lessons for all using (public.has_role(auth.uid(), 'admin'));

-- lesson_progress
create policy "users manage own progress" on public.lesson_progress for all using (auth.uid() = user_id);
create policy "admin read progress"       on public.lesson_progress for select using (public.has_role(auth.uid(), 'admin'));

-- lesson_favorites
create policy "users manage own favs"     on public.lesson_favorites for all using (auth.uid() = user_id);

-- lesson_comments
create policy "users read comments"       on public.lesson_comments for select using (true);
create policy "users manage own comments" on public.lesson_comments for insert with check (auth.uid() = user_id);
create policy "users delete own comments" on public.lesson_comments for delete using (auth.uid() = user_id);
create policy "admin manage comments"     on public.lesson_comments for all using (public.has_role(auth.uid(), 'admin'));

-- lesson_admin_notes
create policy "admin manage notes"        on public.lesson_admin_notes for all using (public.has_role(auth.uid(), 'admin'));
create policy "users read notes"          on public.lesson_admin_notes for select using (auth.uid() is not null);

-- lesson_resources
create policy "anyone read resources"     on public.lesson_resources for select using (true);
create policy "admin manage resources"    on public.lesson_resources for all using (public.has_role(auth.uid(), 'admin'));

-- ── Storage ──────────────────────────────────────────────────

insert into storage.buckets (id, name, public) values ('covers', 'covers', true);
insert into storage.buckets (id, name, public) values ('lesson-files', 'lesson-files', false);

create policy "public read covers"
  on storage.objects for select using (bucket_id = 'covers');

create policy "admin upload covers"
  on storage.objects for insert
  with check (bucket_id = 'covers' and public.has_role(auth.uid(), 'admin'));

create policy "admin delete covers"
  on storage.objects for delete
  using (bucket_id = 'covers' and public.has_role(auth.uid(), 'admin'));

create policy "authenticated read lesson-files"
  on storage.objects for select
  using (bucket_id = 'lesson-files' and auth.role() = 'authenticated');

create policy "admin upload lesson-files"
  on storage.objects for insert
  with check (bucket_id = 'lesson-files' and public.has_role(auth.uid(), 'admin'));

create policy "admin delete lesson-files"
  on storage.objects for delete
  using (bucket_id = 'lesson-files' and public.has_role(auth.uid(), 'admin'));
