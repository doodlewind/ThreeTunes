// Builds the Mac app:
//   node tools/macos.ts [--run] [--quick]        prints the .app; --quick keeps the page and the native library of the last build
//   SIGN_IDENTITY="Developer ID Application: …" NOTARY_PROFILE=… node tools/macos.ts --release
//                                                prints a .dmg for other Macs: hardened runtime, notarized, stapled.
//                                                (the profile is one of `xcrun notarytool store-credentials`; without
//                                                the two it is signed for this Mac only, to try the hardened runtime)
// Needs Node 24, Rust (rustup; the engine names its version) and Xcode 16 or newer.
//
//   app.json ─▶ name, id, version
//   page/ ─▶ threert package ─▶ .build/app       core/{main,worker}.ts ─▶ .build/core
//   engine/ (ThreeRT, unchanged) ─▶ its four scripts ─▶ .build/page, its native library, its widget kit (Swift)
//   macos/App (Swift) + all of it + themes/ players/ assets/ ─▶ .build/<name>.app
import { build } from "esbuild";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, ".."), engine = join(root, "engine"), out = join(root, ".build"), has = (f: string) => process.argv.includes(f), at = (...p: string[]) => join(out, ...p);
const manifest = JSON.parse(readFileSync(join(root, "app.json"), "utf8")) as { name: string; id: string; version: string; build: number };
if (!existsSync(join(engine, "cli/src/macos.ts"))) { console.error("engine/ is empty: git submodule update --init"); process.exit(1); }
// (the engine may have moved on since its packages were installed)
const lock = join(engine, "package-lock.json"), had = join(engine, "node_modules/.for-lock");
if (!existsSync(had) || readFileSync(had, "utf8") !== readFileSync(lock, "utf8")) { execFileSync("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: engine, stdio: "inherit" }); copyFileSync(lock, had); }
process.env.THREERT_MAC_TARGET_DIR ??= at("cargo");
const { library, macApp, run, scripts } = (await import(join(engine, "cli/src/macos.ts"))) as typeof import("../engine/cli/src/macos.ts");
const { packageProject } = (await import(join(engine, "cli/src/package.ts"))) as typeof import("../engine/cli/src/package.ts");
const { loadManifest } = (await import(join(engine, "cli/src/manifest.ts"))) as typeof import("../engine/cli/src/manifest.ts");
mkdirSync(out, { recursive: true });

const lib = at("cargo/aarch64-apple-darwin/release/libthreert_android.a"), quick = has("--quick") && existsSync(lib) && existsSync(at("page/player.js"));
// 1. The stage, and the engine's scripts to run it
const stage = join(root, "page"), page = await packageProject(stage, loadManifest(stage), { out: at("app") });
if (!quick || newest(stage, join(root, "stage")) > statSync(at("page/player.js")).mtimeMs) { rmSync(at("licenses"), { recursive: true, force: true }); cpSync(scripts(page.out, at("page"), at("work"), manifest), at("licenses"), { recursive: true }); }
// 2. The core and its worker
rmSync(at("core"), { recursive: true, force: true });
await build({ entryPoints: [join(root, "core/main.ts"), join(root, "core/worker.ts")], outdir: at("core"), bundle: true, format: "iife", target: "safari17", charset: "utf8", logLevel: "error" });
// 3. The app
const release = has("--release"), who = process.env.SIGN_IDENTITY ?? "-", profile = process.env.NOTARY_PROFILE;
if (release && (who === "-" ? profile : !profile)) { console.error("a release needs both SIGN_IDENTITY and NOTARY_PROFILE"); process.exit(1); }
const done = macApp({
  out, work: at("work"), name: manifest.name, id: manifest.id, version: manifest.version, build: manifest.build, draft: quick && !has("--release"), library: quick ? lib : library(), icon: join(root, "macos/icon.png"),
  sources: readdirSync(join(root, "macos/App"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".swift")).map((f) => join(root, "macos/App", f)),
  frameworks: ["AVFoundation", "CryptoKit", "MediaPlayer", "SwiftUI"],
  resources: { app: page.out, page: at("page"), core: at("core"), licenses: at("licenses"), themes: join(root, "themes"), players: join(root, "players"), assets: join(root, "assets"), "widget.host.json": join(engine, "hosts/macos-widget/threert.host.json") },
  identity: release ? who : undefined, entitlements: release ? join(root, "macos/App.entitlements") : undefined,
  plist: {
    LSApplicationCategoryType: "public.app-category.music",
    NSAppleMusicUsageDescription: "To play songs that lie in the Music app's folder.", NSDesktopFolderUsageDescription: "To play songs you keep there.", NSDocumentsFolderUsageDescription: "To play songs you keep there.", NSDownloadsFolderUsageDescription: "To play songs you keep there.",
    // Songs opened from the Finder, or dropped on the Dock icon. Never the default for them.
    CFBundleDocumentTypes: [{ CFBundleTypeName: "Song", CFBundleTypeRole: "Viewer", LSHandlerRank: "Alternate", LSItemContentTypes: ["public.audio", "public.folder"] }],
  },
});

// 4. For other Macs
if (release) {
  const dmg = at(`${manifest.name}.dmg`), notarize = (file: string) => run(`notarizing ${file.split("/").pop()}`, "xcrun", ["notarytool", "submit", file, "--keychain-profile", profile!, "--wait", "--timeout", "30m"]);
  run("its check", "codesign", ["--verify", "--deep", "--strict", done]);
  if (profile) {
    // (the app has its own ticket, so that it also opens offline once it left the disk image)
    const zip = at("app.zip"); execFileSync("ditto", ["-c", "-k", "--keepParent", done, zip]);
    notarize(zip); rmSync(zip); run("the app's ticket", "xcrun", ["stapler", "staple", done]);
  }
  const disk = at("dmg"); rmSync(disk, { recursive: true, force: true }); mkdirSync(disk);
  execFileSync("ditto", [done, join(disk, `${manifest.name}.app`)]); symlinkSync("/Applications", join(disk, "Applications"));
  run("the disk image", "hdiutil", ["create", "-volname", manifest.name, "-srcfolder", disk, "-format", "ULFO", "-ov", dmg]);
  rmSync(disk, { recursive: true });
  if (profile) {
    run("its signature", "codesign", ["--force", "--timestamp", "--sign", who, dmg]); notarize(dmg); run("its ticket", "xcrun", ["stapler", "staple", dmg]);
    run("Gatekeeper", "spctl", ["--assess", "--type", "execute", done]);
  } else console.log("signed for this Mac only: do not hand it out");
  console.log(dmg);
} else console.log(done);
if (has("--run")) spawnSync("open", [done]);

function newest(...dirs: string[]): number { return Math.max(...dirs.flatMap((d) => readdirSync(d, { recursive: true, encoding: "utf8" }).map((f) => statSync(join(d, f)).mtimeMs))); }
