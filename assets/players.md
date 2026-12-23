# Players

Orgel is a music player. While a song plays that has a theme of its own, the theme is shown (`guide.md`). For every other song, and when nothing plays, there is the **player**: one of the modules in `assets/players/`, chosen by the listener. It has to do everything a player does, for any song, and it is also where a listener finds out that this song could have a theme.

A player is written like a theme, with the same `{ THREE, TSL, kit }`, the same WGSL rules, budget and moment `m`; read `guide.md` for those (its section "What makes a theme good" is about themes, not about this). The differences:

```js
export const about = { player: true, name: "…", note: "…", palette: ["#…", "#…", "#…", "#…"] };
```

## The deck

`kit.deck` is what the player knows beyond the song. Read it every frame; the app changes it.

| | |
|---|---|
| `deck.list` | `[{ id, title, artist, album, duration, themed }]`; `themed`: this song has a theme installed, show a small mark in its row |
| `deck.at` | the row that plays, or -1 |
| `deck.scroll` | the first row to draw, in rows, not always whole: it glides. The app moves it with the wheel and keeps the playing row in view |
| `deck.version` | grows when anything printed changed (list, names, offer): redraw the canvases that print them only then |
| `deck.source` | "here", or "Spotify" / "Music" when the sound is in that app and is only followed: the list has the one song, and the equaliser does nothing (draw it at rest) |
| `deck.volume` `deck.muted` | 0…1 |
| `deck.shuffle` `deck.repeat` | boolean; "off", "all", "one" |
| `deck.eq` `deck.eqOn` | ten values −1…1 for 31, 62, 125, 250, 500, 1k, 2k, 4k, 8k, 16k Hz; they really change the sound |
| `deck.pinned` | the window stays on top |
| `deck.offer` | `{ text, action, progress }` or null; see below |

The player is opened again for each song (`kit.song` is that song), so what should last (an open panel, a chosen visualisation) goes into `kit.memo`, an object that is still there next time: `kit.memo.eq ??= true`. Numbers, strings and booleans directly in it are kept on the computer; anything else (baked shapes) lives as long as the app runs, so be ready to make it again.

`kit.song.title === ""` with `duration` 0 and no lines means nothing is loaded. A song may have no lyrics, no cover (`kit.song.hasCover`), no sound to analyse, a very long title, any script. Print titles with a font that has Chinese and Japanese: in a `kit.canvas` `Tahoma, Verdana, "PingFang SC", "Hiragino Sans", sans-serif`; `kit.text` knows it as `font: "tahoma"`.

## The offer

`deck.offer` is one line from the app to the listener with at most one button. It must have a natural, always visible place in the player (a status line, the display, a slip under the lyrics), be easy to read and look worth pressing without shouting:

- `{ text: "This song has no theme of its own yet", action: "Make one", progress: null }`
- `{ text: "Claude is writing it · 214 lines", action: "Watch", progress: 0.42 }`: show the progress
- `{ text: "A theme is made by Claude Code, Codex or Antigravity; none is on this Mac", action: "How", progress: null }`: long texts must fit too (two rows or a moving line)
- `{ text: "Nothing to play yet", action: "Add songs", progress: null }`
- `null`: the place rests, and looks finished

## Controls

```js
kit.controls({
  play: { x, y, r },                                     // or { x, y, w, h }
  seek: { from: [x, y], to: [x, y], reach },
  buttons: [{ x, y, w, h, do: "next" }, { x, y, r, do: () => { kit.memo.eq = !kit.memo.eq; place(); }, name: "eq panel" }],
  sliders: [{ value: "volume", from: [x, y], to: [x, y], reach }, { value: "eq0", from: [x, y], to: [x, y] }],
  rows: { x, y, w, h, row },                             // the list: its middle, size, and the height of one row
});
```

All in stage px (960 × 540, middle origin, y up). Call it again when something moves. `do` is an order for the app or a function of your own for things that only concern the player. Orders: "play", "stop", "prev", "next", "shuffle", "repeat", "mute", "eq" (equaliser on/off), "songs" (add songs), "themes" (the room with all themes and players), "offer", "pin", "size", "close". A player needs at least play, prev, next, seek, volume, rows, songs, themes, offer and close. The app does the rest: a click in the list plays that row, the wheel scrolls it.

`m.hover` and `m.press` name the control under the pointer and the one held down ("play", "seek", "rows", a button's order or `name`, a slider's `value`); `m.row` is the row under the pointer. Every control answers to both: a button lights up under the pointer and goes in when it is pressed.

What is clear stays clear and clicks go through it; what is solid and not a control can be held to move the player.

## What makes a player good

- It is a machine from the years when players had a face: moulded, bevelled, polished, lit from above left, with a display that glows. Every edge has a light and a dark side, every button a rim, a body and a gloss, every slot a depth. Look at it at `--dpr 2`: nothing flat, nothing blurred, hairlines one px sharp.
- It is original. No names, logos or marks of real players or systems; no copied bitmap. The feeling of the time, a design of its own.
- Everything on it works or shows something. No dead buttons, no lorem ipsum, no made-up numbers (no "320 kbps" that nobody measured).
- Dense but calm: small sharp type, a clear order of what matters: song, time, words, controls, list.
- Lyrics are a main thing: the line being sung with the sung part coloured, lines before and after around it, gliding.
- It moves with the music: a spectrum or a visualisation from `m.spectrum`, `m.bass`, `m.beat`; needles and bars fall back smoothly; at rest when paused.
- Bake what does not change (`kit.canvas`, or a `kit.shade` without noise per frame), so that it costs next to nothing.

`node tools/players.ts <id>` makes pictures in the states that matter: a song without a theme, a theme being made with a button held, everything switched on, paused and muted, nothing loaded, a followed song without lyrics and with a very long title.
