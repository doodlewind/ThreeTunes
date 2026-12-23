// The letters the page shows, for people without a Mac's fonts: small subsets from Google Fonts (all under the SIL Open
// Font License, web/fonts/README.md) → web/fonts/*.woff2 and fonts.css.   node tools/fonts.ts
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MORE, WORDS } from "../stage/demo.ts";

const root = join(import.meta.dirname, ".."), dir = join(root, "web/fonts");
const index = JSON.parse(readFileSync(join(root, "assets/themes/index.json"), "utf8")), page = readFileSync(join(root, "web/index.html"), "utf8") + readFileSync(join(root, "web/words.ts"), "utf8");
const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("");
const sung = [...new Set(ascii + "、。・ー〜…「」『』！？　" + WORDS.join("") + MORE.join("") + "夜明けの便りあなたの歌你的歌" + index.map((e: any) => e.title + e.artist).join("") + (index.map((e: any) => readFileSync(join(root, "assets/themes", e.id + ".js"), "utf8")).join("").match(/[぀-ヿ㐀-鿿]/g) ?? []).join(""))].join("");
const shown = [...new Set(ascii + "，。、；：？！《》「」“”·— " + (page.match(/[㐀-鿿]/g) ?? []).join(""))].join("");
const fonts: [string, string, string, string][] = [
  ["Orgel Mincho", "Shippori+Mincho:wght@600", "600", sung], ["Orgel Gothic", "Zen+Kaku+Gothic+New:wght@700", "700", sung], ["Orgel Round", "Zen+Maru+Gothic:wght@700", "700", sung],
  ["Orgel Hand", "Klee+One:wght@600", "600", sung], ["Orgel Poster", "Dela+Gothic+One", "400", sung], ["Orgel Page", "Noto+Serif+SC:wght@600", "600", shown],
];
let css = "", all = 0;
for (const [name, family, weight, text] of fonts) {
  const r = await fetch(`https://fonts.googleapis.com/css2?family=${family}&text=${encodeURIComponent(text)}`, { headers: { "user-agent": "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36" } }), sheet = await r.text(), url = sheet.match(/url\((https:[^)]+)\)/)?.[1];
  if (!r.ok || !url) throw new Error(`${name}: ${r.status} ${sheet.slice(0, 200)}`);
  const data = Buffer.from(await (await fetch(url)).arrayBuffer()), file = name.toLowerCase().replace(" ", "-") + ".woff2";
  if (data.subarray(0, 4).toString() !== "wOF2") throw new Error(`${name}: not a woff2`);
  writeFileSync(join(dir, file), data); all += data.length;
  css += `@font-face{font-family:"${name}";src:url(fonts/${file}) format("woff2");font-weight:${weight};font-display:swap}\n`;
  console.log(`${name}: ${(data.length / 1024).toFixed(0)} KB`);
}
writeFileSync(join(dir, "fonts.css"), css);
console.log(`${(all / 1024).toFixed(0)} KB`);
