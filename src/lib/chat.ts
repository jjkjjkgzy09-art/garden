import { completeLlm, explainLlmError, type ChatTurn } from "./llm";
import {
  characterPayloadText,
  chooseSpeakers,
  compileCharacterPrompt,
  compileDirectorPrompt,
  defaultScene,
  formatDirectorContent,
  formatSpeechContent,
  historyForCharacter,
  historyForDirector,
  namedCharacterIds,
  parseCharacterReply,
  parseDirectorPlan,
  previewPlan,
  previewReply,
  recentTranscript,
  speechViolations,
  trimViolations,
  type CharacterReply,
  type DirectorPlan,
} from "./prompt";
import { withTransaction } from "./db";
import {
  addMessage,
  deleteMessages,
  findClientMessage,
  getRoomBundle,
  getSettings,
  updateRoom,
  upsertRoomRelationship,
} from "./store";
import type { Character, Message } from "./types";

function sse(data: unknown): string {
  return `data: ${JSON.stringify(data)}\n\n`;
}

type Bundle = NonNullable<Awaited<ReturnType<typeof getRoomBundle>>>;

type DraftMessage = {
  role: Message["role"];
  content: string;
  speakerId: string;
  speakerName: string;
  presentCharacterIds: string[];
  innerThoughts: string;
  kind: Message["kind"];
};

async function askModel(owner: string, messages: ChatTurn[]): Promise<string> {
  const settings = await getSettings(owner);
  if (!settings.apiKey) return "";
  return completeLlm(
    {
      baseUrl: settings.baseUrl,
      apiKey: settings.apiKey,
      model: settings.model,
      temperature: settings.temperature,
      maxTokens: settings.maxTokens,
    },
    messages,
  );
}

function otherNames(bundle: Bundle, self: Character): string[] {
  return [
    "小志",
    bundle.room.heroineName || bundle.script.heroineName,
    ...bundle.characters.filter((character) => character.id !== self.id).map((character) => character.name),
  ].filter(Boolean);
}

async function buildTurn(input: {
  owner: string;
  bundle: Bundle;
  userText: string;
  focusIds: string[];
  extraHistory: Message[];
}): Promise<DraftMessage[]> {
  const { bundle } = input;
  const onStageIds = bundle.room.onStageIds;
  const namedIds = namedCharacterIds(input.userText, bundle.characters, onStageIds);
  const speakerIds = chooseSpeakers({
    characters: bundle.characters,
    onStageIds,
    pendingSpeakerIds: bundle.room.pendingSpeakerIds,
    namedIds,
    focusIds: input.focusIds,
  });
  const allowed = new Set(onStageIds);
  const fallbackPlan: DirectorPlan = previewPlan({ room: bundle.room, speakerIds });
  const historyMessages = [...bundle.messages, ...input.extraHistory];
  let plan = fallbackPlan;
  const settings = await getSettings(input.owner);
  if (settings.apiKey) {
    const raw = await askModel(input.owner, [
      {
        role: "system",
        content: compileDirectorPrompt({
          script: bundle.script,
          room: bundle.room,
          characters: bundle.characters,
          relationships: bundle.relationships,
          onStageIds,
          pendingSpeakerIds: bundle.room.pendingSpeakerIds,
          namedIds,
          focusIds: input.focusIds,
        }),
      },
      {
        role: "user",
        content: `${historyForDirector(recentTranscript(historyMessages, 30))}\n\n请给出本轮场控安排。`,
      },
    ]);
    plan = parseDirectorPlan(raw, fallbackPlan, allowed);
  }
  const forced = chooseSpeakers({
    characters: bundle.characters,
    onStageIds,
    pendingSpeakerIds: bundle.room.pendingSpeakerIds,
    namedIds,
    focusIds: plan.speakerIds,
  });
  plan = { ...plan, speakerIds: forced.length ? forced : speakerIds, scene: plan.scene || defaultScene(bundle.room) };
  if (namedIds[0] && plan.speakerIds[0] !== namedIds[0] && onStageIds.includes(namedIds[0])) {
    plan.speakerIds = [namedIds[0], ...plan.speakerIds.filter((id) => id !== namedIds[0])].slice(
      0,
      Math.max(3, bundle.room.pendingSpeakerIds.length),
    );
  }
  for (const pending of bundle.room.pendingSpeakerIds) {
    if (onStageIds.includes(pending) && !plan.speakerIds.includes(pending)) plan.speakerIds.push(pending);
  }

  const drafts: DraftMessage[] = [
    {
      role: "assistant",
      content: formatDirectorContent(plan),
      speakerId: "director",
      speakerName: "场控",
      presentCharacterIds: onStageIds,
      innerThoughts: "",
      kind: "director",
    },
  ];

  const spoken: Message[] = [];
  for (const speakerId of plan.speakerIds) {
    const self = bundle.characters.find((character) => character.id === speakerId);
    if (!self) continue;
    const visible = historyForCharacter([...historyMessages, ...spoken], self.id, self.name);
    const prompt = compileCharacterPrompt({
      script: bundle.script,
      room: bundle.room,
      characters: bundle.characters,
      relationships: bundle.relationships,
      self,
    });
    let reply: CharacterReply = previewReply(self.name, input.userText);
    if (settings.apiKey) {
      const payload = characterPayloadText(prompt, visible);
      const raw = await askModel(input.owner, [
        { role: "system", content: payload },
        { role: "user", content: "请只以你自己的身份回应这一轮。" },
      ]);
      reply = parseCharacterReply(raw, reply);
      const names = otherNames(bundle, self);
      const bad = speechViolations(`${reply.action}\n${reply.speech}`, self.name, names);
      if (bad.length) {
        const retry = await askModel(input.owner, [
          { role: "system", content: payload },
          {
            role: "user",
            content: `上次不合格，因为替这些人说话或行动：${bad.join("、")}。请重写，只写你自己。`,
          },
        ]);
        reply = parseCharacterReply(retry, reply);
        if (speechViolations(`${reply.action}\n${reply.speech}`, self.name, names).length) {
          reply = trimViolations(reply, self.name, names);
        }
      }
    }
    if (!reply.speech && !reply.action) reply = previewReply(self.name, input.userText);
    const message: Message = {
      id: `draft-${self.id}`,
      roomId: bundle.room.id,
      role: "assistant",
      content: formatSpeechContent(reply),
      createdAt: new Date().toISOString(),
      speakerId: self.id,
      speakerName: self.name,
      presentCharacterIds: onStageIds,
      innerThoughts: reply.innerThoughts,
      kind: "speech",
      clientMessageId: "",
    };
    spoken.push(message);
    drafts.push({
      role: "assistant",
      content: message.content,
      speakerId: self.id,
      speakerName: self.name,
      presentCharacterIds: onStageIds,
      innerThoughts: reply.innerThoughts,
      kind: "speech",
    });
  }
  return drafts;
}

