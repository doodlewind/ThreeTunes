# Orgel

[中文](README.zh.md)

A music player for the desktop that changes with the song.

Most songs play in a classic skinned player, the kind people had twenty years ago. When a song comes on that has a theme of its own, the whole player turns into that theme: an easel, a slab of sky, a wet road at night. When a song has none, the player offers to have one made, by the coding agent that is already on your Mac.

![](docs/poster.jpg)

## Using it

It is an app for Macs with Apple silicon and macOS 14 or newer. There is no release to download yet; [build it](#development) from here.

**Play.** Drop files on the player, or press “Add songs”. Orgel plays

- files on your computer: MP3, M4A, FLAC or WAV; an `.lrc` with the same name comes along;
- songs in the Music app that are downloaded to this Mac, including iTunes Store purchases;
- what Spotify or Music is playing. The sound stays there, and Orgel only follows it.

**Choose a player.** Three come with it: *Silver Quartet*, *Deep Lagoon* and *Hot Mercury*. Each has a list, lyrics, a ten-band equaliser and a visualiser.

**Let the song choose.** Fifteen example themes are included. When one of their songs comes on, Orgel puts its theme on by itself, fitted to your recording. At the next song without a theme, your player is back.

**Have one made.** Press “Make one” under a song that has no theme. Say what it should look like, or leave that empty. The agent first reads up on the song on the web: what it was written for, what its makers said, what the words mean. It writes the code, Orgel runs it, the agent looks at pictures of it and improves it. That takes 10 to 25 minutes, and the music goes on meanwhile. A finished theme is a few plain files that you can open, change or delete (File → Show My Themes in the Finder).

Making themes needs one of these, installed and signed in on this Mac. Orgel works with these three and no others:

| | |
|---|---|
| [Claude Code](https://claude.com/claude-code) | `claude` |
| [Codex](https://openai.com/codex) | `codex` |
| [Antigravity](https://antigravity.google) | `agy` |

Orgel only runs the program you installed, on your own plan, and never touches your account or keys. For a theme the agent gets the title, artist, lyrics, times and cover of that one song. It may search the web and read pages, and can do nothing else: no commands, no files. Without one, the players and the examples still work.

## The web page

`web/` is an introduction: the players, a few themes, and the way to the app. It cannot read your songs or make themes.

## Development

The app is a three.js page that runs without a browser: [ThreeRT](https://github.com/meshy-dev/ThreeRT) draws it natively on Metal, and a small Swift shell gives it a window without a frame and what it needs of the Mac. The layout follows ThreeRT's [app template](https://github.com/threert/native-app-template).

You need Node 24, Xcode 16 or newer, [Rust](https://rustup.rs) and `brew install xcodegen`.

```sh
git submodule update --init   # engine/: ThreeRT, unchanged
npm install
npm run app                   # builds .build/Orgel.app and opens it
npm run try                   # the built app in its own window, by scripted clicks, with pictures
```

Most of it can be worked on in Chrome:

```sh
npm run dev        # tools/dev-mac.ts stands in for the Mac's own services
npm test && npm run check
node tools/app.ts                         # goes through the app in Chrome and takes pictures
npm run shots -- gunjou --each --dpr 2    # pictures of a theme on a light and a dark desktop
node tools/players.ts quiet --each        # pictures of a player in the states it has to look right in
npm run web -- --serve 8788               # the web page
```

| Folder | |
|---|---|
| `stage/` | draws themes and players: their tools (`kit.ts`), marks that stay (`marks.ts`), type, sound analysis, timing, and what a player knows (`deck.ts`) |
| `make/` | how an agent makes a theme: facts, research on the web, trial, pictures, criticism, repair |
| `assets/guide.md` | the manual the agent gets, also the one for writing a theme by hand |
| `assets/players.md` | the manual for writing a player |
| `assets/themes/`, `assets/players/` | the examples and the players, one JavaScript file each |
| `app/` | the page of the app: list, sound, switching, making |
| `macos/App/` | the shell in Swift: window, page, songs, Spotify and Music, the three agents |
| `macos/page/host.ts` | what the shell adds to the page |
| `tools/macos.ts` | builds the app; `--release` signs and notarizes it and makes the disk image (`SIGN_IDENTITY`, `NOTARY_PROFILE`) |
| `engine/` | ThreeRT, as a submodule |
| `web/` | the web page |

To write a theme by hand, start with `assets/guide.md` and `assets/themes/gunjou.js`.

There are no recordings, lyrics or covers of any song in this repository. The players and the pictures in the themes are original. Orgel has no connection with the songs' authors or with Anthropic, OpenAI, Google, Spotify or Apple.

MIT
