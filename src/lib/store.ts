import { sql } from "./db";
import { newId } from "./ids";
import { mapCharacter, mapMessage, mapRelationship, mapRoom, mapRoomSummary, mapScript } from "./map";
import { SAMPLE_CHARACTERS, SAMPLE_SCRIPT } from "./seed-data";
import { SAMPLE_RELATIONSHIPS } from "./seed-relationships";
import type { Character, Message, Relationship, RelType, Room, Script, ScriptDetail, SettingsPublic } from "./types";

const DEFAULT_STYLE = SAMPLE_SCRIPT.writingStyle;

export async function ensureSeeded(owner: string): Promise<void> {
  const existing = await sql<{ id: string }>("select id from scripts where owner = $1 limit 1", [owner]);
  if (existing.length > 0) return;
  await createSampleScript(owner);
}

export async function createSampleScript(owner: string): Promise<string> {
  const scriptId = newId();
  await sql(
    `insert into scripts (
      id, owner, title, cover_color, tags, worldbuilding, hidden_plot,
      heroine_name, heroine_identity, heroine_personality, heroine_goals,
      writing_style, opening_scene
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [
      scriptId,
      owner,
      SAMPLE_SCRIPT.title,
      SAMPLE_SCRIPT.coverColor,
      SAMPLE_SCRIPT.tags,
      SAMPLE_SCRIPT.worldbuilding,
      SAMPLE_SCRIPT.hiddenPlot,
      SAMPLE_SCRIPT.heroineName,
      SAMPLE_SCRIPT.heroineIdentity,
      SAMPLE_SCRIPT.heroinePersonality,
      SAMPLE_SCRIPT.heroineGoals,
      SAMPLE_SCRIPT.writingStyle,
      SAMPLE_SCRIPT.openingScene,
    ],
  );
  const nameToId = new Map<string, string>();
  for (const [index, character] of SAMPLE_CHARACTERS.entries()) {
    const id = newId();
    nameToId.set(character.name, id);
    await sql(
      `insert into characters (
        id, script_id, owner, name, title, faction, color, avatar, appearance,
        personality, speech, secrets, relationships, default_on_stage, sort_order
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        id,
        scriptId,
        owner,
        character.name,
        character.title,
        character.faction,
        character.color,
        character.avatar,
        character.appearance,
        character.personality,
        character.speech,
        character.secrets,
        character.relationships,
        character.defaultOnStage,
        index,
      ],
    );
  }
  const resolve = (name: string) => (name === "heroine" ? "heroine" : nameToId.get(name) ?? "");
  for (const rel of SAMPLE_RELATIONSHIPS) {
    const fromId = resolve(rel.from);
    const toId = resolve(rel.to);
    if (!fromId || !toId) continue;
    await sql(
      `insert into script_relationships (id, script_id, owner, from_id, to_id, rel_type, label, attitude, is_key)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [newId(), scriptId, owner, fromId, toId, rel.relType, rel.label, rel.attitude, rel.isKey],
    );
  }
  await createRoom(owner, scriptId, "冬至夜宴");
  return scriptId;
}

export async function listScripts(owner: string): Promise<Script[]> {
  const rows = await sql<Record<string, unknown>>(
    `select s.*,
      (select count(*) from characters c where c.script_id = s.id) as character_count,
      (select count(*) from rooms r where r.script_id = s.id) as room_count
     from scripts s where s.owner = $1 order by s.updated_at desc`,
    [owner],
  );
  return rows.map(mapScript);
}

export async function getScript(owner: string, scriptId: string): Promise<ScriptDetail | null> {
  const rows = await sql<Record<string, unknown>>("select * from scripts where id = $1 and owner = $2", [scriptId, owner]);
  if (!rows[0]) return null;
  const characters = (
    await sql<Record<string, unknown>>(
      "select * from characters where script_id = $1 and owner = $2 order by sort_order, created_at",
      [scriptId, owner],
    )
  ).map(mapCharacter);
  const rooms = (
    await sql<Record<string, unknown>>(
      `select r.*, (select count(*) from messages m where m.room_id = r.id) as message_count
       from rooms r where r.script_id = $1 and r.owner = $2 order by r.updated_at desc`,
      [scriptId, owner],
    )
  ).map(mapRoomSummary);
  const relationships = (
    await sql<Record<string, unknown>>(
      "select * from script_relationships where script_id = $1 and owner = $2 order by created_at",
      [scriptId, owner],
    )
  ).map(mapRelationship);
  return { ...mapScript(rows[0]), characters, rooms, relationships };
}

export async function createBlankScript(owner: string, title: string): Promise<string> {
  const id = newId();
  await sql(
    `insert into scripts (id, owner, title, writing_style, heroine_name, opening_scene)
     values ($1,$2,$3,$4,$5,$6)`,
    [id, owner, title || "未命名剧本", DEFAULT_STYLE, "女主", "夜色初起，故事尚未开场。"],
  );
  return id;
}

export async function updateScript(owner: string, scriptId: string, patch: Record<string, unknown>): Promise<void> {
  const allowed: Record<string, string> = {
    title: "title",
    coverColor: "cover_color",
    coverImage: "cover_image",
    tags: "tags",
    worldbuilding: "worldbuilding",
    hiddenPlot: "hidden_plot",
    heroineName: "heroine_name",
    heroineIdentity: "heroine_identity",
    heroinePersonality: "heroine_personality",
    heroineGoals: "heroine_goals",
    heroineAvatar: "heroine_avatar",
    writingStyle: "writing_style",
    openingScene: "opening_scene",
  };
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(allowed)) {
    if (key in patch) {
      values.push(patch[key]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (sets.length === 0) return;
  values.push(scriptId, owner);
  await sql(
    `update scripts set ${sets.join(", ")}, updated_at = now() where id = $${values.length - 1} and owner = $${values.length}`,
    values,
  );
}

export async function deleteScript(owner: string, scriptId: string): Promise<void> {
  await sql("delete from scripts where id = $1 and owner = $2", [scriptId, owner]);
}

export async function duplicateScript(owner: string, scriptId: string): Promise<string | null> {
  const detail = await getScript(owner, scriptId);
  if (!detail) return null;
  const id = newId();
  await sql(
    `insert into scripts (
      id, owner, title, cover_color, cover_image, tags, worldbuilding, hidden_plot,
      heroine_name, heroine_identity, heroine_personality, heroine_goals, heroine_avatar,
      writing_style, opening_scene
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [
      id,
      owner,
      `${detail.title} 副本`,
      detail.coverColor,
      detail.coverImage,
      detail.tags,
      detail.worldbuilding,
      detail.hiddenPlot,
      detail.heroineName,
      detail.heroineIdentity,
      detail.heroinePersonality,
      detail.heroineGoals,
      detail.heroineAvatar,
      detail.writingStyle,
      detail.openingScene,
    ],
  );
  const idMap = new Map<string, string>([["heroine", "heroine"]]);
  for (const character of detail.characters) {
    const nextId = newId();
    idMap.set(character.id, nextId);
    await insertCharacter(owner, id, { ...character, id: nextId, scriptId: id });
  }
  for (const rel of detail.relationships) {
    const fromId = idMap.get(rel.fromId);
    const toId = idMap.get(rel.toId);
    if (!fromId || !toId) continue;
    await sql(
      `insert into script_relationships (id, script_id, owner, from_id, to_id, rel_type, label, attitude, is_key)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [newId(), id, owner, fromId, toId, rel.relType, rel.label, rel.attitude, rel.isKey],
    );
  }
  return id;
}

export async function insertCharacter(
  owner: string,
  scriptId: string,
  character: Partial<Character> & { name: string },
): Promise<Character> {
  const count = await sql<{ n: string }>("select count(*)::text as n from characters where script_id = $1", [scriptId]);
  if (Number(count[0]?.n ?? 0) >= 40) throw new Error("单个剧本最多 40 名角色");
  const id = character.id || newId();
  const sort =
    character.sortOrder ??
    Number(
      (
        await sql<{ n: number }>("select coalesce(max(sort_order), -1) + 1 as n from characters where script_id = $1", [
          scriptId,
        ])
      )[0]?.n ?? 0,
    );
  await sql(
    `insert into characters (
      id, script_id, owner, name, title, faction, color, avatar, appearance,
      personality, speech, secrets, relationships, default_on_stage, sort_order
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [
      id,
      scriptId,
      owner,
      character.name,
      character.title ?? "",
      character.faction ?? "配角",
      character.color ?? "#c4a574",
      character.avatar ?? character.name.slice(0, 1),
      character.appearance ?? "",
      character.personality ?? "",
      character.speech ?? "",
      character.secrets ?? "",
      character.relationships ?? "",
      character.defaultOnStage ?? false,
      sort,
    ],
  );
  const rows = await sql<Record<string, unknown>>("select * from characters where id = $1", [id]);
  return mapCharacter(rows[0]);
}

export async function updateCharacter(owner: string, characterId: string, patch: Record<string, unknown>): Promise<void> {
  const allowed: Record<string, string> = {
    name: "name",
    title: "title",
    faction: "faction",
    color: "color",
    avatar: "avatar",
    appearance: "appearance",
    personality: "personality",
    speech: "speech",
    secrets: "secrets",
    relationships: "relationships",
    defaultOnStage: "default_on_stage",
    sortOrder: "sort_order",
  };
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(allowed)) {
    if (key in patch) {
      values.push(patch[key]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (sets.length === 0) return;
  values.push(characterId, owner);
  await sql(
    `update characters set ${sets.join(", ")}, updated_at = now() where id = $${values.length - 1} and owner = $${values.length}`,
    values,
  );
}

export async function deleteCharacter(owner: string, characterId: string): Promise<void> {
  await sql("delete from characters where id = $1 and owner = $2", [characterId, owner]);
  await sql("delete from script_relationships where owner = $1 and (from_id = $2 or to_id = $2)", [owner, characterId]);
  await sql("delete from room_relationships where owner = $1 and (from_id = $2 or to_id = $2)", [owner, characterId]);
}

export async function createRoom(owner: string, scriptId: string, name: string): Promise<string | null> {
  const script = await getScript(owner, scriptId);
  if (!script) return null;
  const roomCount = await sql<{ n: string }>("select count(*)::text as n from rooms where script_id = $1", [scriptId]);
  if (Number(roomCount[0]?.n ?? 0) >= 40) throw new Error("单个剧本最多 40 个剧组");
  const id = newId();
  const onStage = script.characters.filter((c) => c.defaultOnStage).map((c) => c.id);
  await sql(
    `insert into rooms (
      id, script_id, owner, name, on_stage_ids, scene_note, background_image,
      heroine_name, heroine_identity, heroine_personality, heroine_goals, heroine_avatar,
      worldbuilding, writing_style, memory_events
    ) values ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [
      id,
      scriptId,
      owner,
      name || "新剧组",
      JSON.stringify(onStage),
      "开场",
      script.coverImage,
      script.heroineName,
      script.heroineIdentity,
      script.heroinePersonality,
      script.heroineGoals,
      script.heroineAvatar,
      script.worldbuilding,
      script.writingStyle,
      "夜宴尚未开席。",
    ],
  );
  await sql(
    `insert into messages (id, room_id, owner, role, content) values ($1,$2,$3,'assistant',$4)`,
    [newId(), id, owner, script.openingScene || "故事开始了。"],
  );
  for (const rel of script.relationships) {
    await sql(
      `insert into room_relationships (id, room_id, owner, from_id, to_id, rel_type, label, attitude, is_key)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [newId(), id, owner, rel.fromId, rel.toId, rel.relType, rel.label, rel.attitude, rel.isKey],
    );
  }
  return id;
}

export async function getRoomBundle(owner: string, roomId: string): Promise<{
  room: Room;
  script: Script;
  characters: Character[];
  messages: Message[];
  relationships: Relationship[];
} | null> {
  const rooms = await sql<Record<string, unknown>>("select * from rooms where id = $1 and owner = $2", [roomId, owner]);
  if (!rooms[0]) return null;
  const room = mapRoom(rooms[0]);
  const scripts = await sql<Record<string, unknown>>("select * from scripts where id = $1 and owner = $2", [
    room.scriptId,
    owner,
  ]);
  if (!scripts[0]) return null;
  const characters = (
    await sql<Record<string, unknown>>(
      "select * from characters where script_id = $1 and owner = $2 order by sort_order, created_at",
      [room.scriptId, owner],
    )
  ).map(mapCharacter);
  const messages = (
    await sql<Record<string, unknown>>("select * from messages where room_id = $1 and owner = $2 order by created_at, id", [
      roomId,
      owner,
    ])
  ).map(mapMessage);
  const relationships = (
    await sql<Record<string, unknown>>(
      "select * from room_relationships where room_id = $1 and owner = $2 order by created_at",
      [roomId, owner],
    )
  ).map(mapRelationship);
  return { room, script: mapScript(scripts[0]), characters, messages, relationships };
}

export async function updateRoom(owner: string, roomId: string, patch: Record<string, unknown>): Promise<void> {
  const allowed: Record<string, string> = {
    name: "name",
    sceneNote: "scene_note",
    memoryEvents: "memory_events",
    memoryRelations: "memory_relations",
    memoryForeshadow: "memory_foreshadow",
    backgroundImage: "background_image",
    bgDim: "bg_dim",
    bgBlur: "bg_blur",
    heroineName: "heroine_name",
    heroineIdentity: "heroine_identity",
    heroinePersonality: "heroine_personality",
    heroineGoals: "heroine_goals",
    heroineAvatar: "heroine_avatar",
    worldbuilding: "worldbuilding",
    writingStyle: "writing_style",
  };
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(allowed)) {
    if (key in patch) {
      values.push(patch[key]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if ("onStageIds" in patch) {
    values.push(JSON.stringify(patch.onStageIds ?? []));
    sets.push(`on_stage_ids = $${values.length}::jsonb`);
  }
  if (sets.length === 0) return;
  values.push(roomId, owner);
  await sql(
    `update rooms set ${sets.join(", ")}, updated_at = now() where id = $${values.length - 1} and owner = $${values.length}`,
    values,
  );
}

export async function deleteRoom(owner: string, roomId: string): Promise<void> {
  await sql("delete from rooms where id = $1 and owner = $2", [roomId, owner]);
}

export async function addMessage(owner: string, roomId: string, role: Message["role"], content: string): Promise<Message> {
  const id = newId();
  await sql("insert into messages (id, room_id, owner, role, content) values ($1,$2,$3,$4,$5)", [
    id,
    roomId,
    owner,
    role,
    content,
  ]);
  await sql("update rooms set updated_at = now() where id = $1 and owner = $2", [roomId, owner]);
  const rows = await sql<Record<string, unknown>>("select * from messages where id = $1", [id]);
  return mapMessage(rows[0]);
}

export async function updateMessage(owner: string, messageId: string, content: string): Promise<void> {
  await sql("update messages set content = $1 where id = $2 and owner = $3", [content, messageId, owner]);
}

export async function rewindFrom(owner: string, roomId: string, messageId: string, inclusive: boolean): Promise<void> {
  const rows = await sql<{ created_at: string; id: string }>(
    "select created_at, id from messages where id = $1 and room_id = $2 and owner = $3",
    [messageId, roomId, owner],
  );
  if (!rows[0]) return;
  if (inclusive) {
    await sql(
      "delete from messages where room_id = $1 and owner = $2 and (created_at > $3 or (created_at = $3 and id >= $4))",
      [roomId, owner, rows[0].created_at, messageId],
    );
  } else {
    await sql(
      "delete from messages where room_id = $1 and owner = $2 and (created_at > $3 or (created_at = $3 and id > $4))",
      [roomId, owner, rows[0].created_at, messageId],
    );
  }
}

export async function branchRoom(owner: string, roomId: string, messageId: string, name: string): Promise<string | null> {
  const bundle = await getRoomBundle(owner, roomId);
  if (!bundle) return null;
  const index = bundle.messages.findIndex((m) => m.id === messageId);
  if (index < 0) return null;
  const id = newId();
  const room = bundle.room;
  await sql(
    `insert into rooms (
      id, script_id, owner, name, on_stage_ids, scene_note, memory_events, memory_relations, memory_foreshadow,
      background_image, bg_dim, bg_blur, heroine_name, heroine_identity, heroine_personality, heroine_goals,
      heroine_avatar, worldbuilding, writing_style
    ) values ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
    [
      id,
      room.scriptId,
      owner,
      name || `${room.name} · 分叉`,
      JSON.stringify(room.onStageIds),
      room.sceneNote,
      room.memoryEvents,
      room.memoryRelations,
      room.memoryForeshadow,
      room.backgroundImage,
      room.bgDim,
      room.bgBlur,
      room.heroineName,
      room.heroineIdentity,
      room.heroinePersonality,
      room.heroineGoals,
      room.heroineAvatar,
      room.worldbuilding,
      room.writingStyle,
    ],
  );
  for (const message of bundle.messages.slice(0, index + 1)) {
    await sql("insert into messages (id, room_id, owner, role, content, created_at) values ($1,$2,$3,$4,$5,$6)", [
      newId(),
      id,
      owner,
      message.role,
      message.content,
      message.createdAt,
    ]);
  }
  for (const rel of bundle.relationships) {
    await sql(
      `insert into room_relationships (id, room_id, owner, from_id, to_id, rel_type, label, attitude, is_key)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [newId(), id, owner, rel.fromId, rel.toId, rel.relType, rel.label, rel.attitude, rel.isKey],
    );
  }
  return id;
}

export async function upsertRoomRelationship(
  owner: string,
  roomId: string,
  input: Partial<Relationship> & { fromId: string; toId: string },
): Promise<Relationship> {
  if (input.fromId === input.toId) throw new Error("不能与自己建立关系");
  const relType = normalizeRel(input.relType);
  if (input.id) {
    await sql(
      `update room_relationships set from_id=$1, to_id=$2, rel_type=$3, label=$4, attitude=$5, is_key=$6, updated_at=now()
       where id=$7 and room_id=$8 and owner=$9`,
      [input.fromId, input.toId, relType, input.label ?? "", input.attitude ?? "", input.isKey ?? true, input.id, roomId, owner],
    );
    const rows = await sql<Record<string, unknown>>("select * from room_relationships where id = $1", [input.id]);
    return mapRelationship(rows[0]);
  }
  const existing = await sql<Record<string, unknown>>(
    `select * from room_relationships where room_id=$1 and owner=$2 and ((from_id=$3 and to_id=$4) or (from_id=$4 and to_id=$3))`,
    [roomId, owner, input.fromId, input.toId],
  );
  if (existing[0]) {
    await sql(
      `update room_relationships set rel_type=$1, label=$2, attitude=$3, is_key=$4, updated_at=now() where id=$5`,
      [relType, input.label ?? "", input.attitude ?? "", input.isKey ?? true, existing[0].id],
    );
    const rows = await sql<Record<string, unknown>>("select * from room_relationships where id = $1", [existing[0].id]);
    return mapRelationship(rows[0]);
  }
  const id = newId();
  await sql(
    `insert into room_relationships (id, room_id, owner, from_id, to_id, rel_type, label, attitude, is_key)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [id, roomId, owner, input.fromId, input.toId, relType, input.label ?? "", input.attitude ?? "", input.isKey ?? true],
  );
  const rows = await sql<Record<string, unknown>>("select * from room_relationships where id = $1", [id]);
  return mapRelationship(rows[0]);
}

export async function deleteRoomRelationship(owner: string, relId: string): Promise<void> {
  await sql("delete from room_relationships where id = $1 and owner = $2", [relId, owner]);
}

export async function upsertScriptRelationship(
  owner: string,
  scriptId: string,
  input: Partial<Relationship> & { fromId: string; toId: string },
): Promise<Relationship> {
  const relType = normalizeRel(input.relType);
  if (input.id) {
    await sql(
      `update script_relationships set from_id=$1, to_id=$2, rel_type=$3, label=$4, attitude=$5, is_key=$6, updated_at=now()
       where id=$7 and script_id=$8 and owner=$9`,
      [input.fromId, input.toId, relType, input.label ?? "", input.attitude ?? "", input.isKey ?? true, input.id, scriptId, owner],
    );
    const rows = await sql<Record<string, unknown>>("select * from script_relationships where id = $1", [input.id]);
    return mapRelationship(rows[0]);
  }
  const id = newId();
  await sql(
    `insert into script_relationships (id, script_id, owner, from_id, to_id, rel_type, label, attitude, is_key)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [id, scriptId, owner, input.fromId, input.toId, relType, input.label ?? "", input.attitude ?? "", input.isKey ?? true],
  );
  const rows = await sql<Record<string, unknown>>("select * from script_relationships where id = $1", [id]);
  return mapRelationship(rows[0]);
}

export async function deleteScriptRelationship(owner: string, relId: string): Promise<void> {
  await sql("delete from script_relationships where id = $1 and owner = $2", [relId, owner]);
}

function normalizeRel(value: unknown): RelType {
  return value === "love" || value === "hostile" || value === "secret" ? value : "trust";
}

export async function getSettings(owner: string): Promise<SettingsPublic & { apiKey: string }> {
  const rows = await sql<Record<string, unknown>>("select * from settings where owner = $1", [owner]);
  if (!rows[0]) {
    await sql("insert into settings (owner) values ($1) on conflict (owner) do nothing", [owner]);
    return {
      provider: "deepseek",
      baseUrl: "https://api.deepseek.com/v1",
      model: "deepseek-chat",
      temperature: 0.85,
      maxTokens: 2400,
      hasKey: false,
      keyHint: "",
      apiKey: "",
    };
  }
  const key = String(rows[0].api_key ?? "");
  return {
    provider: String(rows[0].provider ?? "deepseek"),
    baseUrl: String(rows[0].base_url ?? ""),
    model: String(rows[0].model ?? ""),
    temperature: Number(rows[0].temperature ?? 0.85),
    maxTokens: Number(rows[0].max_tokens ?? 2400),
    hasKey: key.length > 0,
    keyHint: key ? `••••${key.slice(-4)}` : "",
    apiKey: key,
  };
}

export async function saveSettings(
  owner: string,
  patch: {
    provider?: string;
    baseUrl?: string;
    apiKey?: string;
    model?: string;
    temperature?: number;
    maxTokens?: number;
    clearKey?: boolean;
  },
): Promise<SettingsPublic> {
  const current = await getSettings(owner);
  const apiKey = patch.clearKey ? "" : patch.apiKey && patch.apiKey.trim() ? patch.apiKey.trim() : current.apiKey;
  const temperature = Math.min(1.5, Math.max(0, Number(patch.temperature ?? current.temperature)));
  const maxTokens = Math.min(8192, Math.max(256, Number(patch.maxTokens ?? current.maxTokens)));
  await sql(
    `insert into settings (owner, provider, base_url, api_key, model, temperature, max_tokens, updated_at)
     values ($1,$2,$3,$4,$5,$6,$7, now())
     on conflict (owner) do update set
       provider = excluded.provider,
       base_url = excluded.base_url,
       api_key = excluded.api_key,
       model = excluded.model,
       temperature = excluded.temperature,
       max_tokens = excluded.max_tokens,
       updated_at = now()`,
    [
      owner,
      patch.provider ?? current.provider,
      patch.baseUrl ?? current.baseUrl,
      apiKey,
      patch.model ?? current.model,
      temperature,
      maxTokens,
    ],
  );
  const next = await getSettings(owner);
  return {
    provider: next.provider,
    baseUrl: next.baseUrl,
    model: next.model,
    temperature: next.temperature,
    maxTokens: next.maxTokens,
    hasKey: next.hasKey,
    keyHint: next.keyHint,
  };
}

export async function saveMedia(owner: string, mime: string, bytes: Buffer): Promise<string> {
  const id = newId();
  await sql("insert into media (id, owner, mime, bytes) values ($1,$2,$3,$4)", [id, owner, mime, bytes]);
  return id;
}

export async function getMedia(owner: string, id: string): Promise<{ mime: string; bytes: Buffer } | null> {
  const rows = await sql<{ mime: string; bytes: Buffer | Uint8Array }>(
    "select mime, bytes from media where id = $1 and owner = $2",
    [id, owner],
  );
  if (!rows[0]) return null;
  const raw = rows[0].bytes;
  const bytes = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
  return { mime: rows[0].mime, bytes };
}

export async function exportScript(owner: string, scriptId: string): Promise<unknown | null> {
  const detail = await getScript(owner, scriptId);
  if (!detail) return null;
  return {
    version: 1,
    script: detail,
  };
}

export async function importScript(owner: string, payload: unknown): Promise<string> {
  const data = payload as { script?: ScriptDetail } & Partial<ScriptDetail>;
  const script = data.script ?? (data as ScriptDetail);
  if (!script || typeof script.title !== "string") throw new Error("导入文件缺少剧本标题");
  const id = await createBlankScript(owner, script.title);
  await updateScript(owner, id, {
    coverColor: script.coverColor,
    coverImage: script.coverImage,
    tags: script.tags,
    worldbuilding: script.worldbuilding,
    hiddenPlot: script.hiddenPlot,
    heroineName: script.heroineName,
    heroineIdentity: script.heroineIdentity,
    heroinePersonality: script.heroinePersonality,
    heroineGoals: script.heroineGoals,
    heroineAvatar: script.heroineAvatar,
    writingStyle: script.writingStyle,
    openingScene: script.openingScene,
  });
  const idMap = new Map<string, string>([["heroine", "heroine"]]);
  for (const character of script.characters ?? []) {
    const created = await insertCharacter(owner, id, character);
    if (character.id) idMap.set(character.id, created.id);
  }
  for (const rel of script.relationships ?? []) {
    const fromId = idMap.get(rel.fromId) ?? (rel.fromId === "heroine" ? "heroine" : "");
    const toId = idMap.get(rel.toId) ?? (rel.toId === "heroine" ? "heroine" : "");
    if (!fromId || !toId) continue;
    await upsertScriptRelationship(owner, id, { ...rel, fromId, toId, id: undefined });
  }
  return id;
}
