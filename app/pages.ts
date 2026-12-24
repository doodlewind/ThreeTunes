// The pages and slips around the players, as HTML. What they show comes in; what a button does is in main.ts (`acts`).
import { backdrop } from "../stage/tint.ts";
import type { Loaded } from "../stage/load.ts";
import type { Box, Skin } from "./boxes.ts";
import type { Making } from "./making.ts";
import type { Progress } from "../make/maker.ts";
import type { Item } from "./queue.ts";
import type { Agent, Limits, MacFile } from "./services.ts";
import { FLOOR, MIDDLE } from "./room.ts";
import { NAME, T } from "./words.ts";
import { SIZES, type Rect } from "./widget.ts";

export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const clock = (s: number) => (s ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "");
const px = (n: number) => n.toFixed(1) + "px";
const bar = (back: string, closes: boolean) => `<div class="logo">${NAME}</div><div class="edge">${back ? `<button data-act="back">${back}</button>` : ""}${closes ? `<button class="shut" data-act="close" title="${T.close}">×</button>` : ""}</div>`;

/** Something in the room: a player, or a song's theme. */
export type Piece = { skin: Skin; box?: undefined } | { box: Box; skin?: undefined };
export const thing = (p: Piece): { theme: Loaded; name: string; note: string; poster: string; box: Box["box"]; best: number } => p.skin ?? p.box!;
/** Where it stands in the room: its solid part is x0, y0, x1, y1 of its stage. */
export function inRoom([x0, y0, x1, y1]: Box["box"]): Rect {
  const k = Math.min(560 / (x1 - x0), 346 / (y1 - y0), 0.86);
  return { x: MIDDLE - (k * (x0 + x1)) / 2, y: FLOOR + 1 - k * y1, w: 960 * k, h: 540 * k };
}

// ---- The room

const STEP = 92, GAP = 24, ROW = 872;
export const railEnd = (l: Piece[]) => Math.max(0, (l.length + 1) * STEP + GAP - ROW);
export const railTo = (l: Piece[], i: number) => Math.max(0, Math.min(railEnd(l), i * STEP + (l[i]?.box ? GAP : 0) - 300));
/** Moves the row no further than it takes to see this one and a neighbour on either side. */
export const railShow = (l: Piece[], i: number, rail: number) => { const x = i * STEP + (l[i]?.box ? GAP : 0); return Math.max(0, Math.min(railEnd(l), Math.max(x + 2 * STEP - ROW, Math.min(x - STEP, rail)))); };
/** The row fades out on a side where it goes on. */
export const railFade = (l: Piece[], rail: number) => `--l:${rail > 1 ? 56 : 0}px;--r:${rail < railEnd(l) - 1 ? 56 : 0}px`;
export function roomPage(o: { list: Piece[]; chosen: number; rail: number; up: boolean; using: string; mac: boolean; agents: boolean; removing: boolean; can: "play" | "try" | "none"; closes: boolean }): string {
  const p = o.list[o.chosen];
  if (!p) return `<section>${bar(T.back, o.closes)}</section>`;
  const t = thing(p), h = inRoom(t.box), b = p.box;
  return `<section>${bar(T.back, o.closes)}
    <div class="about"><div class="kick">${b ? (b.made ? T.mine : T.example) : T.player}</div><h1>${esc(t.name)}</h1>${b ? `<h2>${esc(b.song.title)}<span>${esc(b.song.artist)}</span></h2>` : `<h2></h2>`}<p>${esc(t.note)}</p><p class="dim after">${b ? T.itsSong : T.playerNote}</p>
      <div class="acts">${b ? (o.can === "none" ? `<span class="dim small">${T.notInList}</span>` : `<button class="go" data-act="wear">${o.can === "play" ? T.play : T.tryIt}</button>`) : o.using === p.skin!.id ? `<button class="soft" data-act="use">${T.inUse}</button>` : `<button class="go" data-act="use">${T.useThis}</button>`}${b?.made && o.agents && o.can === "play" ? `<button class="soft" data-act="change-this">${T.change}</button>` : ""}</div>
      ${b?.made ? `<div class="acts more"><button data-act="reveal">${T.reveal}</button><button data-act="remove">${o.removing ? T.removeSure : T.remove}</button></div>` : ""}</div>
    <img class="veil${o.up ? " up" : ""}" src="${t.poster}" style="left:${px(h.x + (h.w * t.box[0]) / 960)};top:${px(h.y + (h.h * t.box[1]) / 540)};width:${px((h.w * (t.box[2] - t.box[0])) / 960)};height:${px((h.h * (t.box[3] - t.box[1])) / 540)}">
    <div class="rail" style="${railFade(o.list, o.rail)}"><div class="track" style="transform:translateX(${-o.rail}px)">
      ${o.list.map((x, i) => { const y = thing(x); return `<button class="tile${i === o.chosen ? " on" : ""}${x.box && !o.list[i - 1]?.box ? " first" : ""}" data-act="choose" data-i="${i}"><i style="background:${backdrop(y.theme.about.palette)}"><img src="${y.poster}"></i><b>${esc(x.box ? x.box.song.title : y.name)}</b></button>`; }).join("")}
      ${o.mac ? `<button class="tile new" data-act="songs"><i>＋</i><b>${T.addSongs}</b></button>` : ""}
    </div></div></section>`;
}

