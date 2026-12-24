// The themes that are here, in collections (docs/SONGS.md): the ones made on this computer, repositories of other people, folders
// the listener works in, and the examples. A repository is read once, at one commit, file by file as its threert.json files name
// them; it changes only when the listener asks for the new version.
import { authorOf, filesOf, isCollection, isSong, readCollection, readProject, readTimes, WHOLE, type Box, type Playlist, type PlayerManifest, type SongFacts, type SongManifest, type Times, type Track } from "../songs/format.ts";
import { parseRef, placeOf, readRef, within, writeRef, type Ref } from "../engine/contracts/ref.ts";
import { lint } from "../stage/load.ts";
import type { Offered } from "../songs/match.ts";
import type { Host } from "./host.ts";

export type GitHub = Extract<Ref, { kind: "github" }>;
export interface Theme { id: string; /** its folder */ at: string; collection: string; name: string; note: string; author: string; license: string; entry: string; poster: string | null; song: SongFacts; times: Times; best: number; box: Box }
export interface Player { id: string; at: string; name: string; note: string; entry: string; poster: string | null; best: number; box: Box }
export interface Collection {
  id: string; kind: "mine" | "github" | "folder" | "examples"; from: string; at: string;
  name: string; note: string; author: string; license: string; album: boolean;
  themes: Theme[]; players: Player[]; tracks: Track[]; off: boolean;
  /** what could not be used, in words */
  problems: string[];
  commit?: string; /** there is a newer version */ newer?: string; /** its address for people */ page?: string;
}
interface Installed { version: 1; from: string; commit: string; at: number; /** content → its folder here and what it is called */ contents: { ref: string; folder: string; id: string; problem?: string }[] }

const MINE = "My Themes";
const errorOf = (e: unknown) => (e as Error).message ?? String(e);
const slug = (r: GitHub) => [r.owner, r.repo, ...(r.path ? r.path.split("/") : [])].join("--").replace(/[^\p{L}\p{N}._-]+/gu, "-").slice(0, 120);
/** Most bytes of each file: nothing a theme needs is larger. */
const MOST = { json: 1 << 20, theme: 1 << 20, picture: 4 << 20, print: 1 << 20 };

export class Shelf {
  /** In the order they are asked: mine, then the listener's list, then the examples. */
  collections: Collection[] = [];
  players: Player[] = [];
  private readonly host: Host;
  constructor(host: Host) { this.host = host; }

  get themes(): Theme[] { return this.collections.flatMap((c) => (c.off ? [] : c.themes)); }
  get offered(): Offered[] { return this.collections.flatMap((c, rank) => (c.off ? [] : c.themes.map((t) => ({ id: t.id, rank, song: t.song })))); }
  theme(id: string | null | undefined): Theme | null { if (id) for (const c of this.collections) for (const t of c.themes) if (t.id === id) return t; return null; }
  player(id: string | undefined): Player | undefined { return this.players.find((p) => p.id === id); }

  /** `list`: settings.collections. */
  async open(list: { from: string; off?: boolean }[]) {
    const all = await Promise.all([this.mine(), ...list.map((c) => this.given(c.from, !!c.off)), this.folder("examples", "examples", "app:themes")]), players = await this.folder("players", "examples", "app:players");
    this.collections = all;
    // (the ones of the app are called by their name alone: "quiet")
    this.players = [...players.players.map((p) => ({ ...p, id: p.id.slice(8) })), ...all.flatMap((c) => (c.off ? [] : c.players))];
  }

  // ---- Reading what is on the disk

