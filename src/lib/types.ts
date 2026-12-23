export type Script = {
  id: string;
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
  createdAt: string;
  updatedAt: string;
  characterCount?: number;
  roomCount?: number;
};

export type Character = {
  id: string;
  scriptId: string;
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
  sortOrder: number;
};

export type RoomSummary = {
  id: string;
  scriptId: string;
  name: string;
  updatedAt: string;
  messageCount?: number;
};

export type Room = RoomSummary & {
  onStageIds: string[];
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
  pendingSpeakerIds: string[];
};

export type MessageKind = "user" | "speech" | "director" | "notice" | "opening";

export type Message = {
  id: string;
  roomId: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: string;
  speakerId: string;
  speakerName: string;
  presentCharacterIds: string[];
  innerThoughts: string;
  kind: MessageKind;
  clientMessageId: string;
};

export type SettingsPublic = {
  provider: string;
  baseUrl: string;
  model: string;
  temperature: number;
  maxTokens: number;
  hasKey: boolean;
  keyHint: string;
};

export type RelType = "love" | "trust" | "hostile" | "secret";

export type Relationship = {
  id: string;
  fromId: string;
  toId: string;
  relType: RelType;
  label: string;
  attitude: string;
  isKey: boolean;
};

export type ScriptDetail = Script & {
  characters: Character[];
  rooms: RoomSummary[];
  relationships: Relationship[];
};

export const REL_TYPES: Array<{ id: RelType; label: string; color: string }> = [
  { id: "love", label: "爱慕/暧昧", color: "#e08aa0" },
  { id: "trust", label: "信任/盟友", color: "#d4a574" },
  { id: "hostile", label: "敌对/防备", color: "#d46a6a" },
  { id: "secret", label: "秘密/复杂", color: "#9aa7d4" },
];

export const PROVIDERS = [
  { id: "deepseek", label: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  { id: "openrouter", label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", model: "deepseek/deepseek-chat" },
  {
    id: "gemini",
    label: "Gemini OpenAI 兼容",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-2.0-flash",
  },
  { id: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  { id: "custom", label: "自定义中转站", baseUrl: "", model: "" },
] as const;

export const FACTIONS = ["核心主角", "关键人物", "阵营", "配角"] as const;

export const THEME_COLORS = [
  "#d4a574",
  "#c45c6a",
  "#7ea0c4",
  "#8fbc8f",
  "#c9a0dc",
  "#e0b15a",
  "#6eb5b0",
  "#d4846a",
  "#9aa7d4",
  "#c4b07a",
];