// ---- Songs

export const MINE = { row: 36, h: 368 }, THEIRS = { row: 36, h: 216 };
/** The rows of a long list that can be seen. */
export function rows(list: { id: string; title: string; under: string; time: number; off?: boolean }[], at: number, size: { row: number; h: number }, act: string, o: { on?: number; cut?: boolean } = {}): string {
  const from = Math.max(0, Math.floor(at / size.row)), to = Math.min(list.length, from + Math.ceil(size.h / size.row) + 1);
  return `<div class="in" style="transform:translateY(${px(from * size.row - at)})">${list.slice(from, to).map((s, k) => `<div class="row${o.on === from + k ? " on" : ""}${s.off ? " off" : ""}" style="height:${size.row}px"><button class="song" data-act="${act}" data-i="${from + k}"><b>${esc(s.title)}</b><span>${esc(s.under)}</span></button><i>${clock(s.time)}</i>${o.cut ? `<button class="cut" data-act="cut" data-i="${from + k}" title="Remove">×</button>` : ""}</div>`).join("")}</div>`;
}
export const mineRows = (l: Item[]) => l.map((x) => ({ id: x.id, title: x.title, under: x.artist, time: x.duration }));
export const theirRows = (l: MacFile[]) => l.map((x) => ({ id: x.id, title: x.title ?? x.name, under: x.protected ? T.locked : [x.artist, x.album].filter(Boolean).join(" · "), time: x.duration ?? 0, off: x.protected }));
export function songsPage(o: { mine: Item[]; at: number; scroll: number; theirs: MacFile[] | null; found: MacFile[]; scroll2: number; query: string; scanning: boolean; live: string; closes: boolean; now: boolean; notice: string }): string {
  return `<section class="songs">${bar(T.back, o.closes)}
    <div class="mine"><h2>${T.yours(o.mine.length)}${o.mine.length ? `<button data-act="clear">${T.clear}</button>` : ""}</h2>
      ${o.live ? `<div class="live"><span>${esc(T.following(o.live))}</span><button class="soft" data-act="mine-again">${T.mineAgain}</button></div>` : ""}
      <div class="list" data-list="mine" style="height:${MINE.h - (o.live ? 44 : 0)}px">${o.mine.length ? rows(mineRows(o.mine), o.scroll, MINE, "take", { on: o.live ? -1 : o.at, cut: true }) : `<p class="dim">${T.empty}</p>`}</div></div>
    <div class="more"><div class="way"><button class="go" data-act="file">${T.files}</button><p>${T.filesNote}</p></div>
      ${o.now ? `<div class="way"><button class="soft" data-act="follow">${T.follow}</button><p>${T.followNote}</p></div>` : ""}
      <h2>${T.library}${o.theirs?.some((x) => !x.protected) ? `<button data-act="all">${T.all}</button>` : ""}</h2>
      ${o.theirs === null ? `<p class="dim">${o.scanning ? T.looking2 : ""}</p>` : o.theirs.length ? `<input data-in="query" placeholder="${T.search}" value="${esc(o.query)}"><div class="list" data-list="theirs" style="height:${THEIRS.h}px">${rows(theirRows(o.found), o.scroll2, THEIRS, "add")}</div>` : `<p class="dim">${T.libraryEmpty}</p><button class="soft" data-act="library">${o.scanning ? T.looking2 : T.lookAgain}</button>`}</div>
    ${o.notice ? `<div class="note pane">${esc(o.notice)}</div>` : ""}</section>`;
}

