// What the listener chose: settings.json in the app's folder, to be changed in the app or by hand (docs/SETTINGS.md). What
// cannot be read is named and left as it is in the file.
import { MATCHING, readMatching, type Matching } from "../songs/match.ts";
import { parseRef } from "../engine/contracts/ref.ts";

export interface Settings {
  /** the player for songs without a theme */
  player: string;
  library: { /** looked through at every start */ folders: string[] };
  lyrics: { /** looks for words and covers the files do not have */ online: boolean };
  matching: Matching;
  /** repositories and folders of themes, the first is asked first */
  collections: { from: string; off?: boolean }[];
  making: { agent: string; careful: boolean };
}
export const SETTINGS: Settings = { player: "quiet", library: { folders: [] }, lyrics: { online: true }, matching: MATCHING, collections: [], making: { agent: "", careful: false } };
export const FILE = "settings.json";

export function readSettings(text: string | null): { settings: Settings; problems: string[]; raw: Record<string, unknown> } {
  const problems: string[] = [], out: Settings = structured(SETTINGS);
  if (!text?.trim()) return { settings: out, problems, raw: {} };
  let raw: any;
  try { raw = JSON.parse(text); } catch (e) { return { settings: out, problems: [`${FILE} is not valid JSON: ${(e as Error).message}`], raw: {} }; }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { settings: out, problems: [`${FILE} must be an object`], raw: {} };
  const want = (ok: boolean, what: string) => { if (!ok) problems.push(what); return ok; };
  if (raw.player !== undefined && want(typeof raw.player === "string" && !!raw.player, "player must be a player's name")) out.player = raw.player;
  const folders = raw.library?.folders;
  if (folders !== undefined && want(Array.isArray(folders) && folders.every((f: unknown) => typeof f === "string" && (f.startsWith("/") || f.startsWith("~/"))), "library.folders must be a list of full paths")) out.library.folders = folders;
  if (raw.lyrics?.online !== undefined && want(typeof raw.lyrics.online === "boolean", "lyrics.online must be true or false")) out.lyrics.online = raw.lyrics.online;
  const m = readMatching(raw.matching);
  out.matching = m.matching; problems.push(...m.problems);
  if (raw.collections !== undefined) {
    if (!Array.isArray(raw.collections)) problems.push("collections must be a list");
    else raw.collections.forEach((c: any, i: number) => { if (want(typeof c?.from === "string" && placeable(c.from), `collections[${i}].from must be github:owner/repo or a full path`) && !out.collections.some((x) => x.from === c.from)) out.collections.push({ from: c.from, ...(c.off === true ? { off: true } : {}) }); });
  }
  if (typeof raw.making?.agent === "string") out.making.agent = raw.making.agent;
  if (typeof raw.making?.careful === "boolean") out.making.careful = raw.making.careful;
  return { settings: out, problems, raw };
}
export const placeable = (from: string) => from.startsWith("/") || parseRef(from)?.kind === "github";
/** What the app does not know stays in the file. */
export const writeSettings = (raw: Record<string, unknown>, s: Settings) => JSON.stringify({ ...raw, ...s }, null, 2) + "\n";
export const structured = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
