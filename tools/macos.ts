// Builds the Mac app:
//   node tools/macos.ts [--run] [--no-core]      prints the .app; --no-core keeps the native library of the last build
//   SIGN_IDENTITY="Developer ID Application: …" NOTARY_PROFILE=… node tools/macos.ts --release
//                                                prints a .dmg for other Macs: hardened runtime, notarized, stapled.
//                                                (the profile is one of `xcrun notarytool store-credentials`; without
//                                                the two it is signed for this Mac only, to try the hardened runtime)
// Needs Node 24, Rust (rustup; the engine names its version), Xcode 16 or newer and xcodegen (brew install xcodegen).
//
//   threert.json ─▶ name, id, version        app/ stage/ assets/ ─▶ threert package ─▶ .build/app
//   engine/ (ThreeRT, unchanged) ─▶ runtime.js three.js player.js hud.js ─▶ .build/page ◀─ macos/page/host.ts
//                                 └▶ libthreert_android.a ─▶ .build/lib
//   macos/App (Swift) + all of it ─▶ xcodegen, xcodebuild ─▶ .build/<name>.app
import { build } from "esbuild";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dirname, ".."), engine = join(root, "engine"), out = join(root, ".build"), macos = join(root, "macos"), has = (f: string) => process.argv.includes(f);
const manifest = JSON.parse(readFileSync(join(root, "threert.json"), "utf8")) as { name: string; id: string; version: string; build: number };
const env = { ...process.env, PATH: `${homedir()}/.cargo/bin:${process.env.PATH}` };
/** Quiet unless it fails. */
function run(what: string, cmd: string, args: string[], o: { cwd?: string; env?: object; only?: RegExp } = {}) {
  const t = Date.now(), r = spawnSync(cmd, args, { cwd: o.cwd ?? root, env: { ...env, ...o.env }, encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status === 0) return void console.log(`${what} · ${((Date.now() - t) / 1000).toFixed(1)} s`);
  const said = ((r.stdout ?? "") + (r.stderr ?? "") + (r.error ?? "")).split("\n"), told = o.only ? said.filter((l) => o.only!.test(l)) : said;
  console.error(`${what} failed\n${(told.length ? told : said).slice(-40).join("\n")}`);
  process.exit(1);
}
const fresh = (name: string) => { const d = join(out, name); rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); return d; };