function lastTurnIds(messages: Message[]): string[] {
  const ids: string[] = [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.kind === "director" || message.kind === "speech") ids.push(message.id);
    else break;
  }
  return ids.reverse();
}

export async function runDirector(input: {
  owner: string;
  roomId: string;
  mode: "continue" | "speak" | "regenerate";
  userText?: string;
  focusIds?: string[];
  clientMessageId?: string;
}): Promise<Response> {
  const bundle = await getRoomBundle(input.owner, input.roomId);
  if (!bundle) return Response.json({ error: "剧组不存在" }, { status: 404 });
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => controller.enqueue(encoder.encode(sse(payload)));
      try {
        let latest = bundle;
        const extraHistory: Message[] = [];
        if (input.mode === "speak") {
          const text = (input.userText ?? "").trim();
          if (!text) throw new Error("请先写下这一幕");
          if (text.length > 8000) throw new Error("这一段太长了");
          const clientMessageId = (input.clientMessageId ?? "").trim().slice(0, 80);
          const existing = clientMessageId ? await findClientMessage(input.owner, input.roomId, clientMessageId) : null;
          const userMessage =
            existing ??
            (await addMessage(input.owner, input.roomId, "user", text, {
              speakerId: "heroine",
              speakerName: "小志",
              presentCharacterIds: latest.room.onStageIds,
              kind: "user",
              clientMessageId,
            }));
          send({ type: "user", message: userMessage });
          latest = (await getRoomBundle(input.owner, input.roomId)) ?? latest;
          if (existing) {
            const index = latest.messages.findIndex((message) => message.id === existing.id);
            const after = index >= 0 ? latest.messages.slice(index + 1) : [];
            if (after.some((message) => message.kind === "director" || message.kind === "speech")) {
              send({ type: "done", messages: after });
              return;
            }
          }
        }
        const previousTurn = input.mode === "regenerate" ? lastTurnIds(latest.messages) : [];
        const historyBundle =
          input.mode === "regenerate"
            ? { ...latest, messages: latest.messages.filter((message) => !previousTurn.includes(message.id)) }
            : latest;
        const drafts = await buildTurn({
          owner: input.owner,
          bundle: historyBundle,
          userText: input.userText ?? "",
          focusIds: input.focusIds ?? [],
          extraHistory: input.mode === "speak" ? [] : extraHistory,
        });
        const saved: Message[] = [];
        await withTransaction(async () => {
          if (input.mode === "regenerate" && previousTurn.length) {
            await deleteMessages(input.owner, previousTurn);
          }
          for (const draft of drafts) {
            saved.push(await addMessage(input.owner, input.roomId, draft.role, draft.content, draft));
          }
          if (latest.room.pendingSpeakerIds.length) {
            await updateRoom(input.owner, input.roomId, { pendingSpeakerIds: [] });
          }
        });
        for (const message of saved) send({ type: "message", message });
        send({ type: "done", messages: saved });
      } catch (error) {
        send({ type: "error", error: explainLlmError(error) });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "private, no-store",
    },
  });
}

