// What the web page says.
const zh = {
  other: "English", title: "Orgel · 一首歌，一只八音盒",
  tag: "一首歌，一只八音盒", get: "下载 ThreeRT", sound: "打开声音", mute: "关掉声音", yours: "你的歌",
  hint: "拖动纸带，或按 ← →", own: "这里的每一只都由 Claude 照着一首歌写成，画面、歌词和声音都不来自原曲：字是代替的，曲子是 Orgel 自己的。",
  yoursName: "下一只，放你的歌", yoursNote: "选一首你最近一直在听的歌。Orgel 听它的节拍和段落，Claude 替它想一样东西，再把它写出来，放在你的桌面上。",
  getLong: "下载 ThreeRT，在里面打开 Orgel", have: "已经装好了，直接打开", mac: "目前只有 Mac 版能做新的。",
  noGpu: "这个浏览器没有 WebGPU，所以这里是静止的图。用新版 Chrome、Edge 或 Safari 能看到它们动起来。",
  h1: "它没有窗口", p1: "每一只都直接立在桌面上，壁纸和你在用的窗口就在它后面。空的地方点得穿，拿住它就能挪走，四种大小，可以一直在最上面，也可以让别的窗口盖住它。",
  h2: "做一只", steps: [
    ["给它一首歌", "电脑里的 MP3、M4A、FLAC、WAV，「音乐」App 里买过的歌，或者 Spotify 正在放的那首。"],
    ["说一句你想看见什么", "也可以不说。说了就以你的为准，比如：下雪的站台，副歌时列车进站。"],
    ["Claude 写，Orgel 试", "先写出能放的第一版，再看着自己的截图挑毛病。大约 3 到 15 分钟，写的时候可以先听着。"],
    ["继续改", "做好以后随时说一句：副歌再亮一点，字大一些，把雨换成雪。"],
  ] as [string, string][],
  h3: "需要什么", needs: [
    ["一台 Mac", "macOS 版的 ThreeRT 客户端，免费。"],
    ["你自己的 Claude Code", "已经装好、登录过。Orgel 用你自己的订阅额度，不经过我们，也没有我们的服务器。只听示例不需要它。"],
    ["一首歌", "不需要 Spotify。文件就够了。"],
  ] as [string, string][],
  h4: "什么会离开你的电脑", leaves: [
    ["声音", "不会。节拍和段落在本机算。"],
    ["歌名和歌手", "发给 LRCLIB 和 iTunes 查歌词和封面。"],
    ["歌词、时间、封面、你写的那句话", "通过你自己的 Claude Code 发给 Claude，用来写主题。"],
    ["做好的主题", "留在你的电脑上，是一个可以打开看的 .js 文件。"],
  ] as [string, string][],
  foot: "Orgel 是个人做的开源小应用，和这些歌的作者、唱片公司以及 Anthropic 都没有关系。示例里的画面是为 Orgel 重新画的。", source: "源代码",
};
const en: typeof zh = {
  other: "中文", title: "Orgel: one song, one music box",
  tag: "One song, one music box", get: "Get ThreeRT", sound: "Sound on", mute: "Sound off", yours: "Your song",
  hint: "Drag the paper, or press ← →", own: "Claude wrote each of these for one song. Pictures, words and sound are not from the recordings: the words are stand-ins, and the tune is Orgel's own.",
  yoursName: "The next one plays yours", yoursNote: "Take the song you keep playing. Orgel listens for its beat and its parts, Claude thinks of a thing that could belong to no other song, writes it, and puts it on your desktop.",
  getLong: "Get ThreeRT and open Orgel in it", have: "I have it, open Orgel", mac: "New ones can only be made on a Mac for now.",
  noGpu: "This browser has no WebGPU, so these are still pictures. They move in a recent Chrome, Edge or Safari.",
  h1: "It has no window", p1: "Each one stands on the desktop itself, with your wallpaper and your work behind it. Clicks go through where it is empty. Hold it to move it. It comes in four sizes, and stays on top or lets other windows cover it.",
  h2: "Making one", steps: [
    ["Give it a song", "An MP3, M4A, FLAC or WAV, something you bought in the Music app, or what Spotify is playing now."],
    ["Say what you would like to see", "Or say nothing. What you write comes first: a platform in the snow, and the train arrives in the chorus."],
    ["Claude writes, Orgel tries it", "A first version plays soon. Then Claude looks at pictures of it and finds fault. It takes 3 to 15 minutes, and you can listen meanwhile."],
    ["Keep changing it", "Later, one line is enough: a brighter chorus, larger words, snow in place of rain."],
  ],
  h3: "What you need", needs: [
    ["A Mac", "With the ThreeRT client, which is free."],
    ["Your own Claude Code", "Installed and signed in. Orgel uses your own plan; nothing goes through us, and we run no server. You do not need it to play the examples."],
    ["A song", "No Spotify needed. A file will do."],
  ],
  h4: "What leaves your computer", leaves: [
    ["The sound", "Never. Beat and parts are worked out on your Mac."],
    ["Title and artist", "Go to LRCLIB and iTunes, to look for lyrics and the cover."],
    ["Lyrics, times, the cover and your line", "Go to Claude through your own Claude Code, to write the theme."],
    ["The finished theme", "Stays with you, as a .js file you can open and read."],
  ],
  foot: "Orgel is a small open-source app made by one person. It has no ties to the artists, their labels or Anthropic. The pictures in the examples were drawn anew for Orgel.", source: "Source",
};
export const words = { zh, en };
export type Tongue = keyof typeof words;