  private async json(path: string): Promise<unknown> {
    const text = await this.host.files.read(path);
    if (text === null) throw new Error(`${path.split("/").pop()} is missing`);
    try { return JSON.parse(text); } catch (e) { throw new Error(`${path.split("/").pop()} is not valid JSON: ${errorOf(e)}`); }
  }
  private async project(id: string, at: string, collection: string): Promise<Theme | Player> {
    const r = readProject(await this.json(`${at}/threert.json`));
    if (!r.ok) throw new Error(r.problems.slice(0, 3).join("; "));
    const m = r.manifest, common = { id, at, name: m.name, note: m.description ?? "", entry: `${at}/${m.entry}`, poster: m.poster ? `${at}/${m.poster}` : null };
    if (!isSong(m)) { const p = (m as PlayerManifest).player; return { ...common, best: p.best ?? 41, box: p.box ?? WHOLE }; }
    return { ...common, collection, author: authorOf(m.author), license: m.license ?? "", song: m.song, times: readTimes(await this.json(`${at}/${m.song.times}`)), best: m.song.best ?? m.song.duration * 0.6, box: m.song.box ?? WHOLE };
  }
  private async fill(c: Collection, contents: { id: string; at: string; name: string; problem?: string }[]) {
    const got = await Promise.all(contents.map(async (x) => { if (x.problem) return `${x.name}: ${x.problem}`; try { return await this.project(x.id, x.at, c.id); } catch (e) { return `${x.name}: ${errorOf(e)}`; } }));
    for (const g of got) if (typeof g === "string") c.problems.push(g); else if ("times" in g) c.themes.push(g as Theme); else c.players.push(g);
  }
  private begin(id: string, kind: Collection["kind"], from: string, at: string, off = false): Collection { return { id, kind, from, at, name: from, note: "", author: "", license: "", album: false, themes: [], players: [], tracks: [], problems: [], off }; }
  private named(c: Collection, m: { name: string; description?: string; author?: any; license?: string; playlist?: Playlist }) {
    c.name = m.name; c.note = m.description ?? ""; c.author = authorOf(m.author); c.license = m.license ?? ""; c.album = m.playlist?.kind === "album";
  }
  /** The songs in their order: the ones the file names, else the ones that have a theme. */
  private list(c: Collection, p: Playlist | undefined, idOf: (content: string) => string | undefined) {
    c.tracks = p?.tracks?.length ? p.tracks.map((t) => ({ ...t, theme: t.theme ? idOf(t.theme) : undefined })) : c.themes.map((t) => ({ title: t.song.title, artist: t.song.artist, album: t.song.album, duration: t.song.duration, theme: t.id }));
  }

  /** A folder with a threert.json: of themes, or of one. */
  private async folder(id: string, kind: "examples" | "folder", at: string, off = false): Promise<Collection> {
    const c = this.begin(id, kind, at, at, off);
    try {
      const raw = await this.json(`${at}/threert.json`);
      if (!isCollection(raw)) { await this.fill(c, [{ id, at, name: at.split("/").pop()! }]); const t = c.themes[0]; if (t) this.named(c, { name: t.name, description: t.note, author: t.author, license: t.license }); this.list(c, undefined, () => undefined); return c; }
      const r = readCollection(raw);
      if (!r.ok) throw new Error(r.problems.slice(0, 3).join("; "));
      this.named(c, r.collection);
      await this.fill(c, r.contents.map((x) => (x.kind === "folder" ? { id: `${id}/${x.path}`, at: `${at}/${x.path}`, name: x.path } : { id: "", at: "", name: writeRef(x), problem: "is in another repository; it comes along when this one is added from GitHub" })));
      this.list(c, r.collection.playlist, (t) => `${id}/${t}`);
    } catch (e) { c.problems.push(errorOf(e)); }
    return c;
  }
  private given(from: string, off: boolean): Promise<Collection> { const r = parseRef(from); return r?.kind === "github" ? this.installed(r, off) : this.folder(from, "folder", from, off); }

