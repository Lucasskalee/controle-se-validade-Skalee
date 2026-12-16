-- Suporte a averiguação (check-in de conferência) em validity_products
-- Permite marcar que um produto foi conferido na gôndola sem excluir o registro, preservando o histórico para toda a equipe.

alter table public.validity_products
  add column if not exists verified_at timestamptz,
  add column if not exists verified_by_email text;

create index if not exists validity_products_verified_at_idx
  on public.validity_products (verified_at)
  where completed_at is null;

create index if not exists validity_products_completed_at_idx
  on public.validity_products (completed_at desc)
  where completed_at is not null;