// ---- Under a theme

export function themeTags(o: { change: boolean; volume: number | null; size: number | null; pinned: boolean; asleep: boolean; offer: { text: string; action: string | null } | null }): string {
  return `<section class="player${o.asleep ? " off" : ""}"><div class="tags">
      <button class="tag" data-act="prev">${T.prev}</button><button class="tag" data-act="next">${T.next}</button><button class="tag" data-act="list">${T.list}</button><button class="tag" data-act="themes">${T.themes}</button>
      ${o.change ? `<button class="tag" data-act="change">${T.change}</button>` : ""}<button class="tag" data-act="classic">${T.classic}</button>
      ${o.volume !== null ? `<div class="tag vol" data-vol>${T.volume}<span><i></i><u style="width:${o.volume * 70}px"></u><s style="left:${o.volume * 70}px"></s></span></div>` : ""}
      ${o.size !== null ? `<div class="tag sizes">${SIZES.map((k, i) => `<button data-act="scale" data-k="${k}" class="${k === o.size ? "on" : ""}" style="font-size:${9 + i * 2}px">A</button>`).join("")}</div><button class="tag${o.pinned ? " on" : ""}" data-act="pin">${o.pinned ? T.pinned : T.pin}</button><button class="tag" data-act="close">${T.close}</button>` : ""}</div>
    ${o.offer ? `<div class="note pane"><span data-offer>${esc(o.offer.text)}</span>${o.offer.action ? `<button class="soft" data-act="offer">${esc(o.offer.action)}</button>` : ""}</div>` : ""}</section>`;
}
const cross = `<button class="x" data-act="shut-pane" title="${T.close}">×</button>`;
export const listPane = (l: Item[], at: number, scroll: number) => `<div class="pane slip">${cross}<h2>${T.yours(l.length)}</h2><div class="list" data-list="slip" style="height:288px">${l.length ? rows(mineRows(l), scroll, { row: 36, h: 288 }, "take", { on: at }) : `<p class="dim">${T.empty}</p>`}</div><button class="soft" data-act="songs">${T.addSongs}</button></div>`;
export const changePane = (undo: boolean) => `<div class="pane ask">${cross}<label>${T.changeWhat}</label><textarea data-in="ask" maxlength="600" placeholder="${T.changeHint}"></textarea><div class="acts"><button class="go" data-act="do-change">${T.changeGo}</button>${undo ? `<button class="soft" data-act="undo">${T.undo}</button>` : ""}</div></div>`;

// ---- Making one

