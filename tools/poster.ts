// docs/poster.jpg: one strip from every example, for the ThreeRT library and the README.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
const root = join(import.meta.dirname, ".."), img = (id: string) => `data:image/jpeg;base64,${readFileSync(join(root, "assets/themes", id + ".jpg")).toString("base64")}`;
// where each strip looks into its picture (0 = left, 100 = right)
const strips: [string, number][] = [["yoru", 38], ["lemon", 72], ["rule", 46], ["todokanai", 30], ["yumetourou", 28], ["gunjou", 66]];
const browser = await chromium.launch({ channel: "chrome", headless: true }), page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.setContent(`<style>*{margin:0;box-sizing:border-box}body{width:1280px;height:720px;background:#ebe3d2;display:flex;gap:8px;padding:44px 44px 118px;position:relative}
i{flex:1;background-size:auto 112%;background-repeat:no-repeat;box-shadow:0 8px 18px -8px #4a321890}b{position:absolute;left:44px;bottom:30px;font:italic 400 52px/1 Didot,serif;color:#1f1a15}
u{position:absolute;right:44px;bottom:38px;font:400 21px/1 "Hiragino Mincho ProN",serif;color:#1f1a15b0;text-decoration:none}</style>
${strips.map(([id, x]) => `<i style="background-image:url(${img(id)});background-position:${x}% 40%"></i>`).join("")}<b>Orgel</b><u>one song, one player</u>`);
await page.waitForTimeout(300);
writeFileSync(join(root, "docs/poster.jpg"), await page.screenshot({ type: "jpeg", quality: 90 }));
await browser.close();
