alter table messages add column if not exists speaker_id text not null default '';
alter table messages add column if not exists speaker_name text not null default '';
alter table messages add column if not exists present_character_ids jsonb not null default '[]'::jsonb;
alter table messages add column if not exists inner_thoughts text not null default '';
alter table messages add column if not exists kind text not null default '';
alter table messages add column if not exists client_message_id text not null default '';

alter table rooms add column if not exists pending_speaker_ids jsonb not null default '[]'::jsonb;

create table if not exists user_meta (
  owner text primary key,
  seeded_sample boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists app_secrets (
  name text primary key,
  value text not null,
  created_at timestamptz not null default now()
);

create unique index if not exists messages_client_id_idx
  on messages (room_id, client_message_id)
  where client_message_id <> '';

update messages m
set present_character_ids = r.on_stage_ids
from rooms r
where m.room_id = r.id
  and m.present_character_ids = '[]'::jsonb;

update messages
set kind = case
  when role = 'user' then 'user'
  when role = 'system' then 'notice'
  else 'director'
end
where kind = '';

update messages
set speaker_id = case when role = 'user' then 'heroine' else 'director' end,
    speaker_name = case when role = 'user' then '小志' else '场控' end
where speaker_id = '';