export async function organizeMemory(owner: string, roomId: string): Promise<{
  memoryEvents: string;
  memoryRelations: string;
  memoryForeshadow: string;
}> {
  const bundle = await getRoomBundle(owner, roomId);
  if (!bundle) throw new Error("剧组不存在");
  const settings = await getSettings(owner);
  let raw = "";
  if (!settings.apiKey) {
    raw = JSON.stringify({
      events: bundle.room.memoryEvents,
      relations: bundle.relationships.map((rel) => `${rel.label}：${rel.attitude}`).join("\n"),
      foreshadow: bundle.room.memoryForeshadow,
      relationships: [],
    });
  } else {
    raw = await completeLlm(
      {
        baseUrl: settings.baseUrl,
        apiKey: settings.apiKey,
        model: settings.model,
        temperature: 0.3,
        maxTokens: Math.min(settings.maxTokens, 1800),
      },
      [
        {
          role: "system",
          content:
            '你是记忆整理员。只输出 JSON：{"events":"...","relations":"...","foreshadow":"...","relationships":[{"from":"角色名或女主名","to":"角色名或女主名","type":"love|trust|hostile|secret","label":"短标签","attitude":"当前态度"}]}。不要写故事，不要替小志补心理。',
        },
        {
          role: "user",
          content: historyForDirector(recentTranscript(bundle.messages, 30)),
        },
      ],
    );
  }
  const parsed = parseMemory(raw);
  await updateRoom(owner, roomId, {
    memoryEvents: parsed.events,
    memoryRelations: parsed.relations,
    memoryForeshadow: parsed.foreshadow,
  });
  const heroineName = bundle.room.heroineName || bundle.script.heroineName;
  for (const rel of parsed.relationships) {
    const fromId = resolvePerson(rel.from, heroineName, bundle.characters);
    const toId = resolvePerson(rel.to, heroineName, bundle.characters);
    if (!fromId || !toId || fromId === toId) continue;
    await upsertRoomRelationship(owner, roomId, {
      fromId,
      toId,
      relType: rel.type,
      label: rel.label,
      attitude: rel.attitude,
      isKey: true,
    });
  }
  return {
    memoryEvents: parsed.events,
    memoryRelations: parsed.relations,
    memoryForeshadow: parsed.foreshadow,
  };
}

function resolvePerson(name: string, heroineName: string, characters: Character[]): string {
  const trimmed = name.trim();
  if (!trimmed) return "";
  if (trimmed === "heroine" || trimmed === "女主" || trimmed === "小志" || trimmed === heroineName) return "heroine";
  return characters.find((character) => character.name === trimmed)?.id ?? "";
}

function parseMemory(raw: string): {
  events: string;
  relations: string;
  foreshadow: string;
  relationships: Array<{ from: string; to: string; type: "love" | "trust" | "hostile" | "secret"; label: string; attitude: string }>;
} {
  const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  try {
    const json = JSON.parse(cleaned) as {
      events?: string;
      relations?: string;
      foreshadow?: string;
      relationships?: Array<{ from?: string; to?: string; type?: string; label?: string; attitude?: string }>;
    };
    return {
      events: String(json.events ?? ""),
      relations: String(json.relations ?? ""),
      foreshadow: String(json.foreshadow ?? ""),
      relationships: (json.relationships ?? []).map((item) => ({
        from: String(item.from ?? ""),
        to: String(item.to ?? ""),
        type: item.type === "love" || item.type === "hostile" || item.type === "secret" ? item.type : "trust",
        label: String(item.label ?? ""),
        attitude: String(item.attitude ?? ""),
      })),
    };
  } catch {
    return { events: cleaned.slice(0, 4000), relations: "", foreshadow: "", relationships: [] };
  }
}
