"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ImageField, Portrait } from "./ImageField";
import { RelationshipGraph } from "./RelationshipGraph";
import { api } from "@/lib/client";
import {
  PROVIDERS,
  THEME_COLORS,
  type Character,
  type Message,
  type Relationship,
  type Room,
  type Script,
  type ScriptDetail,
  type SettingsPublic,
} from "@/lib/types";

type Bundle = {
  room: Room;
  script: Script;
  characters: Character[];
  messages: Message[];
  relationships: Relationship[];
};

type View = "home" | "detail" | "create" | "chat" | "edit" | "character" | "settings" | "graph";

const emptyCharacter = {
  name: "",
  title: "",
  faction: "配角",
  color: THEME_COLORS[0],
  avatar: "",
  appearance: "",
  personality: "",
  speech: "",
  secrets: "",
  relationships: "",
  defaultOnStage: false,
};

function confirmTwice(message: string): boolean {
  return window.confirm(message) && window.confirm("请再确认一次，此操作不能撤销。");
}

function SpeechBody({ content }: { content: string }) {
  const parts = content.split(/\n\s*\n/);
  return (
    <div className="speech-body">
      {parts.map((part, index) => {
        const trimmed = part.trim();
        const action = trimmed.match(/^`([\s\S]+)`$/);
        if (action) return <p key={index} className="speech-action">{action[1]}</p>;
        return (
          <p key={index} className="speech-line">
            {trimmed}
          </p>
        );
      })}
    </div>
  );
}

