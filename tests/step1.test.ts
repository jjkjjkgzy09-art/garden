import assert from "node:assert/strict";
import test from "node:test";
import { requireViewer } from "../src/lib/auth.ts";
import { runDirector } from "../src/lib/chat.ts";
import { parseImportPayload } from "../src/lib/import-payload.ts";
import {
  characterPayloadText,
  compileCharacterPrompt,
  historyForCharacter,
} from "../src/lib/prompt.ts";
import {
  addMessage,
  createBlankScript,
  createRoom,
  deleteScript,
  ensureSeeded,
  exportScript,
  getRoomBundle,
  getScript,
  importScript,
  insertCharacter,
  listScripts,
  saveSettings,
  updateScript,
} from "../src/lib/store.ts";
import type { Character, Message, Room, Script } from "../src/lib/types.ts";

const ownerA = `test-a-${Date.now()}::production`;
const ownerB = `test-b-${Date.now()}::production`;

function request(): Request {
  return new Request("http://garden.local/api/bootstrap");
}

test("missing real identity is rejected unless local mock is explicitly enabled", async () => {
  const previous = process.env.ALLOW_DEV_MOCK_VIEWER;
  delete process.env.ALLOW_DEV_MOCK_VIEWER;
  const denied = await requireViewer(request());
  assert.equal(denied instanceof Response, true);
  if (denied instanceof Response) {
    assert.equal(denied.status, 401);
    assert.deepEqual(await denied.json(), { error: "未登录" });
  }
  process.env.ALLOW_DEV_MOCK_VIEWER = "1";
  const allowed = await requireViewer(request());
  assert.equal(allowed instanceof Response, false);
  if (previous == null) delete process.env.ALLOW_DEV_MOCK_VIEWER;
  else process.env.ALLOW_DEV_MOCK_VIEWER = previous;
});

test("scripts stay isolated across owners", async () => {
  const id = await createBlankScript(ownerA, "隔离剧本");
  assert.equal(await getScript(ownerB, id), null);
  assert.equal((await listScripts(ownerB)).some((item) => item.id === id), false);
  assert.equal(await deleteScript(ownerB, id), false);
  assert.ok(await getScript(ownerA, id));
});

test("character payload hides another character secret, offstage lines, and inner thoughts", () => {
  const script = {
    worldbuilding: "侯府夜宴",
    hiddenPlot: "粮道图在夹墙",
    heroineName: "沈晚",
    heroineIdentity: "女史",
  } as Script;
  const room = {
    heroineName: "沈晚",
    heroineIdentity: "女史",
    worldbuilding: "侯府夜宴",
  } as Room;
  const a = {
    id: "a",
    name: "裴照",
    title: "侍卫",
    appearance: "黑衣",
    personality: "冷",
    speech: "短句",
    secrets: "袖中密令不可告人",
    relationships: "护着沈晚",
  } as Character;
  const b = {
    id: "b",
    name: "萧承渊",
    title: "将军",
    appearance: "玄甲",
    personality: "稳",
    speech: "缓",
    secrets: "已知图在府中",
    relationships: "试探沈晚",
  } as Character;
  const prompt = compileCharacterPrompt({
    script,
    room,
    characters: [a, b],
    relationships: [],
    self: b,
  });
  const messages: Message[] = [
    {
      id: "1",
      roomId: "r",
      role: "assistant",
      content: "只有裴照在场时说的话",
      createdAt: "",
      speakerId: "a",
      speakerName: "裴照",
      presentCharacterIds: ["a"],
      innerThoughts: "裴照的心声",
      kind: "speech",
      clientMessageId: "",
    },
    {
      id: "2",
      roomId: "r",
      role: "assistant",
      content: "两人都在时裴照说的话",
      createdAt: "",
      speakerId: "a",
      speakerName: "裴照",
      presentCharacterIds: ["a", "b"],
      innerThoughts: "裴照另一段心声",
      kind: "speech",
      clientMessageId: "",
    },
  ];
  const history = historyForCharacter(messages, "b", "萧承渊");
  const payload = characterPayloadText(prompt, history);
  assert.equal(payload.includes("袖中密令不可告人"), false);
  assert.equal(payload.includes("粮道图在夹墙"), false);
  assert.equal(payload.includes("只有裴照在场时说的话"), false);
  assert.equal(payload.includes("两人都在时裴照说的话"), true);
  assert.equal(payload.includes("裴照另一段心声"), false);
  assert.equal(payload.includes("已知图在府中"), true);
});

