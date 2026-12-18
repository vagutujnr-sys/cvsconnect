drop policy if exists posts_update_signed_in on public.posts;
create policy posts_update_signed_in on public.posts
  for update to authenticated using (
    author_member_id = (select private.current_member_id())
    or (select private.can_moderate())
  ) with check (
    status in ('published', 'hidden', 'removed')
  );

create or replace function public.protect_post_moderation_fields()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not private.can_moderate() and (
    not (
      old.author_member_id = private.current_member_id()
      and old.status = 'published'
      and new.status = 'removed'
      and new.id is not distinct from old.id
      and new.author_user_id is not distinct from old.author_user_id
      and new.author_member_id is not distinct from old.author_member_id
      and new.is_official is not distinct from old.is_official
      and new.is_pinned is not distinct from old.is_pinned
      and new.is_reported is not distinct from old.is_reported
      and new.created_at is not distinct from old.created_at
      and new.title is not distinct from old.title
      and new.body is not distinct from old.body
      and new.category is not distinct from old.category
      and new.likes_count is not distinct from old.likes_count
    ) and (
      new.id is distinct from old.id
      or new.author_user_id is distinct from old.author_user_id
      or new.author_member_id is distinct from old.author_member_id
      or new.is_official is distinct from old.is_official
      or new.is_pinned is distinct from old.is_pinned
      or new.is_reported is distinct from old.is_reported
      or new.status is distinct from old.status
      or new.created_at is distinct from old.created_at
      or new.title is distinct from old.title
      or new.body is distinct from old.body
      or new.category is distinct from old.category
    )
  ) then
    raise exception 'Only Council moderators may change post content or moderation fields';
  end if;
  return new;
end;
$$;
