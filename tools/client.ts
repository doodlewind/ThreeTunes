// Orgel in a ThreeRT for Mac built from source, from this folder, before it is published:
//   node tools/client.ts --app <ThreeRT.app> [--data <folder>] [--quit 20 --state /tmp/s.json --drive '[[ms,{…}]]'] [--env K=V]
// The package goes into a library of its own (THREERT_DATA), as if it had been downloaded; the person's stays as it is.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const root = join(import.meta.dirname, ".."), argv = process.argv.slice(2), opt = (n: string, d?: string) => { const i = argv.indexOf("--" + n); return i < 0 ? d : argv[i + 1]; };
const app = opt("app", process.env.THREERT_APP), data = resolve(opt("data", join(homedir(), "Library/Application Support/Orgel preview"))!);
if (!app || !existsSync(app)) { console.error("Name a ThreeRT.app with ThreeRT.local in it: --app <ThreeRT.app> (or THREERT_APP)"); process.exit(1); }
const pack = join(root, ".threert/package"), support = join(data, "support"), repo = "doodlewind/orgel";
if (!existsSync(join(pack, "files.json"))) { console.error("Run `npm run package` first."); process.exit(1); }
for (const d of ["Blobs", "packages"]) mkdirSync(join(support, d), { recursive: true });
const text = readFileSync(join(pack, "files.json")), list = JSON.parse(text.toString()), m = JSON.parse(readFileSync(join(root, "threert.json"), "utf8"));
for (const [path, f] of Object.entries<any>(list.files)) { const to = join(support, "Blobs", f.sha256); if (!existsSync(to)) copyFileSync(join(pack, path), to); }
writeFileSync(join(support, "packages", repo.replace("/", "__") + ".files.json"), text);
const file = join(support, "projects.json"), others = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).filter((p: any) => p.repo !== repo) : [];
const digest = createHash("sha256").update(text).digest("hex");
others.push({ repo, name: m.name, summary: m.description, renderer: m.renderer ?? "webgpu", package: m.package, web: m.web, version: m.version, resolution: m.resolution, installed: digest, installedURL: m.package + "files.json", installedVersion: m.version, bytes: 0, featured: false });
writeFileSync(file, JSON.stringify(others));
const env: Record<string, string | undefined> = { THREERT_DATA: data, THREERT_OPEN: "github.com/" + repo, THREERT_INSTALLED: "1", THREERT_LOCAL: "allow", THREERT_NO_UPDATES: "1", THREERT_QUIT: opt("quit"), THREERT_STATE: opt("state"), THREERT_DRIVE: opt("drive"), THREERT_DIAGNOSTIC: opt("diagnostic") };
argv.forEach((a, i) => { if (a === "--env") { const [k, ...v] = argv[i + 1].split("="); env[k] = v.join("="); } });
execFileSync("open", ["-n", ...(argv.includes("--behind") ? ["-g"] : []), ...(opt("log") ? ["--stdout", opt("log")!, "--stderr", opt("log")!] : []), app, ...Object.entries(env).flatMap(([k, v]) => (v ? ["--env", `${k}=${v}`] : []))]);
console.log(`${m.name} ${m.version} in ${app}\nBoxes: ${join(support, "Projects", repo, "Files")}`);
