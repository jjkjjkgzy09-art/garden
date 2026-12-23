import type { MessageKind, RelType } from "./types";
import {
  LIMITS,
  asBoolean,
  asIdList,
  asImage,
  asNumber,
  asRecord,
  asRequiredString,
  asString,
} from "./validate";

export type ImportCharacter = {
  id: string;
  name: string;
  title: string;
  faction: string;
  color: string;
  avatar: string;
  appearance: string;
  personality: string;
  speech: string;
  secrets: string;
  relationships: string;
  defaultOnStage: boolean;
};

export type ImportRelationship = {
  fromId: string;
  toId: string;
  relType: RelType;
  label: string;
  attitude: string;
  isKey: boolean;
};

export type ImportMessage = {
  role: "user" | "assistant" | "system";
  content: string;
  speakerId: string;
  speakerName: string;
  presentCharacterIds: string[];
  innerThoughts: string;
  kind: MessageKind;
};

export type ImportRoom = {
  name: string;
  onStageIds: string[];
  pendingSpeakerIds: string[];
  sceneNote: string;
  memoryEvents: string;
  memoryRelations: string;
  memoryForeshadow: string;
  backgroundImage: string;
  bgDim: number;
  bgBlur: number;
  heroineName: string;
  heroineIdentity: string;
  heroinePersonality: string;
  heroineGoals: string;
  heroineAvatar: string;
  worldbuilding: string;
  writingStyle: string;
  relationships: ImportRelationship[];
  messages: ImportMessage[];
};

export type ImportPayload = {
  script: {
    title: string;
    coverColor: string;
    coverImage: string;
    tags: string;
    worldbuilding: string;
    hiddenPlot: string;
    heroineName: string;
    heroineIdentity: string;
    heroinePersonality: string;
    heroineGoals: string;
    heroineAvatar: string;
    writingStyle: string;
    openingScene: string;
  };
  characters: ImportCharacter[];
  relationships: ImportRelationship[];
  rooms: ImportRoom[];
};

function relType(value: unknown): RelType {
  return value === "love" || value === "hostile" || value === "secret" ? value : "trust";
}

function kindOf(value: unknown, role: string): MessageKind {
  if (value === "user" || value === "speech" || value === "director" || value === "notice" || value === "opening") {
    return value;
  }
  if (role === "user") return "user";
  if (role === "system") return "notice";
  return "director";
}

function parseRelationship(value: unknown, known: Set<string>): ImportRelationship | null {
  const row = asRecord(value, "关系");
  const fromId = asRequiredString(row.fromId, "关系起点", 80);
  const toId = asRequiredString(row.toId, "关系终点", 80);
  if (fromId === toId) throw new Error("不能导入自己连自己的关系");
  if (!known.has(fromId) || !known.has(toId)) throw new Error("关系指向了不存在的角色");
  return {
    fromId,
    toId,
    relType: relType(row.relType),
    label: asString(row.label, "关系标签", LIMITS.short),
    attitude: asString(row.attitude, "关系态度", LIMITS.field),
    isKey: asBoolean(row.isKey, "关键关系", true),
  };
}

