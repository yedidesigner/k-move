-- V1 computes unlocks and vested targets across the whole account table. Reject a
-- class-only write until all consumers can resolve the correct enrollment scope.
-- A raised exception also rolls back any earlier changes in the calling RPC.
create or replace function private.kmove_quest_guard_settings_scope()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.scope_key is distinct from 'global' then
    raise exception 'quest_class_scope_not_supported' using errcode = '22023';
  end if;
  if jsonb_typeof(new.config) is distinct from 'object'
    or not (new.config ?& array['bookshelf_cols', 'bookshelf_rows', 'resource_points',
      'glossary_points', 'assignment_points', 'portfolio_milestones', 'future_spaces'])
    or jsonb_typeof(new.config->'portfolio_milestones') is distinct from 'array'
    or jsonb_typeof(new.config->'future_spaces') is distinct from 'array' then
    raise exception 'quest_invalid_settings' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(array['bookshelf_cols','bookshelf_rows','resource_points',
      'glossary_points','assignment_points','glossary_read_seconds','resource_read_seconds']) as f
    where jsonb_typeof(new.config->f) is distinct from 'number' or new.config->>f !~ '^[0-9]+$'
      or (new.config->>f)::int < case when f in ('bookshelf_cols','bookshelf_rows',
        'resource_read_seconds','glossary_read_seconds') then 1 else 0 end
  ) then
    raise exception 'quest_invalid_settings_value' using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function private.kmove_quest_guard_settings_scope() from public, anon, authenticated;
create trigger kmove_quest_guard_settings_scope before insert or update
on private.kmove_quest_settings for each row execute function private.kmove_quest_guard_settings_scope();
