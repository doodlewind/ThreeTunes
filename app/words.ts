// What the app says. Its name is threert.json's and stands nowhere else in the app.
import manifest from "../threert.json" with { type: "json" };

export const NAME = manifest.name;
export const T = {
  // the line in the player
  nothing: "Nothing to play yet", addSongs: "Add songs", ownTune: `This is ${NAME}'s own tune`,
  noTheme: "This song has no theme of its own yet", makeOne: "Make one",
  hasTheme: (n: string) => `“${n}” is made for this song`, putOn: "Put it on",
  noAgent: "A theme is made by Claude Code, Codex or Antigravity; none is on this Mac", signIn: (n: string) => `Sign in to ${n} to make a theme for this song`, how: "How",
  writing: (who: string, lines: number) => `${who} is writing it · ${lines} lines`, reading: (who: string) => `${who} is reading up on the song…`, imagining: (who: string) => `${who} is imagining it…`, searching: (q: string) => `Searching: ${q}`, opening: (site: string) => `Reading ${site}`, readAt: (sites: string) => `Read at ${sites}`, foundNothing: "Nothing was found on the web; the words have to do", trying: "Playing it through…", fixing: (who: string) => `${who} is repairing it…`,
  looking: (who: string, r: number, n: number) => `${who} is looking at pictures of it · ${r}/${n}`, forOther: (t: string, s: string) => `“${t}”: ${s}`, watch: "Watch", failed: "The theme did not work out", why: "Why",
  finished: (t: string) => `“${t}” has a theme of its own now`,
  exampleNote: `An example, with ${NAME}'s own tune and words`,
  // under a theme
  prev: "Previous", next: "Next", list: "List", themes: "Themes", classic: "Classic player", change: "Change it", volume: "Volume", pin: "Keep on top", pinned: "On top", close: "Close",
  // making
  makeFor: (t: string) => `A theme for “${t}”`, titleLabel: "Title", artistLabel: "Artist", wish: "What should it look like?", wishHint: "You can leave this empty. What you write comes first, e.g. a platform in the snow; the train arrives in the chorus",
  madeBy: "Made by", notHere: "not on this Mac", notSigned: "not signed in",
  quick: "Quicker", quickNote: "About 10 minutes", fine: "Finer", fineNote: "15–25 minutes, twice the quota",
  start: "Make it", quota: (n: string) => `It looks the song up on the web, on your own ${n} plan. The music goes on meanwhile.`, quotaUsed: (p: number, d: string) => `${p}% of this week's is used${d ? `, resets ${d}` : ""}.`,
  wordsTimed: (n: number) => `${n} lines of lyrics, timed`, wordsPlain: (n: number) => `${n} lines of lyrics, times estimated`, wordsNone: "No lyrics found; an .lrc beside the song would help", wordsLooking: "Looking for lyrics and cover…",
  needAgent: "A coding agent makes the themes", needNote: `${NAME} has no model of its own. It asks the one you already use, on your own plan. Install one of these and sign in, then look again.`, ready: "Ready", signInWith: (c: string) => `Sign in: type ${c} in Terminal`, lookAgain: "Look again",
  stop: "Stop", hide: "Go on listening", again: "Try again", minutes: (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`,
  changeWhat: "What should change?", changeHint: "e.g. a brighter chorus; larger words; snow in place of rain", changeGo: "Change it", undo: "Back to the last version",
  broke: "This theme stopped with an error.", repair: "Let it be repaired",
  // the room
  player: "Player", example: "Example", mine: "Mine", useThis: "Use this player", inUse: "This is your player", play: "Play", tryIt: `Try it with ${NAME}'s tune`, itsSong: `${NAME} puts it on when this song plays.`, playerNote: "Plays every song that has no theme of its own.",
  reveal: "Show the files in the Finder", remove: "Move to the Trash", removeSure: "Really move it?", back: "Back to the music",
  notInList: "This song is not in your list. Add it, or play it in Spotify or Music.",
  // songs
  songs: "Songs", yours: (n: number) => (n ? `Your list · ${n}` : "Your list"), empty: "Nothing yet. Drop songs here, or choose them at the right.", clear: "Clear",
  files: "Add files…", filesNote: "MP3, M4A, FLAC or WAV; an .lrc with the same name is read too.",
  library: "In the Music app", search: "Title or artist", looking2: "Looking…", all: "Add all", locked: "Protected; it cannot be played here",
  libraryEmpty: "No downloaded songs on this Mac. For what you bought: in Music, choose Account → Purchased, click the cloud next to a song, then look again.",
  follow: "Follow Spotify or Music", followNote: `The sound stays there. When nothing plays here, ${NAME} also follows by itself.`, following: (a: string) => `Following ${a}`, mineAgain: "Back to my list", nobody: "Nothing is playing in Spotify or Music.",
  drop: "Let go to play it", gone: "This song's file is not where it was.", cannot: "This file cannot be played here.",
};
