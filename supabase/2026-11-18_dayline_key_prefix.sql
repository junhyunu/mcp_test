-- dayLine: 새 Claude 연결 키 앞부분을 slk_ → dlk_ 로, 키 이름은 꼭 받기 (2026-11-18)
-- 지우는 것 없음. create_api_key 함수만 바꾼다.
-- 키는 전체 값의 sha256 으로 찾으므로 이미 만든 slk_ 키도 그대로 쓸 수 있다.

create or replace function public.create_api_key(p_label text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v text := public.current_member();
  k text;
begin
  if v is null then raise exception '팀원으로 등록된 계정만 키를 만들 수 있습니다'; end if;
  if nullif(btrim(p_label), '') is null then raise exception '키 이름을 적어 주세요'; end if;
  if (select count(*) from public.api_keys where member = v and revoked_at is null) >= 5 then
    raise exception '살아 있는 키는 5개까지입니다. 안 쓰는 키를 폐기하세요';
  end if;
  k := 'dlk_' || translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
  insert into public.api_keys (member, key_hash, label)
  values (v, encode(extensions.digest(k, 'sha256'), 'hex'), left(btrim(p_label), 40));
  return k;
end $$;
