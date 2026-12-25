# Themes for songs

A theme is a three.js scene made for one song: a folder with a `threert.json`. A repository can hold one theme, an album or a whole playlist. Anybody can add it to their player by its address, and each theme comes on by itself when its song plays.

The songs do not travel with it. Everybody brings their own MP3, FLAC or M4A files, and the player finds out which theme belongs to which.

```
songs-for-the-pier/
  threert.json            the playlist: what is in it, in which order
  harbour/
    threert.json          the theme: for which song, by what it is known
    theme.js              the scene
    times.json            when lines are sung and parts begin; no words
    poster.png            a picture of it on nothing
    song.print            a fingerprint of the recording
  last-train/
    …
```

It is a [ThreeRT](https://github.com/meshy-dev/ThreeRT) project with one section more. ThreeRT's own rules for projects, collections, hosts and capabilities are in its `docs/PROJECTS.md` and `docs/HOSTS.md`; this file only describes what the player adds. The player is the host `song-player`, described in [`threert.host.json`](../threert.host.json).

## A theme

```json
{
  "name": "Harbour",
  "description": "Hills carved from one plank of guitar wood; a walker crosses them.",
  "author": "Ada Vale",
  "license": "CC-BY-4.0",
  "entry": "theme.js",
  "poster": "poster.png",
  "hosts": ["song-player"],
  "requires": ["song.clock"],
  "enhances": ["song.words", "song.sound"],
  "song": {
    "format": 1,
    "title": "Paper Lighthouse",
    "artist": "Nora Vale",
    "also": { "titles": ["紙の灯台"], "artists": ["ノラ・ヴェイル"] },
    "isrc": ["QZABC2600001"],
    "duration": 245.3,
    "bpm": 92,
    "recordings": [
      { "name": "Album", "duration": 245.3, "audio": ["flac-md5:9c9a…", "sha256:d966…"], "print": "song.print" }
    ],
    "times": "times.json",
    "best": 201,
    "box": [33, 18, 914, 519],
    "colors": ["#ffe01a", "#0c0b08"]
  }
}
```

| `song` | |
|---|---|
| `format` | `1` |
| `title`, `artist`, `album` | as they stand on the record |
| `also` | other spellings: scripts, translations, the name of the singer in a film |
| `isrc` | the codes of its recordings, without hyphens |
| `duration`, `bpm` | of the recording the theme was made with |
| `recordings` | by what the player knows it, see [below](#which-theme-a-song-gets) |
| `times` | a file with `lines` (start and end of each sung line) and `parts` (`intro`, `verse`, `chorus`, `break`, `outro`, with their energy) |
| `best` | the second at which it looks best, for pictures of it |
| `box` | the part of the 960 × 540 stage that is solid: left, top, right, bottom |
| `colors` | up to six |

`theme.js` is a module with a default function; [`assets/guide.md`](../assets/guide.md) is its manual. It gets three.js and a kit, and nothing else: no network, no files, no other theme.

### What it can ask for

`requires` names what it does not work without, `enhances` what it uses when it is there. A player that lacks something required says so and does not start the theme.

| | |
|---|---|
| `song.clock` | the time in the song, its lines and its parts |
| `song.controls` | play, pause and seek, on the scene itself |
| `song.words` | the lyrics, with times for each letter where they are known |
| `song.sound` | loudness, bands and beats of the recording |
| `song.cover` | the cover |
| `song.light` | light that is traced through the scene |
| `song.deck` | the list, volume, equaliser: for players |
| `input.pointer` | where the pointer is |

### No words in it

Lyrics, covers and recordings belong to other people. `times.json` has times only, the words come from the listener's own files or from LRCLIB while the song plays, and a theme that has a line of the lyrics in its code is not shared by the player.

## An album or a playlist

```json
{
  "name": "Songs for the Pier",
  "description": "For walking home.",
  "author": "Ada Vale",
  "license": "CC-BY-4.0",
  "contents": ["harbour", "last-train", "github:somebody/their-themes/snow@v2"],
  "playlist": {
    "format": 1,
    "kind": "playlist",
    "tracks": [
      { "title": "Paper Lighthouse", "artist": "Nora Vale", "theme": "harbour" },
      { "title": "Night Bus", "artist": "The Late Ferry" },
      { "title": "Snow", "artist": "Ada Vale", "theme": "github:somebody/their-themes/snow@v2" }
    ]
  }
}
```

`contents` lists the themes: folders of this repository, or themes in other repositories as `github:owner/repo/path@version`. So a playlist can be put together from themes that other people made, without copying them.

`playlist` is optional. `kind` is `album` (with one `artist` for all of it) or `playlist`. `tracks` is the order to play in, and may name songs that have no theme yet. The player shows which of them are in the listener's library.

A repository with a single theme needs no list: its `threert.json` is the theme's.

## Which theme a song gets

The player asks in this order, and the first answer counts.

1. **The listener's choice for this song.** Made in the library, kept in [`settings.json`](SETTINGS.md).
2. **The listener's rules**, from the top: when title, artist, album, file name or folder is or contains something, use this theme, this player, or no theme.
3. **The same file.** The hash of its sound is among `recordings[].audio`. Tags do not matter: they are not part of what is hashed.
   - `flac-md5:…` is the checksum of the samples that every FLAC file carries.
   - `sha256:…` is taken over the sound of an MP3, M4A, WAV or AIFF file, without its tags.
4. **The same recording**, by its fingerprint (`recordings[].print`), whatever format and quality the file has, or by its ISRC. A fingerprint also tells by how much the beginning differs, and the theme is moved by that much.
5. **The same song**, by title and artist. Case, width, punctuation and additions such as “(Live)” do not matter, and `also` has the other spellings. When the recording is longer or shorter than the theme's, the theme is bent to its lines.

When several themes fit equally well, the listener's own come first, then the collections in the order of the sidebar, then the examples. Steps 3 to 5 can be switched off, or only 5.

## Making one

In the player, press “Make one”. The theme is kept in `~/Library/Application Support/<the player>/My Themes/`, which is itself a collection of this format, with hash, fingerprint and times already in place. **Share…** writes chosen themes into a new folder with a playlist, a licence and a README: push it to GitHub, and its address is all that others need.

By hand, in this repository:

```sh
node tools/theme.ts new harbour --sound "Paper Lighthouse.flac"   # threert.json, times.json and song.print beside your theme.js
node tools/theme.ts poster harbour                                # draws poster.png and measures the box
node tools/theme.ts recording ~/Music/Pier                        # adds hashes, ISRC and fingerprints of these files to the themes of their songs
node tools/theme.ts which ~/Music/Pier                            # which theme each file would get, and why
node tools/theme.ts check                                         # is everything in order?
```

While you work on it, add the folder on your Mac in the player (Add Themes → From a Folder on This Mac): it is read again whenever the app comes to the front.

## Adding somebody's

**Add Themes → From GitHub** takes `owner/repo`, an address copied from the browser, or `github:owner/repo/folder@version`. The player loads the files of one commit, checks each theme, and names what it had to leave out. When there is a newer version, a dot appears beside the collection; nothing changes until you ask for it.

To try it, add `github.com/doodlewind/ThreeTunes/tree/main/samples/music-box`: one theme that does not come with the player, for a song of our own.

Themes are programs by strangers, so they are kept in a small room: the page they run in has no network, no files, no songs, and no way to the rest of the app. It is told the time, the words and the loudness, and can answer with play, pause and seek. A theme that fails or brings the app down is put aside, and the player takes over.

## A player

A player shows every song that has no theme. It is a folder of the same kind with a `player` section in place of `song`, and usually requires `song.deck`. Its manual is [`assets/players.md`](../assets/players.md).

```json
{ "name": "Silver Quartet", "entry": "theme.js", "hosts": ["song-player"], "requires": ["song.clock", "song.deck"], "player": { "format": 1, "best": 15, "box": [94, 30, 866, 509] } }
```
