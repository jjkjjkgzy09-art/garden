create table if not exists scripts (
  id text primary key,
  owner text not null,
  title text not null,
  cover_color text not null default '#8b3a3a',
  cover_image text not null default '',
  tags text not null default '',
  worldbuilding text not null default '',
  hidden_plot text not null default '',
  heroine_name text not null default '',
  heroine_identity text not null default '',
  heroine_personality text not null default '',
  heroine_goals text not null default '',
  heroine_avatar text not null default '',
  writing_style text not null default '',
  opening_scene text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists scripts_owner_idx on scripts (owner, updated_at desc);

create table if not exists characters (
  id text primary key,
  script_id text not null references scripts(id) on delete cascade,
  owner text not null,
  name text not null,
  title text not null default '',
  faction text not null default '配角',
  color text not null default '#c4a574',
  avatar text not null default '',
  appearance text not null default '',
  personality text not null default '',
  speech text not null default '',
  secrets text not null default '',
  relationships text not null default '',
  default_on_stage boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists characters_script_idx on characters (script_id, sort_order);

create table if not exists rooms (
  id text primary key,
  script_id text not null references scripts(id) on delete cascade,
  owner text not null,
  name text not null,
  on_stage_ids jsonb not null default '[]'::jsonb,
  scene_note text not null default '',
  memory_events text not null default '',
  memory_relations text not null default '',
  memory_foreshadow text not null default '',
  background_image text not null default '',
  bg_dim integer not null default 62,
  bg_blur integer not null default 0,
  heroine_name text not null default '',
  heroine_identity text not null default '',
  heroine_personality text not null default '',
  heroine_goals text not null default '',
  heroine_avatar text not null default '',
  worldbuilding text not null default '',
  writing_style text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rooms_script_idx on rooms (script_id, updated_at desc);

create table if not exists messages (
  id text primary key,
  room_id text not null references rooms(id) on delete cascade,
  owner text not null,
  role text not null,
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists messages_room_idx on messages (room_id, created_at);

create table if not exists settings (
  owner text primary key,
  provider text not null default 'deepseek',
  base_url text not null default 'https://api.deepseek.com/v1',
  api_key text not null default '',
  model text not null default 'deepseek-chat',
  temperature real not null default 0.85,
  max_tokens integer not null default 2400,
  updated_at timestamptz not null default now()
);

create table if not exists media (
  id text primary key,
  owner text not null,
  mime text not null,
  bytes bytea not null,
  created_at timestamptz not null default now()
);

create index if not exists media_owner_idx on media (owner);

create table if not exists script_relationships (
  id text primary key,
  script_id text not null references scripts(id) on delete cascade,
  owner text not null,
  from_id text not null,
  to_id text not null,
  rel_type text not null default 'trust',
  label text not null default '',
  attitude text not null default '',
  is_key boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists script_relationships_script_idx on script_relationships (script_id);

create table if not exists room_relationships (
  id text primary key,
  room_id text not null references rooms(id) on delete cascade,
  owner text not null,
  from_id text not null,
  to_id text not null,
  rel_type text not null default 'trust',
  label text not null default '',
  attitude text not null default '',
  is_key boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists room_relationships_room_idx on room_relationships (room_id);