  /** What lies in the folder. A Mac gives names back with their accents apart (か and ゛ for が); ids and what is published have them in one. */
  private async folders() { return (await this.host.files.list(MINE).catch(() => [])).map((e) => ({ ...e, name: e.name.normalize("NFC") })); }
  /** The themes made here. The folder is a collection like any other: it can be published as it is. */
  private async mine(): Promise<Collection> {
    const c = this.begin("mine", "mine", MINE, MINE), names = (await this.folders()).filter((e) => e.folder).sort((a, b) => b.changed - a.changed).map((e) => e.name);
    c.name = "Made Here";
    await this.fill(c, names.map((n) => ({ id: `mine/${n}`, at: `${MINE}/${n}`, name: n })));
    this.list(c, undefined, () => undefined);
    return c;
  }
  async reloadMine() { const c = await this.mine(), i = this.collections.findIndex((x) => x.id === "mine"); if (i >= 0) this.collections[i] = c; else this.collections.unshift(c); await this.index(c); }
  private async index(c: Collection) {
    const path = `${MINE}/threert.json`;
    let was: any = null; try { was = JSON.parse((await this.host.files.read(path)) ?? "null"); } catch { /* written again */ }
    const contents = c.themes.map((t) => t.at.slice(MINE.length + 1)).sort();
    if (!contents.length) return void (await this.host.files.remove(path).catch(() => {}));
    await this.host.files.write(path, JSON.stringify({ name: "My themes", ...(isCollection(was) ? was : {}), contents, playlist: (was as any)?.playlist ?? { format: 1, kind: "playlist" } }, null, 2) + "\n");
  }

  // ---- Made here

