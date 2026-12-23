// What the web page says.
export const T = {
  title: "Orgel: a player for one song only",
  h: "A player made\nfor one song only", p: "Choose a song you love. Claude, on your own Mac, writes a player for it that stands on your desktop.",
  get: "Get ThreeRT", sound: "Sound on", mute: "Sound off", yours: "Your song", first: (n: string, s: string) => `This one is “${n}”, made for ${s}. Scroll to hear it out.`,
  yoursName: "The next one plays yours", yoursNote: "Take the song you keep playing. Orgel listens for its beat and its parts. Claude thinks of something that fits no other song, writes it, and improves it from pictures.",
  getLong: "Get ThreeRT and open Orgel in it", have: "I have it, open Orgel", mac: "New ones can only be made on a Mac for now.",
  noGpu: "This browser has no WebGPU, so these are still pictures. They move in a recent Chrome, Edge or Safari.",
  h1: "No window", p1: "The player stands on the desktop itself, with your wallpaper and your work behind it. Clicks go through where it is empty. Hold it to move it. It comes in four sizes, and stays on top or lets other windows cover it.",
  h2: "Making one", steps: [
    ["Give it a song", "An MP3, M4A, FLAC or WAV, something you bought in the Music app, or what Spotify is playing now."],
    ["Say what you would like to see", "Or say nothing. What you write comes first: a platform in the snow, and the train arrives in the chorus."],
    ["Claude writes, Orgel tries it", "A first version plays soon. Then Claude looks at pictures of it and finds fault. It takes 3 to 15 minutes, and you can listen meanwhile."],
    ["Keep changing it", "Later, one line is enough: a brighter chorus, larger words, snow in place of rain."],
  ] as [string, string][],
  h3: "What you need", needs: [
    ["A Mac", "With the ThreeRT client, which is free."],
    ["Your own Claude Code", "Installed and signed in. Orgel uses your own plan, with no server of ours in between. You do not need it for the example themes."],
    ["A song", "No Spotify needed. A file will do."],
  ] as [string, string][],
  h4: "What leaves your computer", leaves: [
    ["The sound", "Never. Beat and parts are worked out on your Mac."],
    ["Title and artist", "Go to LRCLIB and iTunes, to look for lyrics and the cover."],
    ["Lyrics, times, the cover and your line", "Go to Claude through your own Claude Code, to write the theme."],
    ["The finished theme", "Stays with you, as a .js file you can open and read."],
  ] as [string, string][],
  own: "Pictures, words and sound on this page are not from the recordings: the pictures are original, the words are stand-ins, and the tune is Orgel's own.",
  foot: "Orgel is a small open-source app made by one person. It has no ties to the artists, their labels or Anthropic.", source: "Source",
};