test("new rooms start with empty memory and sample scripts do not return after delete", async () => {
  const owner = `test-seed-${Date.now()}::production`;
  await ensureSeeded(owner);
  const first = await listScripts(owner);
  assert.equal(first.length, 1);
  const detail = await getScript(owner, first[0].id);
  assert.ok(detail?.rooms[0]);
  const bundle = await getRoomBundle(owner, detail!.rooms[0].id);
  assert.equal(bundle?.room.memoryEvents, "");
  for (const script of await listScripts(owner)) {
    assert.equal(await deleteScript(owner, script.id), true);
  }
  await ensureSeeded(owner);
  assert.equal((await listScripts(owner)).length, 0);
});

test("export and import roundtrip remaps ids, and a bad file writes nothing", async () => {
  const owner = `test-io-${Date.now()}::production`;
  const scriptId = await createBlankScript(owner, "往返剧本");
  await updateScript(owner, scriptId, { worldbuilding: "一座园子", openingScene: "门开了" });
  const character = await insertCharacter(owner, scriptId, {
    name: "阿宁",
    secrets: "藏着一封信",
    defaultOnStage: true,
  });
  const roomId = await createRoom(owner, scriptId, "春夜", [character.id]);
  assert.ok(roomId);
  await addMessage(owner, roomId!, "user", "你来了", {
    speakerId: "heroine",
    speakerName: "小志",
    presentCharacterIds: [character.id],
    kind: "user",
  });
  const exported = await exportScript(owner, scriptId);
  const before = (await listScripts(owner)).length;
  await assert.rejects(() => importScript(owner, { title: "" }), /标题/);
  assert.equal((await listScripts(owner)).length, before);
  const importedId = await importScript(owner, exported);
  assert.notEqual(importedId, scriptId);
  const imported = await getScript(owner, importedId);
  assert.equal(imported?.title, "往返剧本");
  assert.equal(imported?.characters[0]?.name, "阿宁");
  assert.notEqual(imported?.characters[0]?.id, character.id);
  assert.equal(imported?.characters[0]?.secrets, "藏着一封信");
  const importedRoom = await getRoomBundle(owner, imported!.rooms[0].id);
  assert.equal(importedRoom?.room.name, "春夜");
  assert.equal(importedRoom?.messages.some((message) => message.content === "你来了"), true);
  assert.equal(importedRoom?.room.onStageIds[0], imported?.characters[0]?.id);
  parseImportPayload(exported);
});

test("failed regenerate keeps the previous scene, and retrying a send does not duplicate the user line", async () => {
  const owner = `test-chat-${Date.now()}::production`;
  const scriptId = await createBlankScript(owner, "重试剧本");
  const character = await insertCharacter(owner, scriptId, { name: "阿宁", defaultOnStage: true });
  const roomId = await createRoom(owner, scriptId, "夜谈", [character.id]);
  assert.ok(roomId);
  const first = await runDirector({
    owner,
    roomId: roomId!,
    mode: "speak",
    userText: "先坐。",
    clientMessageId: "client-1",
  });
  const firstText = await first.text();
  assert.match(firstText, /"type":"done"/);
  const afterFirst = await getRoomBundle(owner, roomId!);
  const snapshot = afterFirst!.messages.map((message) => message.content);
  await saveSettings(owner, {
    apiKey: "sk-test",
    baseUrl: "https://127.0.0.1/v1",
    model: "demo",
  });
  const regen = await runDirector({ owner, roomId: roomId!, mode: "regenerate" });
  const regenText = await regen.text();
  assert.match(regenText, /"type":"error"/);
  const afterRegen = await getRoomBundle(owner, roomId!);
  assert.deepEqual(
    afterRegen!.messages.map((message) => message.content),
    snapshot,
  );
  await saveSettings(owner, { clearKey: true });
  const retry = await runDirector({
    owner,
    roomId: roomId!,
    mode: "speak",
    userText: "先坐。",
    clientMessageId: "client-1",
  });
  await retry.text();
  const afterRetry = await getRoomBundle(owner, roomId!);
  assert.equal(afterRetry!.messages.filter((message) => message.kind === "user" && message.content === "先坐。").length, 1);
});

test("write validation rejects empty titles, self relationships, and missing records", async () => {
  const owner = `test-write-${Date.now()}::production`;
  await assert.rejects(() => createBlankScript(owner, "   "), /标题/);
  const scriptId = await createBlankScript(owner, "校验剧本");
  assert.equal(await updateScript(owner, "missing-script", { title: "新名字" }), false);
  const character = await insertCharacter(owner, scriptId, { name: "阿宁" });
  const { upsertScriptRelationship } = await import("../src/lib/store.ts");
  await assert.rejects(
    () => upsertScriptRelationship(owner, scriptId, { fromId: character.id, toId: character.id }),
    /自己/,
  );
  await assert.rejects(
    () => upsertScriptRelationship(owner, scriptId, { fromId: character.id, toId: "ghost" }),
    /本剧本角色/,
  );
});
