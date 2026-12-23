import type { Character, Message, Relationship, Room, Script } from "./types";

export type DirectorPlan = {
  scene: string;
  timestamp: string;
  environment: string;
  speakerIds: string[];
};

export type CharacterReply = {
  action: string;
  speech: string;
  innerThoughts: string;
};

function line(label: string, value: string): string {
  const text = value.trim();
  return text ? `${label}：${text}` : "";
}

function publicCast(characters: Character[], room: Room, script: Script): string {
  const heroine = room.heroineName || script.heroineName || "女主";
  const rows = [
    `- ${heroine}｜${room.heroineIdentity || script.heroineIdentity || "身份未详"}｜女主，由小志扮演`,
    ...characters.map(
      (character) =>
        `- ${character.name}｜${character.title || "身份未详"}｜外貌：${character.appearance || "未详"}`,
    ),
  ];
  return rows.join("\n");
}

function stampNow(scene: string): string {
  const now = new Date();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const hour = String(now.getHours()).padStart(2, "0");
  const minute = String(now.getMinutes()).padStart(2, "0");
  return `【${month}月${day}日｜${hour}:${minute}｜${scene || "客厅"}】`;
}

export function defaultScene(room: Room): string {
  const note = room.sceneNote.trim();
  if (note && note !== "开场") return note.slice(0, 20);
  return "客厅";
}

export function namedCharacterIds(text: string, characters: Character[], onStageIds: string[]): string[] {
  const hits: string[] = [];
  for (const character of characters) {
    if (!onStageIds.includes(character.id)) continue;
    if (character.name && text.includes(character.name)) hits.push(character.id);
  }
  return hits;
}

export function chooseSpeakers(input: {
  characters: Character[];
  onStageIds: string[];
  pendingSpeakerIds: string[];
  namedIds: string[];
  focusIds: string[];
}): string[] {
  const onStage = input.onStageIds.filter((id) => input.characters.some((character) => character.id === id));
  const ordered: string[] = [];
  const push = (id: string) => {
    if (onStage.includes(id) && !ordered.includes(id)) ordered.push(id);
  };
  for (const id of input.namedIds) push(id);
  for (const id of input.focusIds) push(id);
  for (const id of input.pendingSpeakerIds) push(id);
  for (const id of onStage) push(id);
  const must = new Set([...input.namedIds, ...input.pendingSpeakerIds].filter((id) => onStage.includes(id)));
  const limit = Math.max(3, must.size);
  const picked = ordered.slice(0, Math.min(limit, Math.max(1, onStage.length || 1)));
  if (picked.length === 0) return [];
  const first = input.namedIds.find((id) => picked.includes(id)) ?? input.pendingSpeakerIds.find((id) => picked.includes(id));
  if (first) return [first, ...picked.filter((id) => id !== first)];
  return picked;
}

export function formatDirectorContent(plan: DirectorPlan): string {
  return `${plan.timestamp}\n${plan.environment}`.trim();
}

export function formatSpeechContent(reply: CharacterReply): string {
  const action = reply.action.trim();
  const speech = reply.speech.trim();
  if (action && speech) return `\`${action.replace(/`/g, "")}\`\n\n${speech}`;
  if (action) return `\`${action.replace(/`/g, "")}\``;
  return speech;
}

export function historyForDirector(messages: Message[]): string {
  return messages
    .map((message) => {
      if (message.kind === "notice") return `（提示）${message.content}`;
      if (message.kind === "user" || message.role === "user") return `小志：${message.content}`;
      if (message.kind === "speech") return `${message.speakerName || "角色"}：${message.content}`;
      return `场控：${message.content}`;
    })
    .join("\n\n");
}

