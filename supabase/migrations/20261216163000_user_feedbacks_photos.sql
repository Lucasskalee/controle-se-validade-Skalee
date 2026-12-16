-- Suporte opcional a foto/print nos feedbacks dos usuários (Supabase Storage privado)
-- Permite que usuários anexem print ou foto do problema/sugestão e que apenas o autor e administradores (platform_admin) visualizem.

alter table public.user_feedbacks
  add column if not exists photo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'feedback-photos',
  'feedback-photos',
  false,
  1572864,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types,
    updated_at = now();

drop policy if exists "feedback_photos_insert_own" on storage.objects;
create policy "feedback_photos_insert_own"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'feedback-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select private.audit_account_enabled())
);

drop policy if exists "feedback_photos_select_owner_or_admin" on storage.objects;
create policy "feedback_photos_select_owner_or_admin"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'feedback-photos'
  and (
    (select private.is_platform_admin())
    or (
      (storage.foldername(name))[1] = (select auth.uid())::text
      and (select private.audit_account_enabled())
    )
  )
);

drop policy if exists "feedback_photos_delete_owner_or_admin" on storage.objects;
create policy "feedback_photos_delete_owner_or_admin"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'feedback-photos'
  and (
    (select private.is_platform_admin())
    or (
      (storage.foldername(name))[1] = (select auth.uid())::text
      and (select private.audit_account_enabled())
    )
  )
);
