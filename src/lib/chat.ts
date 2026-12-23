import { simulateReply, streamLlm, type ChatTurn } from "./llm";
import { compileDirectorPrompt, recentTranscript } from "./prompt";
import { addMessage, getRoomBundle, getSettings, updateRoom, upsertRoomRelationship } from "./store";
import type { Character } from "./types";

function sse(data: unknown): string {
  return `data: ${JSON.stringify(data)}\n\n`;
}

export async function runDirector(input: {
  owner: string;
  roomId: string;
  mode: "continue" | "speak" | "regenerate";
  userText?: string;
  focusIds?: string[];
}): Promise<Response> {
  const bundle = await getRoomBundle(input.owner, input.roomId);
  if (!bundle) return Response.json({ error: "剧组不存在" }, { status: 404 });
  const settings = await getSettings(input.owner);
  const focus = bundle.characters.filter((c) => (input.focusIds ?? []).includes(c.id));
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => controller.enqueue(encoder.encode(sse(payload)));
      try {
        if (input.mode === "speak") {
          const text = (input.userText ?? "").trim();
          if (!text) throw new Error("请先写下这一幕");
          if (text.length > 8000) throw new Error("这一段太长了");
          const userMessage = await addMessage(input.owner, input.roomId, "user", text);
          send({ type: "user", message: userMessage });
        }
        if (input.mode === "regenerate") {
          const last = [...bundle.messages].reverse().find((m) => m.role === "assistant");
          if (last) {
            const { sql } = await import("./db");
            await sql("delete from messages where id = $1 and owner = $2", [last.id, input.owner]);
          }
        }
        const latest = await getRoomBundle(input.owner, input.roomId);
        if (!latest) throw new Error("剧组不存在");
        const prompt = compileDirectorPrompt({
          script: latest.script,
          room: latest.room,
          characters: latest.characters,
          relationships: latest.relationships,
          focusNames: focus.map((c) => c.name),
          mode: input.mode === "continue" ? "continue" : "speak",
        });
        const history: ChatTurn[] = [
          { role: "system", content: prompt },
          ...recentTranscript(latest.messages).map((m) => ({
            role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
            content: m.content,
          })),
        ];
        if (input.mode === "continue") {
          history.push({ role: "user", content: "【导演】继续推进一幕。不要替女主做决定。" });
        }
        let full = "";
        if (!settings.apiKey) {
          full = simulateReply({
            heroineName: latest.room.heroineName || latest.script.heroineName,
            onStageNames: latest.characters.filter((c) => latest.room.onStageIds.includes(c.id)).map((c) => c.name),
            focusNames: focus.map((c) => c.name),
            userText: input.userText ?? "",
            mode: input.mode === "continue" ? "continue" : "speak",
          });
          for (const chunk of full.match(/.{1,24}/g) ?? [full]) {
            send({ type: "delta", text: chunk });
          }
        } else {
          full = await streamLlm(
            {
              baseUrl: settings.baseUrl,
              apiKey: settings.apiKey,
              model: settings.model,
              temperature: settings.temperature,
              maxTokens: settings.maxTokens,
            },
            history,
            (delta) => send({ type: "delta", text: delta }),
          );
        }
        if (!full.trim()) throw new Error("模型没有返回内容");
        const message = await addMessage(input.owner, input.roomId, "assistant", full.trim());
        send({ type: "done", message });
      } catch (error) {
        send({ type: "error", error: error instanceof Error ? error.message : "生成失败" });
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
  const prompt = compileDirectorPrompt({
    script: bundle.script,
    room: bundle.room,
    characters: bundle.characters,
    relationships: bundle.relationships,
    focusNames: [],
    mode: "memory",
  });
  let raw = "";
  if (!settings.apiKey) {
    raw = JSON.stringify({
      events: bundle.room.memoryEvents || "夜宴开场，各方试探尚未挑明。",
      relations: bundle.relationships.map((r) => `${r.label}：${r.attitude}`).join("\n"),
      foreshadow: bundle.room.memoryForeshadow || "粮道图与勘合印仍是暗线。",
      relationships: [],
    });
  } else {
    raw = await streamLlm(
      {
        baseUrl: settings.baseUrl,
        apiKey: settings.apiKey,
        model: settings.model,
        temperature: 0.3,
        maxTokens: Math.min(settings.maxTokens, 1800),
      },
      [
        { role: "system", content: prompt },
        {
          role: "user",
          content: recentTranscript(bundle.messages, 30)
            .map((m) => `${m.role === "user" ? "用户" : "导演"}：${m.content}`)
            .join("\n\n"),
        },
      ],
      () => undefined,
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
  if (trimmed === "heroine" || trimmed === "女主" || trimmed === heroineName) return "heroine";
  return characters.find((c) => c.name === trimmed)?.id ?? "";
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
    return {
      events: cleaned.slice(0, 4000),
      relations: "",
      foreshadow: "",
      relationships: [],
    };
  }
}
