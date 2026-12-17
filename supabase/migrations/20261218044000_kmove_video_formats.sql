-- A single private playlist contains both formats. Imports never set this editorial flag.
alter table public.kmove_videos add column is_short boolean not null default false;
grant select (is_short), update (is_short) on public.kmove_videos to authenticated;

-- Keep existing clients and the importer compatible. Null categories + null publish
-- is a format-only edit. A null format on normal reviews preserves each item's format.
create function public.kmove_review_video_formats(
  p_videos jsonb, p_categories text[], p_publish boolean, p_note text,
  p_pinned boolean, p_is_short boolean
) returns void language plpgsql security invoker set search_path = '' as $$
declare changed integer;
begin
  if private.is_kmove_instructor() is not true then raise insufficient_privilege; end if;
  if coalesce(jsonb_array_length(p_videos),0) not between 1 and 24 then
    raise exception 'invalid_selection';
  end if;
  if p_categories is null and p_publish is null then
    if p_is_short is null or p_note is not null or p_pinned is not null then
      raise exception 'invalid_format_edit';
    end if;
    update public.kmove_videos v set is_short=p_is_short, review_version=v.review_version+1
      from jsonb_to_recordset(p_videos) as t(id text, version integer)
      where v.video_id=t.id and v.review_version=t.version;
    get diagnostics changed = row_count;
    if changed <> jsonb_array_length(p_videos) then raise exception 'stale_review'; end if;
    return;
  end if;
  -- The existing review locks all selected rows and enforces category + version checks.
  perform public.kmove_review_videos(p_videos,p_categories,p_publish,p_note,p_pinned);
  if p_is_short is not null then
    update public.kmove_videos v set is_short=p_is_short
      from jsonb_to_recordset(p_videos) as t(id text)
      where v.video_id=t.id and v.is_short is distinct from p_is_short;
  end if;
end $$;
revoke all on function public.kmove_review_video_formats(jsonb,text[],boolean,text,boolean,boolean)
  from public,anon,authenticated;
grant execute on function public.kmove_review_video_formats(jsonb,text[],boolean,text,boolean,boolean)
  to authenticated;
notify pgrst, 'reload schema';
