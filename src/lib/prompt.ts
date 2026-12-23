import type { Character, Message, Relationship, Room, Script } from "./types";
import { REL_TYPES } from "./types";

function line(label: string, value: string): string {
  const text = value.trim();
  return text ? `${label}：${text}` : "";
}

function fullProfile(character: Character): string {
  return [
    `【${character.name}】${character.title}｜${character.faction}`,
    line("外貌", character.appearance),
    line("性格", character.personality),
    line("口吻", character.speech),
    line("秘密", character.secrets),
    line("关系", character.relationships),
  ]
    .filter(Boolean)
    .join("\n");
}

function compactProfile(character: Character): string {
  return `- ${character.name}｜${character.title}｜${character.faction}｜${character.relationships || "关系未详"}`;
}

export function compileDirectorPrompt(input: {
  script: Script;
  room: Room;
  characters: Character[];
  relationships: Relationship[];
  focusNames: string[];
  mode: "continue" | "speak" | "memory";
}): string {
  const { script, room, characters, relationships, focusNames, mode } = input;
  const nameOf = (id: string) =>
    id === "heroine" ? room.heroineName || script.heroineName || "女主" : characters.find((c) => c.id === id)?.name || id;
  const relLines = relationships
    .map((rel) => {
      const type = REL_TYPES.find((item) => item.id === rel.relType)?.label ?? rel.relType;
      return `- ${nameOf(rel.fromId)} → ${nameOf(rel.toId)}｜${type}｜${rel.label}｜${rel.attitude}`;
    })
    .join("\n");
  const onStage = characters.filter((c) => room.onStageIds.includes(c.id));
  const offStage = characters.filter((c) => !room.onStageIds.includes(c.id));
  const heroineName = room.heroineName || script.heroineName;
  const memory = [
    line("关键事件", room.memoryEvents),
    line("人物关系与好感", room.memoryRelations),
    line("伏笔", room.memoryForeshadow),
  ]
    .filter(Boolean)
    .join("\n");

  if (mode === "memory") {
    return `你是剧本记忆与关系整理员。根据已有记忆、当前关系网和最近剧情，只输出一个 JSON 对象，不要写故事正文，不要使用 Markdown 代码块。格式如下：
{"events":"...","relations":"...","foreshadow":"...","relationships":[{"from":"角色名或女主名","to":"角色名或女主名","type":"love|trust|hostile|secret","label":"短标签","attitude":"当前态度"}]}
只记录已经发生或被明确说出的事实。不要替女主补心理。relationships 只写有变化或需要新增的边。type 只能是 love、trust、hostile、secret。`;
  }

  const focus =
    focusNames.length > 0
      ? `用户点名了这些角色：${focusNames.join("、")}。下一幕优先让他们行动、开口、互相反应，其他人可以在场，但不要抢戏。`
      : "用户没有点名。让当前在场角色按各自目的自然互动，推进一幕即可，不要为了热闹强行加人。";

  return `你正在主持一部多角色群像剧本。角色很多，必须靠在场/退场名单保持身份不乱。

# 导演规则
${room.writingStyle || script.writingStyle}

# 女主（用户扮演，禁止代写）
姓名：${heroineName}
身份：${room.heroineIdentity || script.heroineIdentity}
性格：${room.heroinePersonality || script.heroinePersonality}
目标与底线：${room.heroineGoals || script.heroineGoals}

# 世界观
${room.worldbuilding || script.worldbuilding}

# 隐藏主线（仅导演与知情角色可用，不可让不知情者突然全知）
${script.hiddenPlot}

# 本剧组长期记忆
${memory || "尚无整理过的长期记忆。以正文已发生内容为准。"}

# 本剧组当前关系网
${relLines || "尚无结构化关系。以人设中的关系描述为准。"}

# 当前场景
${room.sceneNote || "沿用开场与最近正文中的场景。"}

# 在场角色（完整人设，必须严格扮演）
${onStage.length ? onStage.map(fullProfile).join("\n\n") : "当前没有在场配角。可写环境与未入场者的远景动静，但不要凭空让退场角色开口。"}

# 退场角色名册（仅一行，可供在场者提及或召唤，不可让他们直接出场说话）
${offStage.length ? offStage.map(compactProfile).join("\n") : "无"}

# 本轮调度
${focus}
全剧共 ${characters.length} 名角色。只让在场者出场。若剧情需要某人入场，先写其到来的迹象，等用户在控制台将其设为在场，或在正文里写“门外有人求见”，不要直接让退场者长篇发言。
${mode === "continue" ? "用户点击了继续推进。承接上一幕，向前走一小步。" : "先接住用户刚才的话或动作，再给在场角色具体反应。"}`;
}

export function recentTranscript(messages: Message[], limit = 24): Message[] {
  return messages.filter((m) => m.role !== "system").slice(-limit);
}
