// What the web page says.
export const T = {
  title: "ThreeTunes: a music player that changes with the song",
  h: "A music player that\nchanges with the song", p: "It looks like the players of twenty years ago, until a song comes on that has a theme of its own. Then the player becomes that theme. The coding agent on your Mac can make one for any song you love.",
  get: "Download for Mac", sound: "Sound on", mute: "Sound off", yours: "Your song", first: (n: string) => `This is “${n}”, one of three that come with it. Scroll, or press Next on it.`,
  nextOffer: "The next song has a theme of its own", nextGo: "Next", offer: "This song has no theme of its own yet", offerGo: "Make one",
  yoursName: "The next one is yours", yoursNote: "When a song has no theme yet, the player offers to have one made. ThreeTunes listens for the beat and the parts. Claude Code, Codex or Antigravity thinks of something that fits no other song, writes it, and improves it from pictures.",
  mac: "Free and open source. Apple silicon, macOS 14 or newer.",
  noGpu: "This browser has no WebGPU, so these are still pictures. They move in a recent Chrome, Edge or Safari.",
  h0: "The players", p0: "They play every song that has no theme of its own, with a list, lyrics, a ten-band equaliser and a visualiser. Choose the one you like.",
  h1: "No window", p1: "The player stands on the desktop itself, with your wallpaper and your work behind it, and clicks go through where it is empty. When the next song has a theme, the player changes on the spot.", before: "A song without a theme", after: (s: string) => `${s} comes on`,
  h2: "Making one", steps: [
    ["Play a song", "An MP3, FLAC, M4A or WAV of your own. Name a folder, and new songs in it come by themselves."],
    ["Say what you would like to see", "Or say nothing. What you write comes first: a platform in the snow, and the train arrives in the chorus."],
    ["The agent reads up on it, then writes", "It looks on the web for what the song was made for and what its makers said. Then it writes the player, looks at pictures of it and finds fault. It takes 10 to 25 minutes, and the music goes on meanwhile."],
    ["It is there from now on", "Whenever this song plays, its theme comes with it. One line changes it later: a brighter chorus, larger words, snow in place of rain."],
  ] as [string, string][],
  h5: "Passing them on", share: [
    ["One song, an album, a playlist", "A repository on GitHub holds as many themes as you like, in an order you choose. It can take in themes from somebody else's."],
    ["Open somebody's", "Give the player the address. The themes come to you, and you bring the songs: files of your own, whatever they are called. The player knows them by their sound."],
    ["Yours to decide", "Which theme a song gets is up to you: by itself, by rules you write, or chosen for one song."],
  ] as [string, string][],
  h3: "What you need", needs: [
    ["A Mac", "With Apple silicon and macOS 14 or newer."],
    ["Your songs", "As files. They stay where they are and never leave your Mac."],
    ["For new themes: a coding agent", "Claude Code, Codex or Antigravity, installed and signed in. ThreeTunes uses your own plan, with no server of ours in between. The players and the examples work without it."],
  ] as [string, string][],
  h4: "What leaves your computer", leaves: [
    ["The sound", "Never. Beat and parts are worked out on your Mac."],
    ["Title and artist", "Go to LRCLIB and iTunes, to look for lyrics and the cover."],
    ["Title, lyrics, times, the cover and your line", "Go to the maker of the agent you chose, through your own copy of it, and only when you have a theme made. The agent also searches the web for the song."],
    ["The finished theme", "Stays with you, as a small folder you can open and read, until you share it."],
  ] as [string, string][],
  own: "Pictures, words and sound on this page are not from the recordings: the pictures are original, the words are stand-ins, and the tune is ThreeTunes' own.",
  foot: "ThreeTunes is a small open-source app made by one person. It has no ties to the artists, their labels, or the makers of the agents and apps it works with.", made: "Made with ThreeRT", source: "Source",
};