export function historyForCharacter(messages: Message[], characterId: string, selfName: string): string {
  return messages
    .filter((message) => message.presentCharacterIds.includes(characterId))
    .map((message) => {
      if (message.kind === "notice" || message.kind === "opening" || message.kind === "director") {
        return `场控：${message.content}`;
      }
      if (message.kind === "user" || message.role === "user") return `小志：${message.content}`;
      const mine = message.speakerId === characterId;
      const name = mine ? selfName : message.speakerName || "有人";
      const thought = mine && message.innerThoughts.trim() ? `\n（你当时的心声：${message.innerThoughts.trim()}）` : "";
      return `${name}：${message.content}${thought}`;
    })
    .join("\n\n");
}

export function compileDirectorPrompt(input: {
  script: Script;
  room: Room;
  characters: Character[];
  relationships: Relationship[];
  onStageIds: string[];
  pendingSpeakerIds: string[];
  namedIds: string[];
  focusIds: string[];
}): string {
  const { script, room, characters, relationships } = input;
  const nameOf = (id: string) =>
    id === "heroine" ? room.heroineName || script.heroineName || "女主" : characters.find((c) => c.id === id)?.name || id;
  const relLines = relationships
    .map((rel) => `- ${nameOf(rel.fromId)} → ${nameOf(rel.toId)}｜${rel.label}｜${rel.attitude}`)
    .join("\n");
  const onStage = characters.filter((character) => input.onStageIds.includes(character.id));
  const privateLines = onStage
    .map((character) =>
      [
        `【${character.name}】`,
        line("性格", character.personality),
        line("口吻", character.speech),
        line("态度", character.relationships),
      ]
        .filter(Boolean)
        .join("\n"),
    )
    .join("\n\n");
  return `你是群像剧本的场控，不是演员。你只负责调度、时间地点和环境，绝不写任何角色台词，绝不替小志说话，也绝不把隐藏剧情写进环境描写。

# 输出
只输出一个 JSON 对象，不要 Markdown：
{"scene":"地点","timestamp":"【12月23日｜20:15｜客厅】","environment":"一两句环境","speakerIds":["角色id"]}
speakerIds 只能从在场角色里选 1 到 3 人，并按发言顺序排列。
小志点名的角色必须排第一。刚登场、本轮必须开口的角色必须列入。

# 世界观
${room.worldbuilding || script.worldbuilding}

# 公开人物
${publicCast(characters, room, script)}

# 在场角色的性格与态度（仅场控可见）
${privateLines || "无"}

# 关系网
${relLines || "无"}

# 隐藏剧情（仅场控可见，禁止写进 environment）
${script.hiddenPlot}

# 当前在场
${onStage.map((character) => `${character.name}=${character.id}`).join("，") || "无人在场"}

# 必须开口
点名：${input.namedIds.join(",") || "无"}
刚登场：${input.pendingSpeakerIds.join(",") || "无"}
用户指定：${input.focusIds.join(",") || "无"}

# 女主
小志扮演 ${room.heroineName || script.heroineName}。不要描写小志的动作、心理或决定。`;
}

export function compileCharacterPrompt(input: {
  script: Script;
  room: Room;
  characters: Character[];
  relationships: Relationship[];
  self: Character;
}): string {
  const { script, room, characters, relationships, self } = input;
  const ownRels = relationships
    .filter((rel) => rel.fromId === self.id)
    .map((rel) => {
      const target =
        rel.toId === "heroine"
          ? room.heroineName || script.heroineName
          : characters.find((character) => character.id === rel.toId)?.name || "某人";
      return `- 你对${target}：${rel.label}｜${rel.attitude}`;
    })
    .join("\n");
  return `你只扮演「${self.name}」。用简体中文。你不是场控，也不是小志，更不是其他角色。

# 严禁
- 禁止写小志的台词、动作、心理、决定
- 禁止替其他角色说话或演他们的动作
- 禁止说出你不该知道的秘密
- 只根据你在场时听到看见的内容反应

# 输出
只输出一个 JSON 对象，不要 Markdown：
{"action":"你自己的动作，不要带名字前缀","speech":"你自己的台词","innerThoughts":"只属于你的心声"}

# 世界观
${room.worldbuilding || script.worldbuilding}

# 公开人物
${publicCast(characters, room, script)}

# 你自己
姓名：${self.name}
身份：${self.title}
外貌：${self.appearance}
性格：${self.personality}
口吻：${self.speech}
你对别人的态度：${self.relationships}
你的秘密：${self.secrets}
${ownRels}

# 女主
小志扮演 ${room.heroineName || script.heroineName}，身份是 ${room.heroineIdentity || script.heroineIdentity}。你只知道她公开的身份与外在表现。`;
}

