-- Sistema de Feedbacks dos Usuários (Central Administrativa + Balão/Configurações)
-- Permite que usuários autenticados enviem sugestões, relatos de erro, melhorias de fluxo e elogios,
-- garantindo via RLS que apenas administradores da plataforma (platform_admin) leiam e gerenciem todos os feedbacks.

create table if not exists public.user_feedbacks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  user_email text not null,
  category text not null check (category in ('sugestao', 'bug', 'fluxo', 'elogio')),
  message text not null check (char_length(trim(message)) between 3 and 2000),
  status text not null default 'novo' check (status in ('novo', 'em_analise', 'resolvido')),
  app_context jsonb not null default '{}'::jsonb,
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_feedbacks_created_idx
  on public.user_feedbacks (created_at desc);

create index if not exists user_feedbacks_status_created_idx
  on public.user_feedbacks (status, created_at desc);

create index if not exists user_feedbacks_user_idx
  on public.user_feedbacks (user_id, created_at desc);

create or replace function private.touch_user_feedbacks_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists user_feedbacks_touch_updated_at on public.user_feedbacks;
create trigger user_feedbacks_touch_updated_at
before update on public.user_feedbacks
for each row execute function private.touch_user_feedbacks_updated_at();

alter table public.user_feedbacks enable row level security;

revoke all on public.user_feedbacks from public, anon, authenticated;
grant select, insert on public.user_feedbacks to authenticated;
grant update (status, admin_notes, updated_at) on public.user_feedbacks to authenticated;

drop policy if exists user_feedbacks_insert on public.user_feedbacks;
create policy user_feedbacks_insert on public.user_feedbacks
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and status = 'novo'
  and (select private.audit_account_enabled())
);

drop policy if exists user_feedbacks_select on public.user_feedbacks;
create policy user_feedbacks_select on public.user_feedbacks
for select to authenticated
using (
  (select private.is_platform_admin())
  or (user_id = (select auth.uid()) and (select private.audit_account_enabled()))
);

drop policy if exists user_feedbacks_admin_update on public.user_feedbacks;
create policy user_feedbacks_admin_update on public.user_feedbacks
for update to authenticated
using ((select private.is_platform_admin()))
with check ((select private.is_platform_admin()));
