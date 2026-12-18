-- Permite que administradores (platform_admin) também excluam registros de public.validity_products,
-- mantendo a restrição para visualizadores (Viewers cannot delete validity products) e a regra de autoria
-- para os demais usuários dentro do escopo de acesso.

drop policy if exists "validity_products_delete_own_by_access_scope" on public.validity_products;
create policy "validity_products_delete_own_by_access_scope"
on public.validity_products
for delete
to authenticated
using (
  (select private.is_platform_admin())
  or (
    ((select auth.uid()) = user_id)
    and private.can_access_validity_product_fast(id, supplier_code, brand_id)
  )
);
