// Draws the app's icon, macos/icon.png, and the same smaller for the web page, web/art/icon.png:
//   node tools/icon.ts [--samples 256] [--out folder]        (wants Blender 5; BLENDER=path if it is somewhere else)
// ThreeRT's mark on a record. The mark is three.js's triangle and the closed path of light inside it. Black vinyl is not
// quite black: against a lamp it is a deep brown. Here the path is the lamp, and it lies under the record as well, so the
// light comes up through the grooves around it. The scene is tools/icon.py; what the mark looks like, only
// engine/brand/mark.ts says. At rest it has no afterimages, and it is never filled.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { COLOR, lightAxis, MARK, middle } from "../engine/brand/mark.ts";

const root = join(import.meta.dirname, ".."), argv = process.argv.slice(2), opt = (n: string) => { const i = argv.indexOf("--" + n); return i < 0 ? undefined : argv[i + 1]; };
const blender = process.env.BLENDER ?? "/Applications/Blender.app/Contents/MacOS/Blender", out = opt("out");
if (!existsSync(blender)) { console.error("The icon is drawn with Blender 5 (blender.org). Set BLENDER to where it is."); process.exit(1); }

// about its middle, the corners at 1, y upwards
const [x, y] = middle(MARK.mesh), R = Math.hypot(MARK.mesh[0][0] - x, MARK.mesh[0][1] - y), at = (p: readonly number[]) => [(p[0] - x) / R, (y - p[1]) / R];
const files = out ? { [resolve(out, "icon.png")]: 1024, [resolve(out, "icon-256.png")]: 256 } : { [join(root, "macos/icon.png")]: 1024, [join(root, "web/art/icon.png")]: 256 };
const job = { mesh: MARK.mesh.map(at), axis: lightAxis(MARK.mesh).map(at), color: COLOR, samples: +(opt("samples") ?? 256), files };
const said = execFileSync(blender, ["-b", "--factory-startup", "--python-exit-code", "1", "-P", join(import.meta.dirname, "icon.py"), "--", JSON.stringify(job)], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
console.log(said.split("\n").filter((l) => l.startsWith("icon: ")).join("\n"));
