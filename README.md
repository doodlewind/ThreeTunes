# Orgel

[中文](README.zh.md)

A player made for one song, and for nothing else.

Pick a song you love. Orgel has your own Claude Code, on your own plan, write a player theme for it. The player has no window; it stands on your desktop: an easel, a lantern, a pane of frosted glass. As the song goes on, so does the thing it is making.

![](docs/poster.jpg)

## Using it

You need a Mac and the [ThreeRT](https://threert.app) client. Open `github.com/doodlewind/orgel` in it.

1. Choose a song, from any of these:
   - a file on your computer: MP3, M4A, FLAC or WAV; an `.lrc` with the same name comes along;
   - songs in the Music app that are downloaded to this Mac, including iTunes Store purchases;
   - what is playing in Spotify or Music. The sound stays there, and Orgel only follows the time.
2. Say what it should look like, or leave that empty.
3. Wait a few minutes. Claude writes the code, runs it, looks at pictures of it and improves it, and you can watch. A finished theme is a few plain files in `~/Library/Application Support` that you can open, change or delete.

Six example themes are included. They play Orgel's own tune and words; put your own song in and its words and times fit your recording.

Making a theme needs [Claude Code](https://claude.com/claude-code), installed and signed in on this Mac. Orgel only runs the program you installed, and never touches your account or keys. Without it you can still play your own songs with the examples.

## Not in use for now

The translation and reading aids for Japanese lyrics belong to an earlier prototype and are not switched on in this version.

## The web page

`web/` is an introduction that shows a few themes and points to the client. It cannot read your songs or make themes.

## Development

```sh
npm install
npm run dev        # opens in Chrome; tools/dev-mac.ts stands in for the Mac's own services
npm test && npm run check
npm run shots -- gunjou --each --dpr 2    # pictures of a theme on a light and a dark desktop
npm run web -- --serve 8788               # the web page
```

| Folder | |
|---|---|
| `stage/` | draws the themes: the tools a theme gets (`kit.ts`), marks that stay (`marks.ts`), type, sound analysis, timing |
| `make/` | how Claude makes a theme: facts, trial, pictures, criticism, repair |
| `assets/guide.md` | the manual Claude gets, also the one for writing a theme by hand |
| `assets/themes/` | the examples, one JavaScript file each |
| `app/` | the interface in the client |
| `web/` | the web page |

To write a theme by hand, start with `assets/guide.md` and `assets/themes/gunjou.js`.

There are no recordings, lyrics or covers of any song in this repository, and the pictures in the examples are original. Orgel has no connection with the songs' authors, Anthropic, Spotify or Apple.

MIT
