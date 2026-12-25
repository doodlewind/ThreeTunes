// The letters the themes show on the page, for people without a Mac's fonts: small subsets from Google Fonts (all under the SIL Open
// Font License, web/fonts/README.md) → web/fonts/*.woff2 and fonts.css.   node tools/fonts.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { MORE, WORDS } from "../stage/demo.ts";
import { examples, root } from "./themes.ts";

const dir = join(root, "web/fonts"), index = examples();
const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("");
const sung = [...new Set(ascii + "、。・ー〜…「」『』！？　" + WORDS.join("") + MORE.join("") + "夜明けの便り" + index.map((t) => t.entry.title + t.entry.artist).join("") + (index.map((t) => t.source).join("").match(/[぀-ヿ㐀-鿿]/g) ?? []).join(""))].join("");
const fonts: [string, string, string, string][] = [
  ["ThreeTunes Mincho", "Shippori+Mincho:wght@600", "600", sung], ["ThreeTunes Gothic", "Zen+Kaku+Gothic+New:wght@700", "700", sung], ["ThreeTunes Round", "Zen+Maru+Gothic:wght@700", "700", sung],
  ["ThreeTunes Hand", "Klee+One:wght@600", "600", sung], ["ThreeTunes Poster", "Dela+Gothic+One", "400", sung],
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