export function GardenApp() {
  const [view, setView] = useState<View>("home");
  const [scripts, setScripts] = useState<Script[]>([]);
  const [script, setScript] = useState<ScriptDetail | null>(null);
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [settings, setSettings] = useState<SettingsPublic | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [introOpen, setIntroOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [roomName, setRoomName] = useState("");
  const [onStagePick, setOnStagePick] = useState<string[]>([]);
  const [openThoughts, setOpenThoughts] = useState<Record<string, boolean>>({});
  const [characterId, setCharacterId] = useState<string | null>(null);
  const [characterDraft, setCharacterDraft] = useState(emptyCharacter);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [testResult, setTestResult] = useState("");
  const [focusIds, setFocusIds] = useState<string[]>([]);
  const clientMessageId = useRef("");
  const storyRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const viewingCharacter = script?.characters.find((item) => item.id === characterId) ?? bundle?.characters.find((item) => item.id === characterId) ?? null;

  function flash(text: string) {
    setNotice(text);
    window.setTimeout(() => setNotice((current) => (current === text ? "" : current)), 2200);
  }

  async function guard(action: () => Promise<void>, ok?: string) {
    setError("");
    try {
      await action();
      if (ok) flash(ok);
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败");
    }
  }

  async function refreshHome() {
    const data = await api<{ scripts: Script[]; settings: SettingsPublic }>("/api/bootstrap");
    setScripts(data.scripts);
    setSettings(data.settings);
  }

  async function openDetail(id: string) {
    const data = await api<{ script: ScriptDetail }>(`/api/scripts/${id}`);
    setScript(data.script);
    setBundle(null);
    setIntroOpen(false);
    setMenuOpen(false);
    setView("detail");
  }

  async function openRoom(id: string) {
    const data = await api<Bundle>(`/api/rooms/${id}`);
    setBundle(data);
    setScript((current) => current ?? null);
    if (!script || script.id !== data.script.id) {
      const detail = await api<{ script: ScriptDetail }>(`/api/scripts/${data.script.id}`);
      setScript(detail.script);
    }
    setFocusIds([]);
    setView("chat");
  }

  useEffect(() => {
    void refreshHome().catch((err: unknown) => setError(err instanceof Error ? err.message : "加载失败"));
  }, []);

  useEffect(() => {
    storyRef.current?.scrollTo({ top: storyRef.current.scrollHeight });
  }, [bundle?.messages.length, view]);

  const intro = script?.worldbuilding || script?.openingScene || "";
  const introShort = intro.length > 72 && !introOpen ? `${intro.slice(0, 72)}…` : intro;

  async function runChat(mode: "continue" | "speak" | "regenerate") {
    if (!bundle || busy) return;
    if (mode === "speak" && !draft.trim()) return;
    setBusy(true);
    setError("");
    if (mode === "speak" && !clientMessageId.current) clientMessageId.current = crypto.randomUUID();
    try {
      const response = await fetch(`/api/rooms/${bundle.room.id}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode,
          text: draft,
          focusIds,
          clientMessageId: mode === "speak" ? clientMessageId.current : "",
        }),
      });
      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "生成失败");
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          const line = part.replace(/^data:\s*/, "");
          if (!line) continue;
          const event = JSON.parse(line) as { type: string; error?: string };
          if (event.type === "error") throw new Error(event.error || "生成失败");
        }
      }
      if (mode === "speak") {
        setDraft("");
        clientMessageId.current = "";
      }
      await openRoom(bundle.room.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "生成失败");
      if (bundle) await openRoom(bundle.room.id).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  const onStage = useMemo(
    () => bundle?.characters.filter((character) => bundle.room.onStageIds.includes(character.id)) ?? [],
    [bundle],
  );

  return (
    <div className="theater">
      {error ? <p className="toast">{error}</p> : null}
      {!error && notice ? <p className="notice">{notice}</p> : null}

      {view === "home" ? (
        <>
          <header className="topbar">
            <span />
            <h1>花园</h1>
            <button type="button" className="icon-btn" onClick={() => setView("settings")} aria-label="设置">
              ···
            </button>
          </header>
          <div className="page-body">
            {scripts.length === 0 ? <p className="hint">还没有剧本。点右下角加号新建或导入。</p> : null}
            <div className="cover-grid">
              {scripts.map((item) => (
                <button key={item.id} type="button" className="cover-card" onClick={() => void guard(() => openDetail(item.id))}>
                  {item.coverImage ? <img src={item.coverImage} alt="" /> : <i style={{ background: item.coverColor }} />}
                  <b>{item.title}</b>
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="fab" onClick={() => setPlusOpen(true)} aria-label="新建或导入">
            +
          </button>
        </>
      ) : null}

      {view === "detail" && script ? (
        <>
          <header className="topbar">
            <button type="button" className="icon-btn" onClick={() => { setView("home"); void refreshHome(); }} aria-label="返回">
              ‹
            </button>
            <h1>{script.title}</h1>
            <button type="button" className="icon-btn" onClick={() => setMenuOpen((open) => !open)} aria-label="更多">
              ···
            </button>
          </header>
          {menuOpen ? (
            <div className="menu-pop">
              <button type="button" onClick={() => { setMenuOpen(false); setView("edit"); }}>编辑剧本</button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  window.location.href = `/api/scripts/${script.id}/export`;
                  flash("已开始导出");
                }}
              >
                导出
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void guard(async () => {
                    if (!confirmTwice(`删除剧本「${script.title}」？`)) return;
                    await api(`/api/scripts/${script.id}`, { method: "DELETE" });
                    setScript(null);
                    await refreshHome();
                    setView("home");
                  });
                }}
              >
                删除剧本
              </button>
            </div>
          ) : null}
          <div className="page-body stack detail-body">
            <div className="detail-cover">
              {script.coverImage ? <img src={script.coverImage} alt="" /> : <i style={{ background: script.coverColor }} />}
              <h2>{script.title}</h2>
            </div>
            <section className="card">
              <h3 className="section-title">剧本介绍</h3>
              <p className="intro-text">{introShort || "还没有介绍。"}</p>
              {intro.length > 72 ? (
                <button type="button" className="text-btn" onClick={() => setIntroOpen((open) => !open)}>
                  {introOpen ? "收起" : "阅读全文"}
                </button>
              ) : null}
            </section>
            <section className="card">
              <div className="row spread">
                <h3 className="section-title">人物介绍</h3>
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => {
                    setCharacterId(null);
                    setCharacterDraft(emptyCharacter);
                    setView("character");
                  }}
                >
                  新增
                </button>
              </div>
              {script.characters.map((character) => (
                <button
                  key={character.id}
                  type="button"
                  className="cast-row"
                  onClick={() => {
                    setCharacterId(character.id);
                    setView("character");
                  }}
                >
                  <Portrait value={character.avatar} fallback={character.name} color={character.color} />
                  <div>
                    <b>{character.name}</b>
                    <small>{character.title || character.personality.slice(0, 24) || "查看设定"}</small>
                  </div>
                  <span className="chev">›</span>
                </button>
              ))}
            </section>
            <section className="card">
              <h3 className="section-title">已有剧组</h3>
              {script.rooms.length === 0 ? <p className="muted">还没有剧组。</p> : null}
              {script.rooms.map((room) => (
                <div key={room.id} className="room-row">
                  <button type="button" className="room-item" onClick={() => void guard(() => openRoom(room.id))}>
                    {room.name}
                  </button>
                  <button
                    type="button"
                    className="text-btn"
                    onClick={() =>
                      void guard(async () => {
                        if (!confirmTwice(`删除剧组「${room.name}」？`)) return;
                        await api(`/api/rooms/${room.id}`, { method: "DELETE" });
                        await openDetail(script.id);
                      })
                    }
                  >
                    删除
                  </button>
                </div>
              ))}
            </section>
          </div>
          <div className="page-foot">
            <button
              type="button"
              className="btn block"
              onClick={() => {
                setRoomName("");
                setOnStagePick(script.characters.filter((character) => character.defaultOnStage).map((character) => character.id));
                setView("create");
              }}
            >
              创建剧组
            </button>
          </div>
        </>
      ) : null}

      {view === "create" && script ? (
        <>
          <header className="topbar">
            <button type="button" className="icon-btn" onClick={() => setView("detail")} aria-label="返回">
              ‹
            </button>
            <h1>创建剧组</h1>
            <span />
          </header>
          <div className="page-body stack">
            <label className="field-label">剧组名</label>
            <input className="input" placeholder="不填则自动起名" value={roomName} onChange={(e) => setRoomName(e.target.value)} />
            <p className="muted">你将扮演女主 {script.heroineName || "女主"}。</p>
            <h3 className="section-title">开场谁在场</h3>
            {script.characters.map((character) => {
              const on = onStagePick.includes(character.id);
              return (
                <button
                  key={character.id}
                  type="button"
                  className="list-row"
                  onClick={() =>
                    setOnStagePick((ids) => (on ? ids.filter((id) => id !== character.id) : [...ids, character.id]))
                  }
                >
                  <span>{character.name}</span>
                  <span className="value">{on ? "在场" : "未出场"}</span>
                </button>
              );
            })}
          </div>
          <div className="page-foot">
            <button
              type="button"
              className="btn block"
              onClick={() =>
                void guard(async () => {
                  const data = await api<{ id: string }>(`/api/scripts/${script.id}/rooms`, {
                    method: "POST",
                    body: JSON.stringify({ name: roomName, onStageIds: onStagePick }),
                  });
                  await openRoom(data.id);
                })
              }
            >
              确认并进入
            </button>
          </div>
        </>
      ) : null}

      {view === "chat" && bundle ? (
        <>
          <header className="topbar">
            <button
              type="button"
              className="icon-btn"
              onClick={() => void guard(() => openDetail(bundle.script.id))}
              aria-label="返回"
            >
              ‹
            </button>
            <h1>
              {bundle.room.name}
              <span className="sub">{bundle.script.title}</span>
            </h1>
            <button type="button" className="icon-btn" onClick={() => setMenuOpen((open) => !open)} aria-label="更多">
              ···
            </button>
          </header>
          {menuOpen ? (
            <div className="menu-pop">
              <button type="button" onClick={() => { setMenuOpen(false); setView("graph"); }}>关系网</button>
              <button
                type="button"
                onClick={() =>
                  void guard(async () => {
                    const last = bundle.messages[bundle.messages.length - 1];
                    if (!last) return;
                    if (!confirmTwice("回退到上一节点？之后的剧情会删掉。")) return;
                    await api(`/api/rooms/${bundle.room.id}/rewind`, {
                      method: "POST",
                      body: JSON.stringify({ messageId: last.id }),
                    });
                    setMenuOpen(false);
                    await openRoom(bundle.room.id);
                  })
                }
              >
                回退剧情
              </button>
            </div>
          ) : null}
          <div className="stage">
            <div className="story" ref={storyRef}>
              {bundle.messages.map((message) => {
                if (message.kind === "notice") {
                  return (
                    <p key={message.id} className="scene-note">
                      {message.content}
                    </p>
                  );
                }
                if (message.kind === "director" || message.kind === "opening") {
                  const long = message.kind === "opening" || message.content.length > 160;
                  const lines = message.content.split("\n");
                  const stamp = /^【.+】$/.test(lines[0]?.trim() ?? "") ? lines[0].trim() : "";
                  const rest = (stamp ? lines.slice(1).join("\n") : message.content).trim();
                  return (
                    <div key={message.id}>
                      {stamp ? <p className="scene-stamp">{stamp}</p> : null}
                      {rest ? <p className={long ? "opening-note" : "scene-note"}>{rest}</p> : null}
                    </div>
                  );
                }
                if (message.kind === "user" || message.role === "user") {
                  return (
                    <div key={message.id} className="wx-row me">
                      <div className="wx-bubble me">{message.content}</div>
                    </div>
                  );
                }
                const character = bundle.characters.find((item) => item.id === message.speakerId);
                return (
                  <div key={message.id} className="wx-row">
                    <Portrait value={character?.avatar || ""} fallback={message.speakerName} color={character?.color} size={36} />
                    <div>
                      <small className="wx-name">{message.speakerName}</small>
                      <div className="wx-bubble">
                        <SpeechBody content={message.content} />
                        {message.innerThoughts ? (
                          <button
                            type="button"
                            className="thought-btn"
                            onClick={() => setOpenThoughts((current) => ({ ...current, [message.id]: !current[message.id] }))}
                          >
                            心声
                          </button>
                        ) : null}
                        {openThoughts[message.id] ? <p className="thought-text">{message.innerThoughts}</p> : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="composer">
              <div className="chips">
                {bundle.characters.map((character) => {
                  const on = bundle.room.onStageIds.includes(character.id);
                  return (
                    <button
                      key={character.id}
                      type="button"
                      className={`chip ${on ? "on" : ""}`}
                      onClick={() =>
                        void guard(async () => {
                          await api(`/api/rooms/${bundle.room.id}/presence`, {
                            method: "POST",
                            body: JSON.stringify({ characterId: character.id, action: on ? "leave" : "enter" }),
                          });
                          await openRoom(bundle.room.id);
                        })
                      }
                    >
                      {character.name} · {on ? "退场" : "登场"}
                    </button>
                  );
                })}
              </div>
              <div className="chips">
                {onStage.map((character) => (
                  <button
                    key={character.id}
                    type="button"
                    className={`chip ${focusIds.includes(character.id) ? "on" : ""}`}
                    onClick={() =>
                      setFocusIds((ids) => (ids.includes(character.id) ? ids.filter((id) => id !== character.id) : [...ids, character.id]))
                    }
                  >
                    @{character.name}
                  </button>
                ))}
              </div>
              <textarea
                className="area composer-input"
                rows={3}
                placeholder="写下小志的言行"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  clientMessageId.current = "";
                }}
              />
              <div className="composer-actions">
                <button type="button" className="btn block" disabled={busy || !draft.trim()} onClick={() => void runChat("speak")}>
                  {busy ? "正在推进…" : "发送"}
                </button>
                <div className="composer-meta">
                  <button type="button" className="text-btn" disabled={busy} onClick={() => void runChat("continue")}>
                    继续
                  </button>
                  <button type="button" className="text-btn" disabled={busy} onClick={() => void runChat("regenerate")}>
                    重写上一幕
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : null}

      {view === "edit" && script ? (
        <>
          <header className="topbar">
            <button type="button" className="icon-btn" onClick={() => setView("detail")} aria-label="返回">‹</button>
            <h1>编辑剧本</h1>
            <span />
          </header>
          <div className="page-body stack">
            <input className="input" value={script.title} onChange={(e) => setScript({ ...script, title: e.target.value })} />
            <ImageField label="封面" value={script.coverImage} onChange={(coverImage) => setScript({ ...script, coverImage })} shape="cover" />
            <textarea className="area" rows={6} value={script.worldbuilding} onChange={(e) => setScript({ ...script, worldbuilding: e.target.value })} />
            <textarea className="area" rows={4} value={script.openingScene} onChange={(e) => setScript({ ...script, openingScene: e.target.value })} />
            <input className="input" value={script.heroineName} onChange={(e) => setScript({ ...script, heroineName: e.target.value })} />
            <textarea className="area" rows={3} value={script.heroineIdentity} onChange={(e) => setScript({ ...script, heroineIdentity: e.target.value })} />
            <button
              type="button"
              className="btn block"
              onClick={() =>
                void guard(async () => {
                  await api(`/api/scripts/${script.id}`, {
                    method: "PATCH",
                    body: JSON.stringify({
                      title: script.title,
                      coverImage: script.coverImage,
                      worldbuilding: script.worldbuilding,
                      openingScene: script.openingScene,
                      heroineName: script.heroineName,
                      heroineIdentity: script.heroineIdentity,
                    }),
                  });
                  await openDetail(script.id);
                }, "已保存")
              }
            >
              保存
            </button>
          </div>
        </>
      ) : null}

      {view === "character" && script ? (
        <>
          <header className="topbar">
            <button type="button" className="icon-btn" onClick={() => setView(bundle && view === "character" ? "detail" : "detail")} aria-label="返回">‹</button>
            <h1>{viewingCharacter?.name || "角色"}</h1>
            <span />
          </header>
          <div className="page-body stack">
            {viewingCharacter && characterDraft.name === "" && characterId ? (
              <CharacterReader
                character={viewingCharacter}
                onEdit={() =>
                  setCharacterDraft({
                    name: viewingCharacter.name,
                    title: viewingCharacter.title,
                    faction: viewingCharacter.faction,
                    color: viewingCharacter.color,
                    avatar: viewingCharacter.avatar,
                    appearance: viewingCharacter.appearance,
                    personality: viewingCharacter.personality,
                    speech: viewingCharacter.speech,
                    secrets: viewingCharacter.secrets,
                    relationships: viewingCharacter.relationships,
                    defaultOnStage: viewingCharacter.defaultOnStage,
                  })
                }
                onDelete={() =>
                  void guard(async () => {
                    if (!confirmTwice(`删除角色「${viewingCharacter.name}」？`)) return;
                    await api(`/api/characters/${viewingCharacter.id}`, { method: "DELETE" });
                    await openDetail(script.id);
                  })
                }
              />
            ) : (
              <>
                <input className="input" placeholder="姓名" value={characterDraft.name} onChange={(e) => setCharacterDraft({ ...characterDraft, name: e.target.value })} />
                <input className="input" placeholder="身份" value={characterDraft.title} onChange={(e) => setCharacterDraft({ ...characterDraft, title: e.target.value })} />
                <ImageField label="头像" value={characterDraft.avatar} onChange={(avatar) => setCharacterDraft({ ...characterDraft, avatar })} />
                <textarea className="area" placeholder="外貌" value={characterDraft.appearance} onChange={(e) => setCharacterDraft({ ...characterDraft, appearance: e.target.value })} />
                <textarea className="area" placeholder="性格" value={characterDraft.personality} onChange={(e) => setCharacterDraft({ ...characterDraft, personality: e.target.value })} />
                <textarea className="area" placeholder="口吻" value={characterDraft.speech} onChange={(e) => setCharacterDraft({ ...characterDraft, speech: e.target.value })} />
                <textarea className="area" placeholder="秘密" value={characterDraft.secrets} onChange={(e) => setCharacterDraft({ ...characterDraft, secrets: e.target.value })} />
                <label className="check">
                  <input
                    type="checkbox"
                    checked={characterDraft.defaultOnStage}
                    onChange={(e) => setCharacterDraft({ ...characterDraft, defaultOnStage: e.target.checked })}
                  />
                  默认在场
                </label>
                <button
                  type="button"
                  className="btn block"
                  onClick={() =>
                    void guard(async () => {
                      if (!characterDraft.name.trim()) throw new Error("请填写角色姓名");
                      if (characterId && viewingCharacter) {
                        await api(`/api/characters/${characterId}`, { method: "PATCH", body: JSON.stringify(characterDraft) });
                      } else {
                        await api(`/api/scripts/${script.id}/characters`, { method: "POST", body: JSON.stringify(characterDraft) });
                      }
                      await openDetail(script.id);
                    }, "已保存")
                  }
                >
                  保存
                </button>
              </>
            )}
          </div>
        </>
      ) : null}

      {view === "graph" && bundle ? (
        <>
          <header className="topbar">
            <button type="button" className="icon-btn" onClick={() => setView("chat")} aria-label="返回">‹</button>
            <h1>关系网</h1>
            <span />
          </header>
          <div className="page-body">
            <RelationshipGraph
              characters={bundle.characters}
              relationships={bundle.relationships}
              heroineName={bundle.room.heroineName || bundle.script.heroineName}
              heroineAvatar={bundle.room.heroineAvatar}
              onSave={async (rel) => {
                await api(`/api/rooms/${bundle.room.id}/relationships`, { method: "POST", body: JSON.stringify(rel) });
                await openRoom(bundle.room.id);
                setView("graph");
              }}
              onDelete={async (relId) => {
                await api(`/api/rooms/${bundle.room.id}/relationships?relId=${relId}`, { method: "DELETE" });
                await openRoom(bundle.room.id);
                setView("graph");
              }}
            />
          </div>
        </>
      ) : null}

      {view === "settings" ? (
        <>
          <header className="topbar">
            <button type="button" className="icon-btn" onClick={() => setView("home")} aria-label="返回">‹</button>
            <h1>设置</h1>
            <span />
          </header>
          <div className="page-body stack">
            <select
              className="input"
              value={settings?.provider ?? "deepseek"}
              onChange={(e) => {
                const provider = PROVIDERS.find((item) => item.id === e.target.value);
                if (!settings || !provider) return;
                setSettings({ ...settings, provider: provider.id, baseUrl: provider.baseUrl || settings.baseUrl, model: provider.model || settings.model });
              }}
            >
              {PROVIDERS.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
            <input className="input" value={settings?.baseUrl ?? ""} onChange={(e) => settings && setSettings({ ...settings, baseUrl: e.target.value })} />
            <input className="input" value={settings?.model ?? ""} onChange={(e) => settings && setSettings({ ...settings, model: e.target.value })} />
            <input className="input" type="password" placeholder={settings?.hasKey ? settings.keyHint : "API Key"} value={apiKeyInput} onChange={(e) => setApiKeyInput(e.target.value)} />
            <button
              type="button"
              className="btn block"
              onClick={() =>
                void guard(async () => {
                  const next = await api<SettingsPublic>("/api/settings", {
                    method: "PUT",
                    body: JSON.stringify({
                      provider: settings?.provider,
                      baseUrl: settings?.baseUrl,
                      model: settings?.model,
                      apiKey: apiKeyInput || undefined,
                    }),
                  });
                  setSettings(next);
                  setApiKeyInput("");
                }, "已保存")
              }
            >
              保存设置
            </button>
            <button
              type="button"
              className="btn ghost block"
              onClick={() =>
                void guard(async () => {
                  const data = await api<{ reply: string }>("/api/settings/test", { method: "POST" });
                  setTestResult(data.reply);
                })
              }
            >
              测试连接
            </button>
            {testResult ? <p>{testResult}</p> : null}
          </div>
        </>
      ) : null}

      {plusOpen ? (
        <div className="sheet">
          <div className="card stack">
            <input className="input" placeholder="剧本名" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
            <button
              type="button"
              className="btn block"
              onClick={() =>
                void guard(async () => {
                  const data = await api<{ id: string }>("/api/scripts", { method: "POST", body: JSON.stringify({ title: newTitle }) });
                  setPlusOpen(false);
                  setNewTitle("");
                  await refreshHome();
                  await openDetail(data.id);
                })
              }
            >
              新建剧本
            </button>
            <button type="button" className="btn ghost block" onClick={() => fileRef.current?.click()}>
              导入剧本
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                void guard(async () => {
                  const text = await file.text();
                  const data = await api<{ id: string }>("/api/scripts/import", { method: "POST", body: text });
                  setPlusOpen(false);
                  await refreshHome();
                  await openDetail(data.id);
                });
                event.target.value = "";
              }}
            />
            <button type="button" className="text-btn" onClick={() => setPlusOpen(false)}>取消</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function CharacterReader({
  character,
  onEdit,
  onDelete,
}: {
  character: Character;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="stack">
      <div className="row">
        <Portrait value={character.avatar} fallback={character.name} color={character.color} size={56} />
        <div>
          <b>{character.name}</b>
          <p className="muted">{character.title}</p>
        </div>
      </div>
      <p>{character.appearance || "外貌未写。"}</p>
      <p>{character.personality || "性格未写。"}</p>
      <p>{character.speech || "口吻未写。"}</p>
      <p>{character.relationships || "关系未写。"}</p>
      <p>{character.secrets || "暂无秘密。"}</p>
      <button type="button" className="btn ghost block" onClick={onEdit}>编辑</button>
      <button type="button" className="btn danger block" onClick={onDelete}>删除角色</button>
    </div>
  );
}
