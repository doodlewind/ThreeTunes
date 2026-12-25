<img src="web/art/icon.png" width="112" alt="">

# ThreeTunes

[中文](README.zh.md)

**Every record has two sides. This is the third.** ThreeTunes is a music player for the desktop that changes with the song, drawn in three.js.

Most songs play in a classic skinned player, the kind people had twenty years ago. When a song comes on that has a theme of its own, the whole player turns into that theme: an easel, a slab of sky, a wet road at night. When a song has none, the player offers to have one made, by the coding agent that is already on your Mac.

![](docs/poster.jpg)

## Using it

It is an app for Macs with Apple silicon and macOS 14 or newer. There is no release to download yet; [build it](#development) from here.

**Look around first.** Without any songs, it plays a tune of its own. Press Next, and it walks through the fifteen example themes.

**Bring your songs.** MP3, FLAC, M4A, WAV and other files you have: drop them on the player, or name a folder that is looked through at every start. They stay where they are. An `.lrc` with the same name comes along. No recordings come with the app.

**Choose a player.** Three come with it: *Silver Quartet*, *Deep Lagoon* and *Hot Mercury*. Each has a list, lyrics, a ten-band equaliser and a visualiser.

**Let the song choose.** Fifteen example themes are included. When one of their songs comes on, its theme comes on by itself, fitted to your recording. At the next song without a theme, your player is back. The player knows a song by its sound, by its ISRC, or by title and artist; in the settings you can add rules of your own and choose a theme for a single song ([how](docs/SONGS.md#which-theme-a-song-gets)).

**Add somebody's themes.** A repository on GitHub can hold the theme of one song, of an album, or of somebody's favourite playlist. Add it by its address. The themes come to you, and you bring the songs.

**Have one made.** Press “Make one” under a song that has no theme. Say what it should look like, or leave that empty. The agent first reads up on the song on the web: what it was written for, what its makers said, what the words mean. It writes the code, the player runs it, the agent looks at pictures of it and improves it. That takes 10 to 25 minutes, and the music goes on meanwhile. The finished theme is a small folder that you can open, change and share.

Making themes needs one of these, installed and signed in on this Mac. The player works with these three and no others:

| | |
|---|---|
| [Claude Code](https://claude.com/claude-code) | `claude` |
| [Codex](https://openai.com/codex) | `codex` |
| [Antigravity](https://antigravity.google) | `agy` |

It only runs the program you installed, on your own plan, and never touches your account or keys. For a theme the agent gets the title, artist, lyrics, times and cover of that one song. It may search the web and read pages, and can do nothing else: no commands, no files. Without one, the players, the examples and other people's themes still work.

## Themes for songs

[docs/SONGS.md](docs/SONGS.md) is the format: a folder with a `threert.json` for each song, and one more over them for an album or a playlist. [docs/SETTINGS.md](docs/SETTINGS.md) is the settings file.

## The web page

`web/` is an introduction: the players, a few themes, and the way to the app. It cannot read your songs or make themes.

## Development

The app consists of three parts. The windows and everything that touches the Mac are Swift. What the player does (the list, which theme a song gets, what is made) is TypeScript without a page, and runs in the tests as it does in the app. The thing on the desktop is a three.js page, drawn on Metal by [ThreeRT](https://github.com/meshy-dev/ThreeRT) with its kit for desktop widgets. That page runs the themes, and has no network, no files and no way to the rest.

You need Node 24, Xcode 16 or newer, and [Rust](https://rustup.rs).

```sh
git clone --recurse-submodules https://github.com/doodlewind/ThreeTunes && cd ThreeTunes
npm install
npm run app                   # builds .build/ThreeTunes.app and opens it
npm run app -- --quick        # again, in a few seconds
npm test && npm run check
npm run try                   # the built app, used by script, with pictures of its windows
```

Themes and players can be looked at in Chrome:

```sh
npm run shots -- gunjou --each --dpr 2    # pictures of a theme on a light and a dark desktop
node tools/players.ts quiet --each        # pictures of a player in the states it has to look right in
node tools/theme.ts                       # for authors: new, poster, recording, which, check
npm run web -- --serve 8788               # the web page
```

| Folder | |
|---|---|
| `themes/`, `players/` | the examples and the players, in the format of [docs/SONGS.md](docs/SONGS.md) |
| `songs/`, `schema/`, `threert.host.json` | that format: reading and checking it, matching, tags, hashes, fingerprints |
| `core/` | what the player does: library, list, settings, collections, making |
| `macos/App/` | the Mac app in Swift: windows, sound, files, the three agents |
| `page/` | the page on the desktop |
| `stage/` | draws themes and players: their tools (`kit.ts`), light, type, sound analysis, timing |
| `make/` | how an agent makes a theme: facts, research on the web, trial, pictures, criticism, repair |
| `assets/guide.md`, `assets/players.md` | the manuals for writing a theme and a player; the agent gets the first |
| `tools/icon.ts` | draws the app's icon, with Blender |
| `tools/macos.ts` | builds the app; `--release` signs and notarizes it and makes the disk image (`SIGN_IDENTITY`, `NOTARY_PROFILE`) |
| `engine/` | ThreeRT, as a submodule |
| `web/` | the web page |

There are no recordings, lyrics or covers of any song in this repository. The players and the pictures in the themes are original. ThreeTunes has no connection with the songs' authors or with Anthropic, OpenAI, Google or Apple.

## License

[MIT](LICENSE), the example themes and players included. The font subsets of the web page are under the [SIL Open Font License](web/fonts/OFL.txt). `engine/` is ThreeRT, with licences of its own.
