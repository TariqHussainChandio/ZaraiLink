-- An approved dealer or expert adds newer documents from Settings (maintainer decision, 2026-12-28).
--
-- A3b (20261012080000_applications.sql) let documents change only while the application was a draft or rejected, so
-- an approved account could not send a renewed licence. Now an approved, unsuspended dealer or expert may ADD files and
-- stays approved. They may not remove any: what the admin approved stays on record, so the delete policies, the delete
-- trigger and the storage delete policies are left as they were. Nothing changes while an application is under review.

-- May the caller add a document? The editable states of A3b, or an approved account that is not suspended.
create or replace function public.can_add_application_document()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
     where id = (select auth.uid())
       and role in ('dealer', 'expert')
       and not is_suspended
       and (account_status in ('approved', 'rejected')
            or (account_status = 'pending' and application_submitted_at is null))
  );
$$;

revoke execute on function public.can_add_application_document() from public, anon;
grant execute on function public.can_add_application_document() to authenticated;

-- The same question on the locked profile row, so an insert is still ordered against a submission (A3b, L1). Invoker:
-- the caller locks only their own row.
create or replace function public.lock_addable_application(_owner uuid)
returns boolean
language plpgsql
set search_path = public, pg_temp
as $$
declare
  locked public.profiles%rowtype;
begin
  select * into locked from public.profiles p where p.id = _owner for share;
  return found
     and locked.id = (select auth.uid())
     and locked.role in ('dealer', 'expert')
     and not locked.is_suspended
     and (locked.account_status in ('approved', 'rejected')
          or (locked.account_status = 'pending' and locked.application_submitted_at is null));
end;
$$;

revoke execute on function public.lock_addable_application(uuid) from public, anon;
grant execute on function public.lock_addable_application(uuid) to authenticated;

-- As in A3b, except for who may add: lock_addable_application instead of lock_editable_application.
create or replace function public.fill_application_document()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  -- The two tables name their owner column differently, and PL/pgSQL resolves a record field even in a branch that
  -- is not taken, so the owner is read by name.
  doc_owner uuid := (to_jsonb(new) ->> case tg_table_name when 'dealer_documents' then 'dealer_id' else 'expert_id' end)::uuid;
  doc_bucket text := case tg_table_name when 'dealer_documents' then 'dealer-documents' else 'expert-documents' end;
  found_object storage.objects%rowtype;
begin
  if current_user <> 'authenticated' then
    return new;
  end if;
  -- The policies say the same, but a before trigger runs ahead of them: answer "not yours, or locked" as such rather
  -- than as a missing file.
  if doc_owner is distinct from (select auth.uid()) or not public.lock_addable_application(doc_owner) then
    raise exception 'This application cannot be changed now' using errcode = '42501';
  end if;
  if (storage.foldername(new.storage_path))[1] is distinct from doc_owner::text then
    raise exception 'A document must be in your own folder' using errcode = '22023';
  end if;
  select * into found_object from storage.objects o
   where o.bucket_id = doc_bucket and o.name = new.storage_path and o.owner = doc_owner;
  if not found then
    raise exception 'No such uploaded file' using errcode = '22023';
  end if;
  new.mime_type := found_object.metadata ->> 'mimetype';
  new.size_bytes := (found_object.metadata ->> 'size')::bigint;
  -- The date is shown to the admin as when the file arrived, so it is the server's, never the client's.
  new.created_at := now();
  return new;
end;
$$;

revoke execute on function public.fill_application_document() from public, anon, authenticated;

alter policy "dealer_documents_insert_own" on public.dealer_documents
  with check ((dealer_id = (select auth.uid())) and ((select public.caller_role()) = 'dealer')
              and (select public.can_add_application_document()));
alter policy "expert_documents_insert_own" on public.expert_documents
  with check ((expert_id = (select auth.uid())) and ((select public.caller_role()) = 'expert')
              and (select public.can_add_application_document()));

alter policy "dealer_documents_owner_write" on storage.objects
  with check (
    (bucket_id = 'dealer-documents') and (owner = (select auth.uid()))
    and ((storage.foldername(name))[1] = ((select auth.uid()))::text)
    and ((select public.caller_role()) = 'dealer') and (select public.can_add_application_document())
  );
alter policy "expert_documents_owner_write" on storage.objects
  with check (
    (bucket_id = 'expert-documents') and (owner = (select auth.uid()))
    and ((storage.foldername(name))[1] = ((select auth.uid()))::text)
    and ((select public.caller_role()) = 'expert') and (select public.can_add_application_document())
  );