if (!existsSync(join(engine, "cli/threert.ts"))) { console.error("engine/ is empty: git submodule update --init"); process.exit(1); }
if (!existsSync(join(engine, "node_modules"))) run("the engine's packages", "npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: engine });
mkdirSync(out, { recursive: true });

// 1. The page, as one script and its files, and the engine's scripts to run it
run("page", "node", [join(engine, "cli/threert.ts"), "package", "--project", root]);
const app = fresh("app"), page = fresh("page"), licenses = fresh("licenses"), js = join(out, "js");
cpSync(join(root, ".threert/package"), app, { recursive: true });
writeFileSync(join(app, "app.json"), JSON.stringify({ name: manifest.name, id: manifest.id, version: manifest.version, build: manifest.build, input: JSON.parse(readFileSync(join(app, "files.json"), "utf8")).input }));
run("the engine's scripts", "node", [join(engine, "android/build.ts"), "--js-only", "--release", "--app", app, "--build-dir", js]);
rmSync(join(app, "app.json"));
for (const f of ["runtime.js", "three.js", "player.js", "hud.js"]) copyFileSync(join(js, "assets", f), join(page, f));
await build({ entryPoints: [join(macos, "page/host.ts")], outfile: join(page, "host.js"), bundle: true, minify: true, format: "iife", target: "es2022", logLevel: "error" });
cpSync(join(js, "assets/licenses"), licenses, { recursive: true });
copyFileSync(join(engine, "LICENSE"), join(licenses, "ThreeRT.txt"));

// 2. The native library
const lib = join(out, "lib/libthreert_android.a");
if (!has("--no-core") || !existsSync(lib)) {
  mkdirSync(join(out, "lib"), { recursive: true });
  // (inside the engine, where rustup finds the version it names)
  run("the native library", "cargo", ["rustc", "--locked", "--release", "--lib", "--crate-type", "staticlib", "--target", "aarch64-apple-darwin", "--manifest-path", "android/native/Cargo.toml"],
    { cwd: engine, env: { CARGO_TARGET_DIR: join(out, "cargo"), MACOSX_DEPLOYMENT_TARGET: "14.0" } });
  copyFileSync(join(out, "cargo/aarch64-apple-darwin/release/libthreert_android.a"), lib);
}

// 3. The icon
const set = fresh("AppIcon.iconset"), png = join(macos, "icon.png");
for (const px of [16, 32, 128, 256, 512]) for (const k of [1, 2]) execFileSync("sips", ["-z", `${px * k}`, `${px * k}`, png, "--out", join(set, `icon_${px}x${px}${k > 1 ? "@2x" : ""}.png`)], { stdio: "ignore" });
execFileSync("iconutil", ["-c", "icns", set, "-o", join(out, "AppIcon.icns")]);

// 4. The app
const names = { APP_NAME: manifest.name, APP_ID: manifest.id, APP_VERSION: manifest.version, APP_BUILD: String(manifest.build) };
run("the Xcode project", "xcodegen", ["generate", "--quiet"], { cwd: macos, env: names });
run("the app", "xcodebuild", ["-project", "App.xcodeproj", "-scheme", "App", "-configuration", "Release", "-derivedDataPath", join(out, "xcode"), "-destination", "platform=macOS,arch=arm64", "build"], { cwd: macos, only: /error:|BUILD FAILED/ });
const built = join(out, "xcode/Build/Products/Release", `${manifest.name}.app`), done = join(out, `${manifest.name}.app`);
rmSync(done, { recursive: true, force: true });
execFileSync("ditto", [built, done]);

// 5. For other Macs
if (has("--release")) {
  const who = process.env.SIGN_IDENTITY ?? "-", profile = process.env.NOTARY_PROFILE, dmg = join(out, `${manifest.name}.dmg`);
  if (who === "-" ? profile : !profile) { console.error("a release needs both SIGN_IDENTITY and NOTARY_PROFILE"); process.exit(1); }
  run("the signature", "codesign", ["--force", "--options", "runtime", ...(profile ? ["--timestamp"] : []), "--entitlements", join(macos, "App/App.entitlements"), "--sign", who, done]);
  run("its check", "codesign", ["--verify", "--deep", "--strict", done]);
  const notarize = (file: string) => run(`notarizing ${file.split("/").pop()}`, "xcrun", ["notarytool", "submit", file, "--keychain-profile", profile!, "--wait", "--timeout", "30m"]);
  if (profile) {
    // (the app has its own ticket, so that it also opens offline once it left the disk image)
    const zip = join(out, "app.zip"); execFileSync("ditto", ["-c", "-k", "--keepParent", done, zip]);
    notarize(zip); rmSync(zip); run("the app's ticket", "xcrun", ["stapler", "staple", done]);
  }
  const disk = fresh("dmg"); execFileSync("ditto", [done, join(disk, `${manifest.name}.app`)]); symlinkSync("/Applications", join(disk, "Applications"));
  run("the disk image", "hdiutil", ["create", "-volname", manifest.name, "-srcfolder", disk, "-format", "ULFO", "-ov", dmg]);
  rmSync(disk, { recursive: true });
  if (profile) {
    run("its signature", "codesign", ["--force", "--timestamp", "--sign", who, dmg]); notarize(dmg); run("its ticket", "xcrun", ["stapler", "staple", dmg]);
    run("Gatekeeper", "spctl", ["--assess", "--type", "execute", done]);
  } else console.log("signed for this Mac only: do not hand it out");
  console.log(dmg);
} else console.log(done);
if (has("--run")) execFileSync("open", [done]);
