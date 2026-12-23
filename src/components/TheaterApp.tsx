"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ImageField, Portrait } from "./ImageField";
import { RelationshipGraph } from "./RelationshipGraph";
import { api } from "@/lib/client";
import {
  FACTIONS,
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

type Sheet = null | "library" | "cast" | "graph" | "more" | "memory" | "room" | "workshop" | "settings";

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

function formatCount(value: number) {
  return value.toLocaleString("zh-CN");
}

function CountedInput({
  value,
  onChange,
  max,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  max: number;
  placeholder?: string;
}) {
  return (
    <div className="field">
      <input className="input" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      <span className={`counter ${value.length > max ? "over" : ""}`}>
        {formatCount(value.length)}/{formatCount(max)}
      </span>
    </div>
  );
}

function CountedArea({
  value,
  onChange,
  max,
  placeholder,
  rows = 5,
}: {
  value: string;
  onChange: (value: string) => void;
  max: number;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <div className="field">
      <textarea className="area" rows={rows} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      <span className={`counter ${value.length > max ? "over" : ""}`}>
        {formatCount(value.length)}/{formatCount(max)}
      </span>
    </div>
  );
}

function Switch({ on, onToggle, label }: { on: boolean; onToggle: () => void; label: string }) {
  return (
    <button type="button" className={`switch ${on ? "on" : ""}`} onClick={onToggle} aria-pressed={on} aria-label={label}>
      <i />
    </button>
  );
}

function renderStory(content: string, characters: Character[], heroineName: string) {
  const names = [heroineName, ...characters.map((c) => c.name)].filter(Boolean);
  return content.split("\n").map((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={index} className="story-gap" />;
    if (/^【.+】$/.test(trimmed)) return <p key={index} className="story-stamp">{trimmed}</p>;
    const dialogue = names
      .map((name) => {
        const prefix = `${name}：`;
        const prefix2 = `${name}:`;
        if (trimmed.startsWith(prefix) || trimmed.startsWith(prefix2)) return name;
        return "";
      })
      .find(Boolean);
    if (dialogue) {
      const character = characters.find((c) => c.name === dialogue);
      return (
        <p key={index} className="story-line dialogue">
          <Portrait value={character?.avatar || ""} fallback={dialogue} color={character?.color} size={28} />
          <span>
            <b>{dialogue}</b>
            {trimmed.slice(dialogue.length)}
          </span>
        </p>
      );
    }
    return (
      <p key={index} className="story-line narrative">
        {trimmed}
      </p>
    );
  });
}

export function TheaterApp() {
  const [scripts, setScripts] = useState<Script[]>([]);
  const [script, setScript] = useState<ScriptDetail | null>(null);
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [settings, setSettings] = useState<SettingsPublic | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [activeMessage, setActiveMessage] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [focusIds, setFocusIds] = useState<string[]>([]);
  const [streaming, setStreaming] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [faction, setFaction] = useState("全部");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [characterDraft, setCharacterDraft] = useState(emptyCharacter);
  const [editingCharacter, setEditingCharacter] = useState<Character | null>(null);
  const [batchNames, setBatchNames] = useState("");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [testResult, setTestResult] = useState("");
  const storyRef = useRef<HTMLDivElement>(null);
  const seenRoom = useRef<string | null>(null);

  const onStage = useMemo(
    () => bundle?.characters.filter((c) => bundle.room.onStageIds.includes(c.id)) ?? [],
    [bundle],
  );

  async function refreshScripts() {
    const data = await api<{ scripts: Script[]; settings: SettingsPublic }>("/api/bootstrap");
    setScripts(data.scripts);
    setSettings(data.settings);
    return data.scripts;
  }

  async function openScript(id: string, roomId?: string) {
    const data = await api<{ script: ScriptDetail }>(`/api/scripts/${id}`);
    setScript(data.script);
    const nextRoom = roomId || data.script.rooms[0]?.id;
    if (nextRoom) await openRoom(nextRoom);
    else {
      setBundle(null);
      setSheet("workshop");
      flash("这个剧本还没有剧组，先完善内容，再回到剧本库新建剧组");
    }
  }

  async function openRoom(id: string) {
    const data = await api<Bundle>(`/api/rooms/${id}`);
    setBundle(data);
    setFocusIds([]);
    setSheet((current) => (current === "library" ? null : current));
  }

  useEffect(() => {
    void refreshScripts()
      .then((list) => {
        if (list[0]) return openScript(list[0].id);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "加载失败"));
    // Initial load only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!bundle) return;
    if (seenRoom.current !== bundle.room.id) {
      seenRoom.current = bundle.room.id;
      storyRef.current?.scrollTo({ top: 0 });
      return;
    }
    storyRef.current?.scrollTo({ top: storyRef.current.scrollHeight, behavior: "smooth" });
    // Scroll on room changes and new messages only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bundle?.room.id, bundle?.messages.length, streaming]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const sync = () => {
      document.documentElement.style.setProperty("--app-h", `${viewport.height}px`);
    };
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    sync();
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
    };
  }, []);

  async function runChat(mode: "continue" | "speak" | "regenerate") {
    if (!bundle || busy) return;
    setBusy(true);
    setError("");
    setStreaming("");
    try {
      const response = await fetch(`/api/rooms/${bundle.room.id}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode, text: draft, focusIds }),
      });
      if (!response.ok || !response.body) throw new Error("生成失败");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let assembled = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          const line = part.replace(/^data:\s*/, "");
          if (!line) continue;
          const event = JSON.parse(line) as { type: string; text?: string; error?: string; message?: Message };
          if (event.type === "delta" && event.text) {
            assembled += event.text;
            setStreaming(assembled);
          }
          if (event.type === "error") throw new Error(event.error || "生成失败");
        }
      }
      setDraft("");
      await openRoom(bundle.room.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "生成失败");
    } finally {
      setStreaming("");
      setBusy(false);
    }
  }

  async function saveRoom(patch: Record<string, unknown>) {
    if (!bundle) return;
    const data = await api<Bundle>(`/api/rooms/${bundle.room.id}`, { method: "PATCH", body: JSON.stringify(patch) });
    setBundle(data);
  }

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

  function goBack() {
    if (sheet === "cast" || sheet === "graph" || sheet === "memory" || sheet === "room" || sheet === "workshop" || sheet === "settings") {
      setSheet("more");
    }
    else setSheet(null);
  }

  const background = bundle?.room.backgroundImage || script?.coverImage || "";
  const dim = bundle?.room.bgDim ?? 62;
  const blur = bundle?.room.bgBlur ?? 0;
  const frost = Math.min(0.92, Math.max(0.55, dim / 100));
  return (
    <div className="theater">
      {background ? (
        <div
          className="stage-bg"
          style={{
            backgroundImage: `url(${background})`,
            filter: `blur(${blur}px)`,
          }}
        />
      ) : null}
      <div className="stage-dim" style={{ background: `rgba(247,247,248,${frost})` }} />

      {!sheet ? (
        <header className="topbar">
          <button type="button" className="icon-btn" onClick={() => setSheet("library")} aria-label="剧本">
            ‹
          </button>
          <h1>
            {script?.title || "花园"}
            <span className="sub">{bundle?.room.name || "选择剧组后即可开演"}</span>
          </h1>
          <button type="button" className="icon-btn" onClick={() => setSheet("more")} aria-label="更多">
            ···
          </button>
        </header>
      ) : null}

      {error ? <p className="toast">{error}</p> : null}
      {!error && notice ? <p className="notice">{notice}</p> : null}

      <div className="layout">
        <main className="stage">
          <div className="story" ref={storyRef}>
            {!bundle ? <p className="hint">从左上角打开剧本，选择剧组后即可开演。</p> : null}
            {bundle && bundle.messages.length === 0 && !streaming ? (
              <p className="hint">写下女主的言行，或点继续推进一幕。未配置 API Key 时会进入预演模式。</p>
            ) : null}
            {bundle?.messages.map((message) => (
              <article
                key={message.id}
                className={`bubble ${message.role}`}
                onClick={() => setActiveMessage((current) => (current === message.id ? null : message.id))}
              >
                {editingId === message.id ? (
                  <div className="stack" onClick={(event) => event.stopPropagation()}>
                    <textarea className="area" rows={6} value={editText} onChange={(e) => setEditText(e.target.value)} />
                    <div className="row">
                      <button
                        type="button"
                        className="btn"
                        onClick={() =>
                          void guard(async () => {
                            await api(`/api/messages/${message.id}`, {
                              method: "PATCH",
                              body: JSON.stringify({ content: editText }),
                            });
                            setEditingId(null);
                            await openRoom(bundle.room.id);
                          }, "已保存")
                        }
                      >
                        保存
                      </button>
                      <button type="button" className="btn ghost" onClick={() => setEditingId(null)}>
                        取消
                      </button>
                    </div>
                  </div>
                ) : message.role === "user" ? (
                  <p className="user-text">{message.content}</p>
                ) : (
                  renderStory(message.content, bundle.characters, bundle.room.heroineName || bundle.script.heroineName)
                )}
                {activeMessage === message.id && editingId !== message.id ? (
                  <div className="msg-actions" onClick={(event) => event.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(message.id);
                        setEditText(message.content);
                      }}
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void guard(async () => {
                          await api(`/api/rooms/${bundle.room.id}/rewind`, {
                            method: "POST",
                            body: JSON.stringify({ messageId: message.id }),
                          });
                          await openRoom(bundle.room.id);
                        })
                      }
                    >
                      回退至此
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void guard(async () => {
                          const data = await api<{ id: string }>(`/api/rooms/${bundle.room.id}/branch`, {
                            method: "POST",
                            body: JSON.stringify({ messageId: message.id }),
                          });
                          if (script) await openScript(script.id, data.id);
                        })
                      }
                    >
                      从此分叉
                    </button>
                  </div>
                ) : null}
              </article>
            ))}
            {streaming ? (
              <article className="bubble assistant streaming">
                {renderStory(streaming, bundle?.characters ?? [], bundle?.room.heroineName || "")}
              </article>
            ) : null}
          </div>
          <div className="composer">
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
              placeholder="写下女主的言行，或导演指令。可用上方 @ 点名角色。"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <div className="composer-actions">
              <button type="button" className="btn block" disabled={busy || !bundle || !draft.trim()} onClick={() => void runChat("speak")}>
                {busy ? "正在推进…" : "发送"}
              </button>
              <div className="composer-meta">
                <button type="button" className="text-btn" disabled={busy || !bundle} onClick={() => void runChat("continue")}>
                  继续推进一幕
                </button>
                <button type="button" className="text-btn" disabled={busy || !bundle} onClick={() => void runChat("regenerate")}>
                  重写上一幕
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>

      {sheet === "library" ? (
        <section className="page">
          <header className="topbar">
            <button type="button" className="icon-btn" onClick={goBack} aria-label="返回">
              ‹
            </button>
            <h1>剧本</h1>
            <span />
          </header>
          <div className="page-body stack">
            <div className="row">
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void guard(async () => {
                    const data = await api<{ id: string }>("/api/scripts", { method: "POST", body: JSON.stringify({ title: "新剧本" }) });
                    await refreshScripts();
                    await openScript(data.id);
                    setSheet("workshop");
                  })
                }
              >
                新建剧本
              </button>
              <label className="btn ghost file-btn">
                导入 JSON
                <input
                  type="file"
                  accept="application/json"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    void guard(async () => {
                      const text = await file.text();
                      const data = await api<{ id: string }>("/api/scripts/import", { method: "POST", body: text });
                      await refreshScripts();
                      await openScript(data.id);
                    });
                    event.target.value = "";
                  }}
                />
              </label>
            </div>
            <div className="script-list">
              {scripts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`script-card ${script?.id === item.id ? "active" : ""}`}
                  onClick={() => void guard(() => openScript(item.id))}
                >
                  {item.coverImage ? <img src={item.coverImage} alt="" /> : <i style={{ background: item.coverColor }} />}
                  <span>
                    <b>{item.title}</b>
                    <small>
                      {item.characterCount ?? 0} 人 · {item.roomCount ?? 0} 剧组
                    </small>
                  </span>
                </button>
              ))}
            </div>
            {script ? (
              <div className="stack">
                <h2 className="section-title">剧组存档</h2>
                <div className="room-list">
                  {script.rooms.map((room) => (
                    <button
                      key={room.id}
                      type="button"
                      className={`room-item ${bundle?.room.id === room.id ? "active" : ""}`}
                      onClick={() => void guard(() => openRoom(room.id))}
                    >
                      {room.name}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn ghost block"
                  onClick={() =>
                    void guard(async () => {
                      const data = await api<{ id: string }>(`/api/scripts/${script.id}/rooms`, {
                        method: "POST",
                        body: JSON.stringify({ name: `剧组 ${script.rooms.length + 1}` }),
                      });
                      await openScript(script.id, data.id);
                      await refreshScripts();
                    })
                  }
                >
                  新建剧组
                </button>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {sheet === "cast" && bundle ? (
        <section className="page">
          <header className="topbar">
            <button type="button" className="icon-btn" onClick={goBack} aria-label="返回">
              ‹
            </button>
            <h1>出场调度</h1>
            <span />
          </header>
          <div className="page-body stack">
            <input className="input" placeholder="搜索角色" value={query} onChange={(e) => setQuery(e.target.value)} />
            <div className="chips">
              {["全部", ...new Set(bundle.characters.map((c) => c.faction))].map((item) => (
                <button key={item} type="button" className={`chip ${faction === item ? "on" : ""}`} onClick={() => setFaction(item)}>
                  {item}
                </button>
              ))}
            </div>
            {[...new Set(bundle.characters.map((c) => c.faction))].map((group) => {
              const members = bundle.characters.filter(
                (c) =>
                  c.faction === group &&
                  (faction === "全部" || faction === group) &&
                  (!query || c.name.includes(query) || c.title.includes(query)),
              );
              if (members.length === 0) return null;
              return (
                <section key={group} className="card">
                  <h2 className="section-title">{group}</h2>
                  {members.map((character) => {
                    const on = bundle.room.onStageIds.includes(character.id);
                    return (
                      <div key={character.id} className="cast-row">
                        <Portrait value={character.avatar} fallback={character.name} color={character.color} />
                        <div>
                          <b>{character.name}</b>
                          <small>{character.title}</small>
                        </div>
                        <Switch
                          on={on}
                          label={on ? `${character.name} 在场` : `${character.name} 退场`}
                          onToggle={() =>
                            void guard(() =>
                              saveRoom({
                                onStageIds: on
                                  ? bundle.room.onStageIds.filter((id) => id !== character.id)
                                  : [...bundle.room.onStageIds, character.id],
                              }),
                            )
                          }
                        />
                      </div>
                    );
                  })}
                </section>
              );
            })}
            <button type="button" className="btn block" onClick={() => setSheet("workshop")}>
              新增角色
            </button>
          </div>
        </section>
      ) : null}

      {sheet === "more" ? (
        <section className="page">
          <header className="topbar">
            <button type="button" className="icon-btn" onClick={goBack} aria-label="返回">
              ‹
            </button>
            <h1>更多</h1>
            <span />
          </header>
          <div className="page-body stack">
            {!settings?.hasKey ? <p className="muted">尚未保存 API Key，发送后会进入预演模式，可先试舞台与调度。</p> : null}
            <div className="list">
              <button type="button" className="list-row" onClick={() => setSheet("cast")} disabled={!bundle}>
                <span>出场调度</span>
                <span className="chev">›</span>
              </button>
              <button type="button" className="list-row" onClick={() => setSheet("graph")} disabled={!bundle}>
                <span>关系网</span>
                <span className="chev">›</span>
              </button>
              <button type="button" className="list-row" onClick={() => setSheet("memory")} disabled={!bundle}>
                <span>剧情记忆</span>
                <span className="chev">›</span>
              </button>
              <button type="button" className="list-row" onClick={() => setSheet("room")} disabled={!bundle}>
                <span>剧组设定</span>
                <span className="chev">›</span>
              </button>
              <button type="button" className="list-row" onClick={() => setSheet("workshop")} disabled={!script}>
                <span>剧本工坊</span>
                <span className="chev">›</span>
              </button>
              <button type="button" className="list-row" onClick={() => setSheet("settings")}>
                <span>API 设置</span>
                <span className="value">{settings?.hasKey ? "已保存" : "预演模式"}</span>
                <span className="chev">›</span>
              </button>
            </div>
            <button
              type="button"
              className="btn ghost block"
              disabled={busy || !bundle}
              onClick={() => {
                setSheet(null);
                void runChat("regenerate");
              }}
            >
              重写上一幕
            </button>
          </div>
        </section>
      ) : null}

      {sheet === "memory" && bundle ? (
        <section className="page">
          <header className="topbar">
            <button type="button" className="icon-btn" onClick={goBack} aria-label="返回">
              ‹
            </button>
            <h1>剧情记忆</h1>
            <span />
          </header>
          <div className="page-body stack">
            <label className="field-label">关键事件</label>
            <CountedArea
              value={bundle.room.memoryEvents}
              max={3000}
              onChange={(memoryEvents) => setBundle({ ...bundle, room: { ...bundle.room, memoryEvents } })}
            />
            <label className="field-label">人物关系与好感变化</label>
            <CountedArea
              value={bundle.room.memoryRelations}
              max={3000}
              onChange={(memoryRelations) => setBundle({ ...bundle, room: { ...bundle.room, memoryRelations } })}
            />
            <label className="field-label">伏笔</label>
            <CountedArea
              value={bundle.room.memoryForeshadow}
              max={3000}
              rows={4}
              onChange={(memoryForeshadow) => setBundle({ ...bundle, room: { ...bundle.room, memoryForeshadow } })}
            />
            <button
              type="button"
              className="btn block"
              onClick={() =>
                void guard(
                  () =>
                    saveRoom({
                      memoryEvents: bundle.room.memoryEvents,
                      memoryRelations: bundle.room.memoryRelations,
                      memoryForeshadow: bundle.room.memoryForeshadow,
                    }),
                  "记忆已保存",
                )
              }
            >
              保存记忆
            </button>
            <button
              type="button"
              className="btn ghost block"
              onClick={() =>
                void guard(async () => {
                  const data = await api<Bundle>(`/api/rooms/${bundle.room.id}/memory`, { method: "POST" });
                  setBundle(data);
                }, "剧情记忆与关系已更新")
              }
            >
              AI 更新剧情记忆与关系
            </button>
          </div>
        </section>
      ) : null}

      {sheet === "room" && bundle ? (
        <section className="page">
          <header className="topbar">
            <button type="button" className="icon-btn" onClick={goBack} aria-label="返回">
              ‹
            </button>
            <h1>剧组设定</h1>
            <span />
          </header>
          <div className="page-body stack">
            <h2 className="section-title">女主</h2>
            <div className="card stack">
              <ImageField
                label="女主头像"
                value={bundle.room.heroineAvatar}
                fallback={bundle.room.heroineName}
                onChange={(heroineAvatar) => void saveRoom({ heroineAvatar })}
              />
              <label className="field-label">
                女主姓名<span className="req">*</span>
              </label>
              <CountedInput
                value={bundle.room.heroineName}
                max={50}
                onChange={(heroineName) => setBundle({ ...bundle, room: { ...bundle.room, heroineName } })}
              />
              <label className="field-label">身份</label>
              <CountedArea
                value={bundle.room.heroineIdentity}
                max={3000}
                rows={3}
                onChange={(heroineIdentity) => setBundle({ ...bundle, room: { ...bundle.room, heroineIdentity } })}
              />
              <label className="field-label">性格</label>
              <CountedArea
                value={bundle.room.heroinePersonality}
                max={3000}
                rows={3}
                onChange={(heroinePersonality) => setBundle({ ...bundle, room: { ...bundle.room, heroinePersonality } })}
              />
              <label className="field-label">目标与底线</label>
              <CountedArea
                value={bundle.room.heroineGoals}
                max={3000}
                rows={3}
                onChange={(heroineGoals) => setBundle({ ...bundle, room: { ...bundle.room, heroineGoals } })}
              />
            </div>
            <h2 className="section-title">舞台</h2>
            <div className="card stack">
              <label className="field-label">当前场景</label>
              <CountedArea
                value={bundle.room.sceneNote}
                max={3000}
                rows={3}
                onChange={(sceneNote) => setBundle({ ...bundle, room: { ...bundle.room, sceneNote } })}
              />
              <label className="field-label">世界观</label>
              <CountedArea
                value={bundle.room.worldbuilding}
                max={3000}
                onChange={(worldbuilding) => setBundle({ ...bundle, room: { ...bundle.room, worldbuilding } })}
              />
              <label className="field-label">文风与导演提示词</label>
              <CountedArea
                value={bundle.room.writingStyle}
                max={3000}
                onChange={(writingStyle) => setBundle({ ...bundle, room: { ...bundle.room, writingStyle } })}
              />
              <ImageField
                label="本剧组舞台背景"
                shape="cover"
                value={bundle.room.backgroundImage}
                onChange={(backgroundImage) => void saveRoom({ backgroundImage })}
              />
              <label className="field-label">背景柔化 {bundle.room.bgDim}%</label>
              <input
                className="range"
                type="range"
                min={20}
                max={88}
                value={bundle.room.bgDim}
                onChange={(e) => void saveRoom({ bgDim: Number(e.target.value) })}
              />
              <label className="field-label">背景模糊 {bundle.room.bgBlur}px</label>
              <input
                className="range"
                type="range"
                min={0}
                max={18}
                value={bundle.room.bgBlur}
                onChange={(e) => void saveRoom({ bgBlur: Number(e.target.value) })}
              />
            </div>
            <button
              type="button"
              className="btn block"
                onClick={() =>
                  void guard(
                    () =>
                      saveRoom({
                        heroineName: bundle.room.heroineName,
                        heroineIdentity: bundle.room.heroineIdentity,
                        heroinePersonality: bundle.room.heroinePersonality,
                        heroineGoals: bundle.room.heroineGoals,
                        sceneNote: bundle.room.sceneNote,
                        worldbuilding: bundle.room.worldbuilding,
                        writingStyle: bundle.room.writingStyle,
                      }),
                    "设定已保存",
                  )
                }
            >
              保存设定
            </button>
          </div>
        </section>
      ) : null}

      {sheet === "workshop" && script ? (
        <section className="page">
          <header className="topbar">
            <button type="button" className="icon-btn" onClick={goBack} aria-label="返回">
              ‹
            </button>
            <h1>剧本工坊</h1>
            <span />
          </header>
          <div className="page-body stack">
            <h2 className="section-title">基本信息</h2>
            <div className="card stack">
              <ImageField label="剧本封面" shape="cover" value={script.coverImage} onChange={(coverImage) => setScript({ ...script, coverImage })} />
              <label className="field-label">
                剧本标题<span className="req">*</span>
              </label>
              <CountedInput value={script.title} max={50} placeholder="请输入 1-50 字剧本标题" onChange={(title) => setScript({ ...script, title })} />
              <label className="field-label">题材标签</label>
              <input className="input" value={script.tags} onChange={(e) => setScript({ ...script, tags: e.target.value })} placeholder="题材标签" />
              <ImageField
                label="女主头像"
                value={script.heroineAvatar}
                fallback={script.heroineName}
                onChange={(heroineAvatar) => setScript({ ...script, heroineAvatar })}
              />
              <label className="field-label">女主姓名</label>
              <CountedInput value={script.heroineName} max={50} onChange={(heroineName) => setScript({ ...script, heroineName })} />
            </div>
            <h2 className="section-title">剧情设定</h2>
            <div className="card stack">
              <label className="field-label">
                世界观<span className="req">*</span>
              </label>
              <CountedArea value={script.worldbuilding} max={3000} placeholder="请输入 20 字以上基本内容" onChange={(worldbuilding) => setScript({ ...script, worldbuilding })} />
              <label className="field-label">隐藏剧情</label>
              <CountedArea value={script.hiddenPlot} max={3000} onChange={(hiddenPlot) => setScript({ ...script, hiddenPlot })} />
              <label className="field-label">女主性格</label>
              <CountedArea value={script.heroinePersonality} max={3000} rows={3} onChange={(heroinePersonality) => setScript({ ...script, heroinePersonality })} />
              <label className="field-label">文风</label>
              <CountedArea value={script.writingStyle} max={3000} onChange={(writingStyle) => setScript({ ...script, writingStyle })} />
              <label className="field-label">开场</label>
              <CountedArea value={script.openingScene} max={3000} onChange={(openingScene) => setScript({ ...script, openingScene })} />
            </div>
            <button
              type="button"
              className="btn block"
              onClick={() =>
                void guard(async () => {
                  await api(`/api/scripts/${script.id}`, {
                    method: "PATCH",
                    body: JSON.stringify(script),
                  });
                  await openScript(script.id, bundle?.room.id);
                }, "剧本已保存")
              }
            >
              保存剧本
            </button>
            <div className="list">
              <a className="list-row" href={`/api/scripts/${script.id}/export`}>
                <span>导出 JSON</span>
                <span className="chev">›</span>
              </a>
              <button
                type="button"
                className="list-row"
                onClick={() =>
                  void guard(async () => {
                    const data = await api<{ id: string }>(`/api/scripts/${script.id}/duplicate`, { method: "POST" });
                    await refreshScripts();
                    await openScript(data.id);
                  }, "已复制剧本")
                }
              >
                <span>复制剧本</span>
                <span className="chev">›</span>
              </button>
              <button
                type="button"
                className="list-row"
                onClick={() =>
                  void guard(async () => {
                    await api(`/api/scripts/${script.id}`, { method: "DELETE" });
                    const list = await refreshScripts();
                    if (list[0]) await openScript(list[0].id);
                    else {
                      setScript(null);
                      setBundle(null);
                    }
                    setSheet("library");
                  })
                }
              >
                <span>删除剧本</span>
                <span className="chev">›</span>
              </button>
            </div>
            <h2 className="section-title">角色 {script.characters.length} 人，可继续添加</h2>
            <div className="card">
              {script.characters.map((character, index) => (
                <div key={character.id} className="cast-row">
                  <Portrait value={character.avatar} fallback={character.name} color={character.color} />
                  <div>
                    <b>{character.name}</b>
                    <small>
                      {character.faction} · {character.title}
                    </small>
                  </div>
                  <div className="row">
                    <button type="button" className="text-btn" onClick={() => setEditingCharacter(character)}>
                      编辑
                    </button>
                    <button
                      type="button"
                      className="text-btn"
                      disabled={index === 0}
                      onClick={() =>
                        void guard(async () => {
                          const previous = script.characters[index - 1];
                          const currentOrder = character.sortOrder === previous.sortOrder ? index : character.sortOrder;
                          const previousOrder = character.sortOrder === previous.sortOrder ? index - 1 : previous.sortOrder;
                          await api(`/api/characters/${character.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ sortOrder: previousOrder }),
                          });
                          await api(`/api/characters/${previous.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ sortOrder: currentOrder }),
                          });
                          await openScript(script.id, bundle?.room.id);
                        })
                      }
                    >
                      上移
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="card stack">
              <h2 className="section-title">{editingCharacter ? `编辑 ${editingCharacter.name}` : "新增角色"}</h2>
              <input
                className="input"
                placeholder="姓名"
                value={editingCharacter?.name ?? characterDraft.name}
                onChange={(e) =>
                  editingCharacter
                    ? setEditingCharacter({ ...editingCharacter, name: e.target.value })
                    : setCharacterDraft({ ...characterDraft, name: e.target.value })
                }
              />
              <input
                className="input"
                placeholder="称呼/身份"
                value={editingCharacter?.title ?? characterDraft.title}
                onChange={(e) =>
                  editingCharacter
                    ? setEditingCharacter({ ...editingCharacter, title: e.target.value })
                    : setCharacterDraft({ ...characterDraft, title: e.target.value })
                }
              />
              <select
                className="input"
                value={editingCharacter?.faction ?? characterDraft.faction}
                onChange={(e) =>
                  editingCharacter
                    ? setEditingCharacter({ ...editingCharacter, faction: e.target.value })
                    : setCharacterDraft({ ...characterDraft, faction: e.target.value })
                }
              >
                {FACTIONS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
              <ImageField
                label="角色头像"
                value={editingCharacter?.avatar ?? characterDraft.avatar}
                fallback={editingCharacter?.name ?? characterDraft.name}
                color={editingCharacter?.color ?? characterDraft.color}
                onChange={(avatar) =>
                  editingCharacter ? setEditingCharacter({ ...editingCharacter, avatar }) : setCharacterDraft({ ...characterDraft, avatar })
                }
              />
              <textarea
                className="area"
                rows={2}
                placeholder="外貌"
                value={editingCharacter?.appearance ?? characterDraft.appearance}
                onChange={(e) =>
                  editingCharacter
                    ? setEditingCharacter({ ...editingCharacter, appearance: e.target.value })
                    : setCharacterDraft({ ...characterDraft, appearance: e.target.value })
                }
              />
              <textarea
                className="area"
                rows={2}
                placeholder="性格"
                value={editingCharacter?.personality ?? characterDraft.personality}
                onChange={(e) =>
                  editingCharacter
                    ? setEditingCharacter({ ...editingCharacter, personality: e.target.value })
                    : setCharacterDraft({ ...characterDraft, personality: e.target.value })
                }
              />
              <textarea
                className="area"
                rows={2}
                placeholder="说话口吻"
                value={editingCharacter?.speech ?? characterDraft.speech}
                onChange={(e) =>
                  editingCharacter
                    ? setEditingCharacter({ ...editingCharacter, speech: e.target.value })
                    : setCharacterDraft({ ...characterDraft, speech: e.target.value })
                }
              />
              <textarea
                className="area"
                rows={2}
                placeholder="隐藏秘密"
                value={editingCharacter?.secrets ?? characterDraft.secrets}
                onChange={(e) =>
                  editingCharacter
                    ? setEditingCharacter({ ...editingCharacter, secrets: e.target.value })
                    : setCharacterDraft({ ...characterDraft, secrets: e.target.value })
                }
              />
              <textarea
                className="area"
                rows={2}
                placeholder="与女主及他人的关系"
                value={editingCharacter?.relationships ?? characterDraft.relationships}
                onChange={(e) =>
                  editingCharacter
                    ? setEditingCharacter({ ...editingCharacter, relationships: e.target.value })
                    : setCharacterDraft({ ...characterDraft, relationships: e.target.value })
                }
              />
              <div className="list-row">
                <span>默认初始在场</span>
                <Switch
                  on={editingCharacter?.defaultOnStage ?? characterDraft.defaultOnStage}
                  label="默认初始在场"
                  onToggle={() =>
                    editingCharacter
                      ? setEditingCharacter({ ...editingCharacter, defaultOnStage: !editingCharacter.defaultOnStage })
                      : setCharacterDraft({ ...characterDraft, defaultOnStage: !characterDraft.defaultOnStage })
                  }
                />
              </div>
              <button
                type="button"
                className="btn block"
                onClick={() => {
                  if (editingCharacter) {
                    void guard(async () => {
                      await api(`/api/characters/${editingCharacter.id}`, { method: "PATCH", body: JSON.stringify(editingCharacter) });
                      setEditingCharacter(null);
                      await openScript(script.id, bundle?.room.id);
                    }, "角色已保存");
                  } else {
                    void guard(async () => {
                      if (!characterDraft.name.trim()) throw new Error("请填写角色姓名");
                      await api(`/api/scripts/${script.id}/characters`, { method: "POST", body: JSON.stringify(characterDraft) });
                      setCharacterDraft(emptyCharacter);
                      await openScript(script.id, bundle?.room.id);
                    }, "角色已添加");
                  }
                }}
              >
                {editingCharacter ? "保存角色" : "添加角色"}
              </button>
              {editingCharacter ? (
                <>
                  <button type="button" className="btn ghost block" onClick={() => setEditingCharacter(null)}>
                    取消编辑
                  </button>
                  <button
                    type="button"
                    className="btn danger block"
                    onClick={() =>
                      void guard(async () => {
                        await api(`/api/characters/${editingCharacter.id}`, { method: "DELETE" });
                        setEditingCharacter(null);
                        await openScript(script.id, bundle?.room.id);
                      }, "角色已删除")
                    }
                  >
                    删除角色
                  </button>
                </>
              ) : null}
              <textarea className="area" rows={3} placeholder="批量添加：每行一个姓名" value={batchNames} onChange={(e) => setBatchNames(e.target.value)} />
              <button
                type="button"
                className="btn ghost block"
                onClick={() =>
                  void guard(async () => {
                    const names = batchNames.split("\n").map((name) => name.trim()).filter(Boolean);
                    if (names.length === 0) throw new Error("请填写角色姓名");
                    await api(`/api/scripts/${script.id}/characters`, {
                      method: "POST",
                      body: JSON.stringify({ names }),
                    });
                    setBatchNames("");
                    await openScript(script.id, bundle?.room.id);
                  }, "角色已添加")
                }
              >
                批量添加
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {sheet === "settings" && settings ? (
        <section className="page">
          <header className="topbar">
            <button type="button" className="icon-btn" onClick={goBack} aria-label="返回">
              ‹
            </button>
            <h1>API 设置</h1>
            <span />
          </header>
          <div className="page-body stack">
            <div className="chips">
              {PROVIDERS.map((provider) => (
                <button
                  key={provider.id}
                  type="button"
                  className={`chip ${settings.provider === provider.id ? "on" : ""}`}
                  onClick={() =>
                    setSettings({
                      ...settings,
                      provider: provider.id,
                      baseUrl: provider.baseUrl || settings.baseUrl,
                      model: provider.model || settings.model,
                    })
                  }
                >
                  {provider.label}
                </button>
              ))}
            </div>
            <label className="field-label">Base URL</label>
            <input className="input" value={settings.baseUrl} onChange={(e) => setSettings({ ...settings, baseUrl: e.target.value })} />
            <label className="field-label">API Key {settings.hasKey ? `已保存 ${settings.keyHint}` : "尚未保存"}</label>
            <input
              className="input"
              type="password"
              placeholder="输入新 Key 后保存，留空则保持原值"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
            />
            <label className="field-label">模型</label>
            <input className="input" value={settings.model} onChange={(e) => setSettings({ ...settings, model: e.target.value })} />
            <label className="field-label">Temperature {settings.temperature}</label>
            <input
              className="range"
              type="range"
              min={0}
              max={1.5}
              step={0.05}
              value={settings.temperature}
              onChange={(e) => setSettings({ ...settings, temperature: Number(e.target.value) })}
            />
            <label className="field-label">Max Tokens {settings.maxTokens}</label>
            <input
              className="range"
              type="range"
              min={256}
              max={8192}
              step={64}
              value={settings.maxTokens}
              onChange={(e) => setSettings({ ...settings, maxTokens: Number(e.target.value) })}
            />
            <button
              type="button"
              className="btn block"
                onClick={() =>
                  void guard(async () => {
                    const data = await api<SettingsPublic>("/api/settings", {
                      method: "PUT",
                      body: JSON.stringify({ ...settings, apiKey: apiKeyInput }),
                    });
                    setSettings(data);
                    setApiKeyInput("");
                  }, "API 设置已保存")
                }
            >
              保存
            </button>
            <button
              type="button"
              className="btn ghost block"
              onClick={() =>
                void api<{ reply: string }>("/api/settings/test", { method: "POST" })
                  .then((data) => setTestResult(data.reply))
                  .catch((err: unknown) => setTestResult(err instanceof Error ? err.message : "测试失败"))
              }
            >
              测试连接
            </button>
            {testResult ? <p className="muted">{testResult}</p> : null}
          </div>
        </section>
      ) : null}

      {sheet === "graph" && bundle ? (
        <section className="page">
          <header className="topbar">
            <button type="button" className="icon-btn" onClick={goBack} aria-label="返回">
              ‹
            </button>
            <h1>关系网 · {bundle.room.name}</h1>
            <span />
          </header>
          <div className="page-body">
            <RelationshipGraph
              heroineName={bundle.room.heroineName || bundle.script.heroineName}
              heroineAvatar={bundle.room.heroineAvatar || bundle.script.heroineAvatar}
              characters={bundle.characters}
              relationships={bundle.relationships}
              onSave={async (rel) => {
                await api(`/api/rooms/${bundle.room.id}/relationships`, { method: "POST", body: JSON.stringify(rel) });
                await openRoom(bundle.room.id);
              }}
              onDelete={async (id) => {
                await api(`/api/rooms/${bundle.room.id}/relationships?relId=${id}`, { method: "DELETE" });
                await openRoom(bundle.room.id);
              }}
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}
