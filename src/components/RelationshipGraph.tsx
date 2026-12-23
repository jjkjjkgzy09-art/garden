"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Portrait } from "./ImageField";
import { REL_TYPES, type Character, type Relationship, type RelType } from "@/lib/types";

type Node = {
  id: string;
  name: string;
  avatar: string;
  color: string;
  faction: string;
  x: number;
  y: number;
};

type Props = {
  heroineName: string;
  heroineAvatar: string;
  characters: Character[];
  relationships: Relationship[];
  onSave: (rel: Partial<Relationship> & { fromId: string; toId: string }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

function layout(heroineName: string, heroineAvatar: string, characters: Character[]): Node[] {
  const cx = 450;
  const cy = 450;
  const nodes: Node[] = [
    { id: "heroine", name: heroineName || "女主", avatar: heroineAvatar, color: "#d8d8de", faction: "女主", x: cx, y: cy },
  ];
  const groups = new Map<string, Character[]>();
  for (const character of characters) {
    const key = character.faction || "配角";
    groups.set(key, [...(groups.get(key) ?? []), character]);
  }
  const ordered = [...groups.entries()].flatMap(([, members]) => members);
  const innerCount = Math.min(ordered.length, Math.max(6, Math.ceil(ordered.length * 0.4)));
  const rings = [
    { members: ordered.slice(0, innerCount), radius: 230 },
    { members: ordered.slice(innerCount), radius: 360 },
  ];
  rings.forEach((ring, ringIndex) => {
    ring.members.forEach((character, index) => {
      const angle = -Math.PI / 2 + (index / Math.max(ring.members.length, 1)) * Math.PI * 2 + ringIndex * 0.18;
      nodes.push({
        id: character.id,
        name: character.name,
        avatar: character.avatar,
        color: character.color,
        faction: character.faction,
        x: cx + Math.cos(angle) * ring.radius,
        y: cy + Math.sin(angle) * ring.radius,
      });
    });
  });
  return nodes;
}

export function RelationshipGraph({ heroineName, heroineAvatar, characters, relationships, onSave, onDelete }: Props) {
  const nodes = useMemo(() => layout(heroineName, heroineAvatar, characters), [heroineName, heroineAvatar, characters]);
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [selectedRel, setSelectedRel] = useState<Relationship | null>(null);
  const activeId = pinnedId ?? hoverId;
  const stageRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  const pinch = useRef<{ dist: number; scale: number } | null>(null);
  const moved = useRef(false);
  const [cam, setCam] = useState({ x: 0, y: 0, scale: 1 });
  const [graphError, setGraphError] = useState("");
  const [draft, setDraft] = useState({
    fromId: "heroine",
    toId: characters[0]?.id ?? "",
    relType: "trust" as RelType,
    label: "",
    attitude: "",
    isKey: true,
  });

  const visible = relationships.filter((rel) => {
    if (activeId) return rel.fromId === activeId || rel.toId === activeId;
    return rel.isKey;
  });

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const next = Math.min(2.4, Math.max(0.7, cam.scale * (event.deltaY > 0 ? 0.92 : 1.08)));
      setCam((current) => ({ ...current, scale: next }));
    };
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [cam.scale]);

  function pointerList() {
    return [...pointers.current.values()];
  }

  return (
    <div className="graph-shell">
      <div
        className="graph-stage"
        ref={stageRef}
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest(".graph-node, .graph-edge")) return;
          stageRef.current?.setPointerCapture(event.pointerId);
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          moved.current = false;
          const list = pointerList();
          if (list.length === 1) drag.current = { x: event.clientX, y: event.clientY, cx: cam.x, cy: cam.y };
          if (list.length === 2) {
            const dist = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
            pinch.current = { dist, scale: cam.scale };
            drag.current = null;
          }
        }}
        onPointerMove={(event) => {
          if (!pointers.current.has(event.pointerId)) return;
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          const list = pointerList();
          if (list.length === 2 && pinch.current) {
            const dist = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
            const scale = Math.min(2.4, Math.max(0.7, pinch.current.scale * (dist / Math.max(pinch.current.dist, 1))));
            setCam((current) => ({ ...current, scale }));
            moved.current = true;
            return;
          }
          if (drag.current) {
            const dx = event.clientX - drag.current.x;
            const dy = event.clientY - drag.current.y;
            if (Math.hypot(dx, dy) > 4) moved.current = true;
            setCam((current) => ({ ...current, x: drag.current!.cx + dx, y: drag.current!.cy + dy }));
          }
        }}
        onPointerUp={(event) => {
          pointers.current.delete(event.pointerId);
          if (pointers.current.size < 2) pinch.current = null;
          if (pointers.current.size === 0) drag.current = null;
        }}
        onPointerCancel={(event) => {
          pointers.current.delete(event.pointerId);
          drag.current = null;
          pinch.current = null;
        }}
      >
        <div className="graph-tools">
          <button type="button" className="icon-btn" onClick={() => setCam((c) => ({ ...c, scale: Math.min(2.4, c.scale + 0.15) }))} aria-label="放大">＋</button>
          <button type="button" className="icon-btn" onClick={() => setCam((c) => ({ ...c, scale: Math.max(0.7, c.scale - 0.15) }))} aria-label="缩小">－</button>
          <button type="button" className="icon-btn" onClick={() => setCam({ x: 0, y: 0, scale: 1 })} aria-label="复位">◎</button>
        </div>
        <div className="graph-canvas" style={{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.scale})` }}>
        <svg viewBox="0 0 900 900" className="graph-svg" role="img" aria-label="关系网">
          {relationships.map((rel) => {
            const from = nodeMap.get(rel.fromId);
            const to = nodeMap.get(rel.toId);
            if (!from || !to) return null;
            const highlighted = activeId ? rel.fromId === activeId || rel.toId === activeId : rel.isKey;
            const color = REL_TYPES.find((item) => item.id === rel.relType)?.color ?? "#d4a574";
            const mx = (from.x + to.x) / 2;
            const my = (from.y + to.y) / 2;
            return (
              <g
                key={rel.id}
                className="graph-edge"
                opacity={highlighted ? (activeId ? 0.95 : 0.38) : 0.06}
                onClick={() => setSelectedRel(rel)}
              >
                <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={color} strokeWidth={highlighted && activeId ? 2.4 : 1.4} />
                {highlighted && activeId ? (
                  <text x={mx} y={my - 6} textAnchor="middle" className="graph-edge-label">
                    {rel.label || REL_TYPES.find((item) => item.id === rel.relType)?.label}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
        {nodes.map((node) => (
          <button
            key={node.id}
            type="button"
            className={`graph-node ${activeId === node.id ? "active" : ""} ${activeId && activeId !== node.id ? "dim" : ""}`}
            style={{ left: `${(node.x / 900) * 100}%`, top: `${(node.y / 900) * 100}%` }}
            onMouseEnter={() => setHoverId(node.id)}
            onMouseLeave={() => setHoverId(null)}
            onClick={() => {
              if (moved.current) return;
              setPinnedId((current) => (current === node.id ? null : node.id));
            }}
          >
            <Portrait value={node.avatar} fallback={node.name} color={node.color} size={node.id === "heroine" ? 62 : 46} />
            <span>{node.name}</span>
          </button>
        ))}
        </div>
      </div>
      <aside className="graph-side">
        {graphError ? <p className="error-text">{graphError}</p> : null}
        <div className="legend">
          {REL_TYPES.map((item) => (
            <span key={item.id}>
              <i style={{ background: item.color }} />
              {item.label}
            </span>
          ))}
        </div>
        <p className="muted">点选角色只看此人的关系。空白处可拖动，双指或按钮可缩放。</p>
        {selectedRel ? (
          <div className="stack">
            <h3>编辑关系</h3>
            <p>
              {nodeMap.get(selectedRel.fromId)?.name} → {nodeMap.get(selectedRel.toId)?.name}
            </p>
            <select
              className="input"
              value={selectedRel.relType}
              onChange={(e) => setSelectedRel({ ...selectedRel, relType: e.target.value as RelType })}
            >
              {REL_TYPES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <input className="input" value={selectedRel.label} onChange={(e) => setSelectedRel({ ...selectedRel, label: e.target.value })} />
            <textarea
              className="input"
              rows={3}
              value={selectedRel.attitude}
              onChange={(e) => setSelectedRel({ ...selectedRel, attitude: e.target.value })}
            />
            <label className="check">
              <input
                type="checkbox"
                checked={selectedRel.isKey}
                onChange={(e) => setSelectedRel({ ...selectedRel, isKey: e.target.checked })}
              />
              作为默认关键关系显示
            </label>
            <div className="row">
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void onSave(selectedRel)
                    .then(() => {
                      setGraphError("");
                      setSelectedRel(null);
                    })
                    .catch((err: unknown) => setGraphError(err instanceof Error ? err.message : "保存失败"))
                }
              >
                保存
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={() =>
                  void onDelete(selectedRel.id)
                    .then(() => {
                      setGraphError("");
                      setSelectedRel(null);
                    })
                    .catch((err: unknown) => setGraphError(err instanceof Error ? err.message : "删除失败"))
                }
              >
                删除
              </button>
            </div>
          </div>
        ) : (
          <div className="stack">
            <h3>新增关系</h3>
            <select className="input" value={draft.fromId} onChange={(e) => setDraft({ ...draft, fromId: e.target.value })}>
              {nodes.map((node) => (
                <option key={node.id} value={node.id}>
                  {node.name}
                </option>
              ))}
            </select>
            <select className="input" value={draft.toId} onChange={(e) => setDraft({ ...draft, toId: e.target.value })}>
              {nodes.map((node) => (
                <option key={node.id} value={node.id}>
                  {node.name}
                </option>
              ))}
            </select>
            <select
              className="input"
              value={draft.relType}
              onChange={(e) => setDraft({ ...draft, relType: e.target.value as RelType })}
            >
              {REL_TYPES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <input className="input" placeholder="短标签，如 未说破" value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
            <textarea
              className="input"
              rows={3}
              placeholder="当前态度 / 好感说明"
              value={draft.attitude}
              onChange={(e) => setDraft({ ...draft, attitude: e.target.value })}
            />
            <button
              type="button"
              className="btn"
              onClick={() =>
                void onSave(draft)
                  .then(() => {
                    setGraphError("");
                    setDraft({ ...draft, label: "", attitude: "" });
                  })
                  .catch((err: unknown) => setGraphError(err instanceof Error ? err.message : "添加失败"))
              }
            >
              添加关系
            </button>
          </div>
        )}
        {activeId ? (
          <div className="stack">
            <h3>{nodeMap.get(activeId)?.name} 的关系</h3>
            {relationships
              .filter((rel) => rel.fromId === activeId || rel.toId === activeId)
              .map((rel) => (
                <button key={rel.id} type="button" className="rel-chip" onClick={() => setSelectedRel(rel)}>
                  <i style={{ background: REL_TYPES.find((item) => item.id === rel.relType)?.color }} />
                  {nodeMap.get(rel.fromId)?.name} · {rel.label || rel.relType} · {nodeMap.get(rel.toId)?.name}
                  <small>{rel.attitude}</small>
                </button>
              ))}
          </div>
        ) : null}
        <p className="muted">当前共 {visible.length} 条可见关系，全部 {relationships.length} 条。</p>
      </aside>
    </div>
  );
}
