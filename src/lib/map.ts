import type { Character, Message, Relationship, RelType, Room, RoomSummary, Script } from "./types";

function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value ?? "");
}

export function mapScript(row: Record<string, unknown>): Script {
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    coverColor: String(row.cover_color ?? "#8b3a3a"),
    coverImage: String(row.cover_image ?? ""),
    tags: String(row.tags ?? ""),
    worldbuilding: String(row.worldbuilding ?? ""),
    hiddenPlot: String(row.hidden_plot ?? ""),
    heroineName: String(row.heroine_name ?? ""),
    heroineIdentity: String(row.heroine_identity ?? ""),
    heroinePersonality: String(row.heroine_personality ?? ""),
    heroineGoals: String(row.heroine_goals ?? ""),
    heroineAvatar: String(row.heroine_avatar ?? ""),
    writingStyle: String(row.writing_style ?? ""),
    openingScene: String(row.opening_scene ?? ""),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    characterCount: row.character_count == null ? undefined : Number(row.character_count),
    roomCount: row.room_count == null ? undefined : Number(row.room_count),
  };
}

export function mapCharacter(row: Record<string, unknown>): Character {
  return {
    id: String(row.id),
    scriptId: String(row.script_id),
    name: String(row.name ?? ""),
    title: String(row.title ?? ""),
    faction: String(row.faction ?? "配角"),
    color: String(row.color ?? "#c4a574"),
    avatar: String(row.avatar ?? ""),
    appearance: String(row.appearance ?? ""),
    personality: String(row.personality ?? ""),
    speech: String(row.speech ?? ""),
    secrets: String(row.secrets ?? ""),
    relationships: String(row.relationships ?? ""),
    defaultOnStage: Boolean(row.default_on_stage),
    sortOrder: Number(row.sort_order ?? 0),
  };
}

export function mapRoomSummary(row: Record<string, unknown>): RoomSummary {
  return {
    id: String(row.id),
    scriptId: String(row.script_id),
    name: String(row.name ?? ""),
    updatedAt: iso(row.updated_at),
    messageCount: row.message_count == null ? undefined : Number(row.message_count),
  };
}

export function mapRoom(row: Record<string, unknown>): Room {
  const raw = row.on_stage_ids;
  const onStageIds = Array.isArray(raw) ? raw.map(String) : typeof raw === "string" ? (JSON.parse(raw) as string[]) : [];
  return {
    ...mapRoomSummary(row),
    onStageIds,
    sceneNote: String(row.scene_note ?? ""),
    memoryEvents: String(row.memory_events ?? ""),
    memoryRelations: String(row.memory_relations ?? ""),
    memoryForeshadow: String(row.memory_foreshadow ?? ""),
    backgroundImage: String(row.background_image ?? ""),
    bgDim: Number(row.bg_dim ?? 62),
    bgBlur: Number(row.bg_blur ?? 0),
    heroineName: String(row.heroine_name ?? ""),
    heroineIdentity: String(row.heroine_identity ?? ""),
    heroinePersonality: String(row.heroine_personality ?? ""),
    heroineGoals: String(row.heroine_goals ?? ""),
    heroineAvatar: String(row.heroine_avatar ?? ""),
    worldbuilding: String(row.worldbuilding ?? ""),
    writingStyle: String(row.writing_style ?? ""),
    pendingSpeakerIds: parseIds(row.pending_speaker_ids),
  };
}

function parseIds(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function mapRelationship(row: Record<string, unknown>): Relationship {
  const rel = String(row.rel_type ?? "trust");
  const relType: RelType = rel === "love" || rel === "hostile" || rel === "secret" ? rel : "trust";
  return {
    id: String(row.id),
    fromId: String(row.from_id),
    toId: String(row.to_id),
    relType,
    label: String(row.label ?? ""),
    attitude: String(row.attitude ?? ""),
    isKey: Boolean(row.is_key),
  };
}

export function mapMessage(row: Record<string, unknown>): Message {
  const role = String(row.role);
  const kindRaw = String(row.kind ?? "");
  const kind =
    kindRaw === "user" || kindRaw === "speech" || kindRaw === "director" || kindRaw === "notice" || kindRaw === "opening"
      ? kindRaw
      : role === "user"
        ? "user"
        : role === "system"
          ? "notice"
          : "director";
  return {
    id: String(row.id),
    roomId: String(row.room_id),
    role: role === "assistant" || role === "system" ? role : "user",
    content: String(row.content ?? ""),
    createdAt: iso(row.created_at),
    speakerId: String(row.speaker_id ?? ""),
    speakerName: String(row.speaker_name ?? ""),
    presentCharacterIds: parseIds(row.present_character_ids),
    innerThoughts: String(row.inner_thoughts ?? ""),
    kind,
    clientMessageId: String(row.client_message_id ?? ""),
  };
}