export function characterPayloadText(prompt: string, history: string): string {
  return `${prompt}\n\n# 你在场时的记录\n${history || "尚无你在场时的对话。"}`;
}

export function parseDirectorPlan(raw: string, fallback: DirectorPlan, allowed: Set<string>): DirectorPlan {
  const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  try {
    const json = JSON.parse(cleaned) as Partial<DirectorPlan>;
    const speakerIds = Array.isArray(json.speakerIds)
      ? json.speakerIds.filter((id): id is string => typeof id === "string" && allowed.has(id))
      : [];
    const unique = [...new Set(speakerIds)].slice(0, 3);
    const scene = typeof json.scene === "string" && json.scene.trim() ? json.scene.trim().slice(0, 20) : fallback.scene;
    return {
      scene,
      timestamp:
        typeof json.timestamp === "string" && /^【.+】$/.test(json.timestamp.trim())
          ? json.timestamp.trim()
          : stampNow(scene),
      environment:
        typeof json.environment === "string" && json.environment.trim()
          ? json.environment.trim().slice(0, 400)
          : fallback.environment,
      speakerIds: unique.length ? unique : fallback.speakerIds,
    };
  } catch {
    return { ...fallback, timestamp: fallback.timestamp || stampNow(fallback.scene) };
  }
}

export function parseCharacterReply(raw: string, fallback: CharacterReply): CharacterReply {
  const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  try {
    const json = JSON.parse(cleaned) as Partial<CharacterReply>;
    return {
      action: typeof json.action === "string" ? json.action.trim().slice(0, 400) : fallback.action,
      speech: typeof json.speech === "string" ? json.speech.trim().slice(0, 1200) : fallback.speech,
      innerThoughts:
        typeof json.innerThoughts === "string" ? json.innerThoughts.trim().slice(0, 800) : fallback.innerThoughts,
    };
  } catch {
    return { ...fallback, speech: cleaned.slice(0, 1200) || fallback.speech };
  }
}

export function speechViolations(text: string, selfName: string, otherNames: string[]): string[] {
  const hits: string[] = [];
  const names = otherNames.filter((name) => name && name !== selfName);
  for (const name of names) {
    if (text.includes(`${name}：`) || text.includes(`${name}:`)) hits.push(name);
    if (text.includes(`\`${name}`)) hits.push(name);
  }
  if (text.includes("小志：") || text.includes("小志:")) hits.push("小志");
  return [...new Set(hits)];
}

export function trimViolations(reply: CharacterReply, selfName: string, otherNames: string[]): CharacterReply {
  const clean = (value: string) =>
    value
      .split("\n")
      .filter((row) => speechViolations(row, selfName, otherNames).length === 0)
      .join("\n")
      .trim();
  return {
    action: clean(reply.action),
    speech: clean(reply.speech),
    innerThoughts: reply.innerThoughts,
  };
}

export function previewPlan(input: {
  room: Room;
  speakerIds: string[];
}): DirectorPlan {
  const scene = defaultScene(input.room);
  return {
    scene,
    timestamp: stampNow(scene),
    environment: "场上安静了一瞬，众人等着接下来的反应。",
    speakerIds: input.speakerIds,
  };
}

export function previewReply(_name: string, userText: string): CharacterReply {
  return {
    action: "抬眼看了看这边。",
    speech: userText.trim() ? "我听见了，先说到这里。" : "我在。",
    innerThoughts: "先看清楚再开口。",
  };
}

export function recentTranscript(messages: Message[], limit = 24): Message[] {
  return messages.filter((message) => message.role !== "system").slice(-limit);
}