const percent = (x: number) => Math.round(x <= 1 ? x * 100 : x);
const when = (t?: number | null) => (t ? new Date(t * (t < 1e12 ? 1000 : 1)).toLocaleDateString("en", { month: "short", day: "numeric", hour: "numeric" }) : "");
export const ready = (a: Agent) => a.installed && a.signedIn;
export function makePane(o: { title: string; artist: string; art: string; words: string; wish: string; fine: boolean; agents: Agent[]; agent: Agent; limits: Limits | null }): string {
  const used = o.limits?.seven_day ?? o.limits?.weekly;
  return `<div class="pane make">${cross}<h1>${esc(T.makeFor(o.title || "—"))}</h1>
    <div class="art"${o.art ? ` style="background-image:url(${o.art})"` : ""}>${o.art ? "" : "<b>♪</b>"}</div>
    <div class="names"><label>${T.titleLabel}</label><input data-in="title" value="${esc(o.title)}"><label>${T.artistLabel}</label><input data-in="artist" value="${esc(o.artist)}"></div><div class="small dim words" data-words>${esc(o.words)}</div>
    <div class="want"><label>${T.wish}</label><textarea data-in="wish" maxlength="600" placeholder="${T.wishHint}">${esc(o.wish)}</textarea>
      <label>${T.madeBy}</label><div class="choice three">${o.agents.map((a) => `<button data-act="agent" data-id="${a.id}" class="${a.id === o.agent.id ? "on" : ""}${ready(a) ? "" : " off"}"><b>${esc(a.name)}</b><span class="small">${ready(a) ? T.ready : a.installed ? T.notSigned : T.notHere}</span></button>`).join("")}</div>
      <div class="choice"><button data-act="quick" class="${o.fine ? "" : "on"}"><b>${T.quick}</b><span class="small">${T.quickNote}</span></button><button data-act="fine" class="${o.fine ? "on" : ""}"><b>${T.fine}</b><span class="small">${T.fineNote}</span></button></div>
      <div class="acts"><button class="go" data-act="start">${T.start}</button><div class="small dim">${esc(T.quota(o.agent.name))}${used ? " " + T.quotaUsed(percent(used.used), when(used.resetsAt)) : ""}</div></div></div></div>`;
}
/** No agent can work: which there are, and what is missing. */
export function needPane(agents: Agent[] | null, asking: boolean): string {
  return `<div class="pane need">${cross}<h1>${T.needAgent}</h1><p>${T.needNote}</p>
    ${(agents ?? []).map((a) => `<div class="who"><b>${esc(a.name)}</b><span>${ready(a) ? T.ready : a.installed ? `${esc(T.signInWith(a.signIn))}${a.problem ? `<br><em>${esc(a.problem.slice(0, 120))}</em>` : ""}` : esc(a.get)}</span></div>`).join("")}
    <div class="acts"><button class="go" data-act="look-again">${asking ? T.looking2 : T.lookAgain}</button></div></div>`;
}
const chips = (l?: string[]) => (l ?? []).map((x) => `<i style="background:${esc(x)}"></i>`).join("");
export const stepOf = (m: Making): string => {
  const p = m.progress, who = m.order.agent.name;
  return m.error ? T.failed : !p || p.step === "researching" ? T.reading(who) : p.step === "thinking" ? T.imagining(who) : p.step === "writing" ? T.writing(who, m.lines) : p.step === "fixing" ? T.fixing(who) : p.step === "looking" ? T.looking(who, Math.max(1, p.round), Math.max(1, p.rounds)) : T.trying;
};
const site = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
/** Where it read about the song. */
const reads = (p: Progress | null): string => {
  if (!p || p.concept || p.code) return "";
  if (p.step === "researching") return "";
  const from = [...new Set((p.findings?.sources ?? []).map((s) => { const a = site(s.url); return /^vertexaisearch\./.test(a) ? short(s.title, 40) : a; }).filter(Boolean))]; // Antigravity gives its search's own links
  return from.length ? T.readAt(from.slice(0, 5).join(", ")) : p.findings ? T.foundNothing : "";
};
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s);
/** What changes while it is being made: selector → HTML. */
export function making(m: Making): Record<string, string> {
  const p = m.progress, c = p?.concept, code = p?.code ? p.code.split("\n").slice(-6).map((r) => esc(r.slice(0, 150))).join("\n") : p?.step === "researching" ? p.looked.slice(-6).map((l) => esc(l.kind === "search" ? T.searching(l.what) : T.opening(site(l.what) || l.what)).slice(0, 150)).join("\n") : "";
  return {
    "[data-step]": `${esc(stepOf(m))}<span>${T.minutes(m.seconds)}</span>`,
    "[data-name]": esc(c?.name ?? m.order.changing?.name ?? m.order.song.title), "[data-idea]": esc(short(m.error || (c?.idea ?? (p?.findings?.background || p?.findings?.song || m.order.wish)), 420)), "[data-chips]": chips(c?.palette ?? m.order.changing?.theme.about.palette),
    "[data-says]": esc(short(m.error ? "" : reads(p) || (p?.says ?? ""), 300)), ...(code ? { "[data-tape]": code } : {}),
    "[data-bar]": `<u style="width:${(m.share * 100).toFixed(1)}%"></u>`,
  };
}
export function watchPane(m: Making): string {
  const x = making(m), at = (k: string) => x[`[data-${k}]`] ?? "";
  return `<div class="pane make watch">${cross}<h1 data-name>${at("name")}</h1><div class="chips" data-chips>${at("chips")}</div>
    <div class="shot" data-shot${m.shot ? ` style="background-image:url(data:image/jpeg;base64,${m.shot})"` : ""}></div>
    <div class="tells"><div class="step" data-step>${at("step")}</div><div class="bar" data-bar>${at("bar")}</div><p data-idea>${at("idea")}</p><p class="says" data-says>${at("says")}</p></div>
    <div class="tape" data-tape>${at("tape")}</div>
    <div class="acts">${m.error ? `<button class="go" data-act="again">${T.again}</button><button class="soft" data-act="forget">${T.close}</button>` : `<button class="go" data-act="shut-pane">${T.hide}</button><button class="soft" data-act="stop-making">${T.stop}</button>`}</div></div>`;
}
