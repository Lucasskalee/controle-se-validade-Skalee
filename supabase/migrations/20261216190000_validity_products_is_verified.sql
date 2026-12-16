-- Coluna booleana is_verified em validity_products
-- Garante validação explícita com true/false compartilhada entre todos os usuários e plataformas (PC e celular).

alter table public.validity_products
  add column if not exists is_verified boolean not null default false;

update public.validity_products
  set is_verified = true
  where verified_at is not null
    and is_verified is distinct from true;

create index if not exists validity_products_is_verified_idx
  on public.validity_products (is_verified)
  where completed_at is null;