  /** A folder's name for a song, not taken yet. */
  async free(title: string, artist: string): Promise<string> {
    const base = `${title}${artist ? ` - ${artist}` : ""}`.normalize("NFC").replace(/[\\/@?#:*"<>|\p{Cc}]/gu, " ").replace(/^[.\s]+/, "").replace(/\s+/g, " ").trim().slice(0, 60).trim() || "song";
    const taken = new Set((await this.folders()).map((e) => e.name.toLowerCase()));
    for (let i = 1; ; i++) { const n = i === 1 ? base : `${base} ${i}`; if (!taken.has(n.toLowerCase())) return n; }
  }
  async write(folder: string, m: SongManifest, files: { theme: string; times: Times; poster?: string; print?: string }): Promise<Theme> {
    const at = `${MINE}/${folder}`, f = this.host.files;
    await f.write(`${at}/theme.js`, files.theme);
    await f.write(`${at}/times.json`, JSON.stringify(files.times) + "\n");
    if (files.poster) await f.writeBytes(`${at}/poster.png`, files.poster);
    if (files.print) await f.copy(files.print, `${at}/song.print`);
    await f.write(`${at}/threert.json`, JSON.stringify(m, null, 2) + "\n");
    await this.reloadMine();
    const t = this.theme(`mine/${folder}`);
    if (!t) throw new Error(this.collections[0].problems[0] ?? "The theme could not be kept");
    return t;
  }
  async remove(id: string) { const t = this.theme(id); if (!t || t.collection !== "mine") return; await this.host.files.remove(t.at, true); await this.reloadMine(); }

  /** Copies themes made here into a folder that can be published as it stands. */
  async share(ids: string[], to: string, o: { name: string; by: string; license: string }, words: (t: Theme) => Promise<string[]>): Promise<{ problems: string[] }> {
    const f = this.host.files, list = ids.map((id) => this.theme(id)).filter((t): t is Theme => t?.collection === "mine"), problems: string[] = [];
    for (const t of list) { const src = (await f.read(t.entry)) ?? "", q = quoted(src, await words(t)); if (q) problems.push(`“${t.name}” has a line of the lyrics in it (“${q.slice(0, 40)}”). Lyrics belong to their authors: ask for a change that takes it out.`); }
    if (problems.length || !list.length) return { problems };
    const folders: string[] = [];
    for (const t of list) {
      const name = t.at.slice(MINE.length + 1), raw = (await this.json(`${t.at}/threert.json`)) as SongManifest;
      folders.push(name);
      for (const file of filesOf(raw)) await f.copy(`${t.at}/${file}`, `${to}/${name}/${file}`);
      await f.write(`${to}/${name}/threert.json`, JSON.stringify({ ...raw, ...(o.by ? { author: o.by } : {}), license: o.license }, null, 2) + "\n");
    }
    await f.write(`${to}/threert.json`, JSON.stringify({ name: o.name, ...(o.by ? { author: o.by } : {}), license: o.license, contents: folders, playlist: { format: 1, kind: "playlist" } }, null, 2) + "\n");
    await f.write(`${to}/README.md`, `# ${o.name}\n\nThree.js themes for songs. Add this repository in the player under Themes → Add from GitHub.\n\n${list.map((t) => `- **${t.name}**, for ${t.song.title} by ${t.song.artist}`).join("\n")}\n\nThere is no music, no lyrics and no cover in here.\n`);
    return { problems };
  }

  // ---- From GitHub

  /** Reads what somebody typed or pasted. */
  static read(text: string): GitHub | null { return readRef(text) ?? null; }
  static id(r: GitHub) { return placeOf(r); }
  private async commit(r: GitHub): Promise<string> {
    const a = await this.host.web.text(`https://api.github.com/repos/${r.owner}/${r.repo}/commits/${encodeURIComponent(r.at ?? "HEAD")}`);
    if (a.status === 404 || a.status === 422) throw new Error(`There is no public repository ${r.owner}/${r.repo}${r.at ? ` with the version ${r.at}` : ""}`);
    if (a.status === 403 || a.status === 429) throw new Error("GitHub answers no more questions for now. Try again in an hour.");
    const sha = a.status === 200 ? JSON.parse(a.text)?.sha : null;
    if (typeof sha !== "string" || !/^[0-9a-f]{40}$/.test(sha)) throw new Error(`GitHub answered ${a.status}`);
    return sha;
  }
  private raw(r: GitHub, commit: string, file: string) { return `https://raw.githubusercontent.com/${r.owner}/${r.repo}/${commit}/${[...(r.path ? r.path.split("/") : []), ...file.split("/")].map(encodeURIComponent).join("/")}`; }

  private async installed(r: GitHub, off: boolean): Promise<Collection> {
    const at = `Collections/${slug(r)}`, c = this.begin(placeOf(r), "github", writeRef(r), at, off);
    c.page = `https://github.com/${r.owner}/${r.repo}${r.path ? `/tree/${r.at ?? "HEAD"}/${r.path}` : ""}`;
    try {
      const i = (await this.json(`${at}/installed.json`)) as Installed, raw = await this.json(`${at}/threert.json`);
      c.commit = i.commit;
      await this.fill(c, i.contents.map((x) => ({ id: x.id, at: `${at}/${x.folder}`, name: x.ref || r.repo, problem: x.problem })));
      if (isCollection(raw)) { const m = readCollection(raw); if (!m.ok) throw new Error(m.problems[0]); this.named(c, m.collection); this.list(c, m.collection.playlist, (t) => i.contents.find((x) => x.ref === t)?.id); }
      else { const t = c.themes[0]; if (t) this.named(c, { name: t.name, description: t.note, author: t.author, license: t.license }); this.list(c, undefined, () => undefined); }
    } catch (e) { c.problems.push(errorOf(e)); }
    return c;
  }

  /** Brings a repository here, or its new version in place of the old one. */
  async install(r: GitHub, progress: (done: number, of: number) => void = () => {}): Promise<void> {
    const f = this.host.files, final = `Collections/${slug(r)}`, at = `Collections/new ${slug(r)}`, commits = new Map<string, Promise<string>>();
    const commit = (x: GitHub) => { const k = `${x.owner}/${x.repo}@${x.at ?? ""}`.toLowerCase(); if (!commits.has(k)) commits.set(k, this.commit(x)); return commits.get(k)!; };
    const text = async (x: GitHub, sha: string, file: string, most: number) => { const a = await this.host.web.text(this.raw(x, sha, file)); if (a.status === 404) throw new Error(`${file} is missing`); if (a.status !== 200) throw new Error(`${file}: GitHub answered ${a.status}`); if (a.text.length > most) throw new Error(`${file} is too large`); return a.text; };
    const parse = (s: string) => { try { return JSON.parse(s); } catch (e) { throw new Error(`threert.json is not valid JSON: ${errorOf(e)}`); } };
    await f.remove(at).catch(() => {});
    try {
      const sha = await commit(r), top = await text(r, sha, "threert.json", MOST.json), raw = parse(top), out: Installed = { version: 1, from: writeRef(r), commit: sha, at: this.host.now(), contents: [] };
      let list: { ref: string; where: Ref }[] = [{ ref: "", where: r }];
      if (isCollection(raw)) { const c = readCollection(raw); if (!c.ok) throw new Error(c.problems.slice(0, 3).join("; ")); list = c.collection.contents.map((ref, i) => ({ ref, where: within({ ...r, at: sha }, c.contents[i]) })); }
      await f.write(`${at}/threert.json`, top);
      let done = 0, next = 0;
      progress(0, list.length);
      const one = async () => {
        while (next < list.length) {
          const i = next++, { ref, where } = list[i], g = where as GitHub, folder = `themes/${i + 1}`, entry: Installed["contents"][number] = { ref, folder, id: placeOf(ref ? { ...g, at: undefined } as Ref : r) };
          out.contents[i] = entry;
          try {
            const own = g.owner === r.owner && g.repo === r.repo, c = own ? sha : await commit(g), json = ref ? await text(g, c, "threert.json", MOST.json) : top, p = readProject(parse(json));
            if (!p.ok) throw new Error(p.problems.slice(0, 3).join("; "));
            const m = p.manifest, source = await text(g, c, m.entry, MOST.theme), wrong = lint(source);
            if (wrong.length) throw new Error(wrong[0]);
            await f.write(`${at}/${folder}/${m.entry}`, source);
            for (const file of filesOf(m).filter((x) => x !== m.entry)) { const a = await this.host.web.file(this.raw(g, c, file), `${at}/${folder}/${file}`, file === m.poster ? MOST.picture : MOST.print); if (a.status !== 200) throw new Error(`${file}: GitHub answered ${a.status}`); }
            await f.write(`${at}/${folder}/threert.json`, json);
          } catch (e) { entry.problem = errorOf(e).slice(0, 300); }
          progress(++done, list.length);
        }
      };
      await Promise.all(Array.from({ length: 4 }, one));
      if (out.contents.every((c) => c.problem)) throw new Error(`Nothing in it can be used. ${out.contents[0]?.ref ? out.contents[0].ref + ": " : ""}${out.contents[0]?.problem ?? ""}`);
      await f.write(`${at}/installed.json`, JSON.stringify(out, null, 1));
      await f.remove(final).catch(() => {});
      await f.move(at, final);
    } catch (e) { await f.remove(at).catch(() => {}); throw e; }
  }
  async uninstall(from: string) { const r = parseRef(from); if (r?.kind === "github") await this.host.files.remove(`Collections/${slug(r)}`).catch(() => {}); }
  /** Asks GitHub whether there is a newer version. */
  async news(c: Collection) { const r = parseRef(c.from); if (r?.kind !== "github" || !c.commit) return; const sha = await this.commit(r); c.newer = sha === c.commit ? undefined : sha; }
}

const bareText = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
/** A line of the lyrics that is written in a theme's code. */
export function quoted(source: string, lines: string[]): string | null {
  const code = bareText(source.replace(/\\u\{?([0-9a-f]{4,6})\}?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))));
  return lines.find((l) => { const t = bareText(l), long = /[\u3000-\u9fff\uac00-\ud7af]/.test(t) ? 6 : 16; return t.length >= long && code.includes(t); }) ?? null;
}