export function parseImportPayload(payload: unknown): ImportPayload {
  const root = asRecord(payload, "导入文件");
  const scriptRaw = root.script && typeof root.script === "object" ? asRecord(root.script, "剧本") : root;
  const title = asRequiredString(scriptRaw.title, "剧本标题", LIMITS.title);
  const charactersRaw = scriptRaw.characters ?? root.characters ?? [];
  if (!Array.isArray(charactersRaw)) throw new Error("角色名单无效");
  if (charactersRaw.length > LIMITS.characters) throw new Error("角色人数超过上限");
  const characters: ImportCharacter[] = charactersRaw.map((item, index) => {
    const row = asRecord(item, `角色 ${index + 1}`);
    const name = asRequiredString(row.name, "角色姓名", LIMITS.name);
    return {
      id: asString(row.id, "角色编号", 80),
      name,
      title: asString(row.title, "角色身份", LIMITS.short),
      faction: asString(row.faction, "角色阵营", LIMITS.short, "配角") || "配角",
      color: asString(row.color, "角色颜色", 20, "#c4a574") || "#c4a574",
      avatar: asImage(row.avatar, "角色头像", name.slice(0, 1)),
      appearance: asString(row.appearance, "外貌", LIMITS.field),
      personality: asString(row.personality, "性格", LIMITS.field),
      speech: asString(row.speech, "口吻", LIMITS.field),
      secrets: asString(row.secrets, "秘密", LIMITS.field),
      relationships: asString(row.relationships, "人物关系", LIMITS.field),
      defaultOnStage: asBoolean(row.defaultOnStage, "默认在场", false),
    };
  });
  const known = new Set<string>(["heroine", ...characters.map((item) => item.id).filter(Boolean)]);
  const relationshipsRaw = scriptRaw.relationships ?? root.relationships ?? [];
  if (!Array.isArray(relationshipsRaw)) throw new Error("关系名单无效");
  if (relationshipsRaw.length > LIMITS.relationships) throw new Error("关系数量超过上限");
  const relationships = relationshipsRaw
    .map((item) => parseRelationship(item, known))
    .filter((item): item is ImportRelationship => Boolean(item));

  const roomsRaw = root.rooms ?? scriptRaw.rooms ?? [];
  if (!Array.isArray(roomsRaw)) throw new Error("剧组名单无效");
  if (roomsRaw.length > LIMITS.rooms) throw new Error("剧组数量超过上限");
  const rooms: ImportRoom[] = roomsRaw.map((item, index) => {
    const wrapper = asRecord(item, `剧组 ${index + 1}`);
    const row = wrapper.room && typeof wrapper.room === "object" ? asRecord(wrapper.room, "剧组") : wrapper;
    const onStageIds = asIdList(row.onStageIds, "在场名单", known);
    const pendingSpeakerIds = asIdList(row.pendingSpeakerIds, "待发言名单", known);
    const relsRaw = wrapper.relationships ?? row.relationships ?? [];
    if (!Array.isArray(relsRaw)) throw new Error("剧组关系无效");
    const messagesRaw = wrapper.messages ?? row.messages ?? [];
    if (!Array.isArray(messagesRaw)) throw new Error("剧组消息无效");
    if (messagesRaw.length > LIMITS.messages) throw new Error("消息数量超过上限");
    return {
      name: asString(row.name, "剧组名", LIMITS.roomName, `剧组 ${index + 1}`).trim() || `剧组 ${index + 1}`,
      onStageIds,
      pendingSpeakerIds,
      sceneNote: asString(row.sceneNote, "场景", LIMITS.field),
      memoryEvents: asString(row.memoryEvents, "记忆", LIMITS.longText),
      memoryRelations: asString(row.memoryRelations, "关系记忆", LIMITS.longText),
      memoryForeshadow: asString(row.memoryForeshadow, "伏笔", LIMITS.longText),
      backgroundImage: asImage(row.backgroundImage, "背景图"),
      bgDim: asNumber(row.bgDim, "背景明暗", 62, 0, 100),
      bgBlur: asNumber(row.bgBlur, "背景模糊", 0, 0, 40),
      heroineName: asString(row.heroineName, "女主姓名", LIMITS.name),
      heroineIdentity: asString(row.heroineIdentity, "女主身份", LIMITS.field),
      heroinePersonality: asString(row.heroinePersonality, "女主性格", LIMITS.field),
      heroineGoals: asString(row.heroineGoals, "女主目标", LIMITS.field),
      heroineAvatar: asImage(row.heroineAvatar, "女主头像"),
      worldbuilding: asString(row.worldbuilding, "世界观", LIMITS.longText),
      writingStyle: asString(row.writingStyle, "文风", LIMITS.longText),
      relationships: relsRaw
        .map((rel) => parseRelationship(rel, known))
        .filter((rel): rel is ImportRelationship => Boolean(rel)),
      messages: messagesRaw.map((message, messageIndex) => {
        const msg = asRecord(message, `消息 ${messageIndex + 1}`);
        const role = msg.role === "assistant" || msg.role === "system" ? msg.role : "user";
        return {
          role,
          content: asString(msg.content, "消息内容", LIMITS.message),
          speakerId: asString(msg.speakerId, "发言人", 80),
          speakerName: asString(msg.speakerName, "发言人姓名", LIMITS.name),
          presentCharacterIds: asIdList(msg.presentCharacterIds, "发言时在场名单", known),
          innerThoughts: asString(msg.innerThoughts, "心声", LIMITS.thought),
          kind: kindOf(msg.kind, role),
        };
      }),
    };
  });

  return {
    script: {
      title,
      coverColor: asString(scriptRaw.coverColor, "封面颜色", 20, "#8b3a3a") || "#8b3a3a",
      coverImage: asImage(scriptRaw.coverImage, "封面图"),
      tags: asString(scriptRaw.tags, "标签", LIMITS.tags),
      worldbuilding: asString(scriptRaw.worldbuilding, "世界观", LIMITS.longText),
      hiddenPlot: asString(scriptRaw.hiddenPlot, "隐藏剧情", LIMITS.longText),
      heroineName: asString(scriptRaw.heroineName, "女主姓名", LIMITS.name, "女主") || "女主",
      heroineIdentity: asString(scriptRaw.heroineIdentity, "女主身份", LIMITS.field),
      heroinePersonality: asString(scriptRaw.heroinePersonality, "女主性格", LIMITS.field),
      heroineGoals: asString(scriptRaw.heroineGoals, "女主目标", LIMITS.field),
      heroineAvatar: asImage(scriptRaw.heroineAvatar, "女主头像"),
      writingStyle: asString(scriptRaw.writingStyle, "文风", LIMITS.longText),
      openingScene: asString(scriptRaw.openingScene, "开场", LIMITS.longText, "故事开始了。") || "故事开始了。",
    },
    characters,
    relationships,
    rooms,
  };
}
