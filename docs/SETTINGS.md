# Settings

Everything that is chosen in the app is in one file, `~/Library/Application Support/<the player>/settings.json` (Settings → General → Show settings.json). It can be edited by hand while the app is open; the app reads it again when it comes to the front. What it cannot read it names in the settings window and leaves as it is in the file, as well as fields it does not know.

```json
{
  "player": "quiet",
  "library": { "folders": ["~/Music/FLAC"] },
  "lyrics": { "online": true },
  "matching": {
    "automatic": "any",
    "rules": [
      { "when": { "artist": { "is": "Nora Vale" }, "title": { "contains": "lighthouse" } }, "use": "github:ada/songs-for-the-pier/harbour" },
      { "when": { "folder": { "contains": "/Podcasts" } }, "use": "player" },
      { "when": { "album": { "is": "Sheets" } }, "use": "player:lagoon", "off": true }
    ],
    "songs": { "14vf7ys1y10vp4": "mine/paper-lighthouse" }
  },
  "collections": [
    { "from": "github:ada/songs-for-the-pier" },
    { "from": "/Users/me/code/my-themes" },
    { "from": "github:somebody/loud@v3", "off": true }
  ],
  "making": { "agent": "claude", "careful": false }
}
```

| | |
|---|---|
| `player` | the player for songs without a theme: `quiet`, `lagoon`, `mercury` |
| `library.folders` | looked through at every start, and whenever the app comes to the front |
| `lyrics.online` | asks LRCLIB and the iTunes catalogue, with title and artist, for words and covers that the files do not have |
| `matching.automatic` | `any`: a theme for the song, whichever recording. `same`: only for the very same recording (hash, fingerprint, ISRC). `off`: only by rules and by choice |
| `matching.rules` | asked from the top. `when`: `title`, `artist`, `album`, `file` (the file's name) and `folder`, each with `is` or `contains`; all of them must hold. `off` keeps a rule without using it |
| `matching.songs` | what was chosen for one song in the library |
| `collections` | where themes come from. The first is asked first |
| `making.agent` | `claude`, `codex` or `agy`; empty: the first one that is ready |
| `making.careful` | looks at the theme more often before it is done |

What a rule or a choice can use:

| `use` | |
|---|---|
| `mine/<folder>` | a theme made here |
| `examples/<name>` | an example |
| `github:<owner>/<repo>/<folder>` | a theme of a collection that was added |
| `/<path>/<folder>` | a theme of a folder on this Mac |
| `player` | no theme: the player chosen above |
| `player:<name>` | no theme, in this player |

[How a song and a theme find each other](SONGS.md#which-theme-a-song-gets) has the whole order.

The other files in the folder are the app's own: `songs.json` (the library), `queue.json`, `known/` (words, covers, and what was heard in each recording), `My Themes/` and `Collections/`.
