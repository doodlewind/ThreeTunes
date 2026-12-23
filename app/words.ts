// What Orgel says. Chinese for people who read it, English for everyone else.
const zh = {
  other: "English",
  making: "做一只新的", add: "＋ 做一只新的", listen: "听", change: "改一改", back: "返回", cancel: "不做了", close: "关闭",
  example: "示例", mine: "我的", tuneNote: "现在放的是 Orgel 自带的曲子，歌词也是代替的。",
  bring: (t: string) => `放进我的《${t}》`, bringMine: "放进我自己的那首", shelf: "回架子", volume: "音量", pin: "置顶", pinned: "已置顶", ownSong: "你的歌", 
  whichSong: "哪一首歌？", whichNote: "一只盒子只为一首歌做。选一首你最近一直在听的。",
  file: "这台电脑里的文件", fileNote: "MP3、M4A、FLAC、WAV 都可以。选文件，或者直接拖到这张纸上。旁边有同名的 .lrc 会一起用。", pick: "选文件…", drop: "松手，就用它",
  library: "「音乐」App 里的歌", libraryNote: "买过、导入过、并且已经下载到这台 Mac 的歌。", look: "看看有哪些", looking: "在找…", search: "找歌名或歌手",
  libraryEmpty: "这台 Mac 上还没有下载好的歌。在 iTunes Store 买过的：打开「音乐」，菜单栏 账户 → 已购项目，点歌旁边的云朵下载，再回来就能看到。",
  live: "正在播放的歌", liveNote: "在 Spotify 或「音乐」里放一首，Orgel 会听见。声音还是从那边出来，Orgel 不会把它们弹到前面。", ask: "问问现在在放什么", nobody: "现在没有听到在放的歌。", use: "用这一首",
  locked: "有版权保护，不能在这里播放", reading: "在读这首歌…", hearing: "在听节拍和段落…",
  titleLabel: "歌名", artistLabel: "歌手", wish: "想要什么样的画面？", wishHint: "可以不写。写了就以你说的为准，比如：下雪的站台，副歌时列车进站",
  wordsTimed: (n: number) => `歌词 ${n} 行，带时间`, wordsPlain: (n: number) => `歌词 ${n} 行，没有时间，会按长度估计`, wordsNone: "没有找到歌词。可以把 .lrc 放在歌旁边再选一次，也可以就这样做。", wordsLooking: "在找歌词和封面…", 
  start: "开始做", quick: "快一点", quickNote: "约 3–5 分钟", fine: "细一点", fineNote: "约 8–15 分钟，额度多用一倍以上",
  quota: "用的是这台 Mac 上你自己的 Claude Code 额度。", quotaUsed: (p: number, d: string) => `这一周的额度用到了 ${p}%${d ? `，${d} 重置` : ""}`,
  ready: (n: string) => `这首歌有现成的盒子「${n}」`, useReady: "就用它", makeOwn: "还是做我自己的",
  thinking: "Claude 在听、在想画面…", writing: (n: number) => `在写 · ${n} 行`, trying: "试着放一遍…", fixing: "有地方跑不起来，在修…", lookingAt: (r: number, n: number) => `看截图，挑毛病 · 第 ${r}/${n} 遍`, 
  minutes: (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`,
  first: "第一版能放了，还在改", done: "做好了",
  noClaude: "这台 Mac 上没有找到 Claude Code。装好并登录之后再来：claude.com/claude-code", signedOut: "Claude Code 还没有登录。打开终端运行 claude，按提示登录，然后回来。",
  failed: "没有做成", again: "再试一次", stopped: "停下了",
  changeWhat: "想改什么？", changeHint: "比如：副歌再亮一点；字太小了；把雨换成雪", changeGo: "改",
  undo: "改回上一版", reveal: "在访达里看文件", remove: "移到废纸篓", removeSure: "真的移走？", 
  broke: "这个主题出错了。", repair: "让 Claude 修",
  follow: (a: string) => `跟着 ${a} 放`, elsewhere: (t: string) => `现在放的是《${t}》`, open: "打开它的盒子", makeFor: "给它做一只",
  onlyMac: "在 ThreeRT 的 Mac 客户端里，可以把你自己的歌做成盒子。", refused: "没有得到同意，所以只能看示例。重新打开 Orgel 会再问一次。",
  localGone: "这首歌的文件不在原来的位置了。", needsWatch: "这首歌要在 Spotify 或「音乐」里放。先在那边开始放，再回来。",
};
const en: typeof zh = {
  other: "中文",
  making: "Make a new one", add: "＋ Make a new one", listen: "Listen", change: "Change it", back: "Back", cancel: "Stop", close: "Close",
  example: "Example", mine: "Mine", tuneNote: "You hear Orgel's own tune, and stand-in words.",
  bring: (t) => `Put in my “${t}”`, bringMine: "Put in my own", shelf: "Shelf", volume: "Volume", pin: "Keep on top", pinned: "On top", ownSong: "Your song",
  whichSong: "Which song?", whichNote: "A box is made for one song. Take the one you keep playing.",
  file: "A file on this computer", fileNote: "MP3, M4A, FLAC or WAV. Choose it, or drop it on this sheet. An .lrc with the same name comes along.", pick: "Choose…", drop: "Let go to use it",
  library: "Songs in the Music app", libraryNote: "Bought or imported, and downloaded to this Mac.", look: "Show them", looking: "Looking…", search: "Title or artist",
  libraryEmpty: "No downloaded songs on this Mac yet. For what you bought in the iTunes Store: in Music, choose Account → Purchased, click the cloud next to a song, then come back.",
  live: "What is playing", liveNote: "Play something in Spotify or Music and Orgel hears of it. The sound stays there, and Orgel never brings them to the front.", ask: "Ask what is playing", nobody: "Nothing seems to be playing.", use: "Use this one",
  locked: "Protected; it cannot be played here", reading: "Reading the song…", hearing: "Listening for the beat and the parts…",
  titleLabel: "Title", artistLabel: "Artist", wish: "What should it look like?", wishHint: "You can leave this empty. What you write comes first, e.g. a platform in the snow; the train arrives in the chorus",
  wordsTimed: (n) => `${n} lines of lyrics, timed`, wordsPlain: (n) => `${n} lines of lyrics without times; they are estimated`, wordsNone: "No lyrics found. Put an .lrc beside the song and choose it again, or go on without.", wordsLooking: "Looking for lyrics and cover…",
  start: "Make it", quick: "Quicker", quickNote: "about 3–5 minutes", fine: "Finer", fineNote: "about 8–15 minutes, more than twice the quota",
  quota: "It uses your own Claude Code plan on this Mac.", quotaUsed: (p, d) => `${p}% of this week's plan is used${d ? `, resets ${d}` : ""}`,
  ready: (n) => `There is a box for this song: “${n}”`, useReady: "Use it", makeOwn: "Make my own",
  thinking: "Claude is listening and imagining…", writing: (n) => `Writing · ${n} lines`, trying: "Playing it through…", fixing: "Something does not run; fixing it…", lookingAt: (r, n) => `Looking at pictures of it · ${r}/${n}`,
  minutes: zh.minutes,
  first: "A first version plays; more to come", done: "Done",
  noClaude: "Claude Code is not on this Mac. Install it and sign in, then come back: claude.com/claude-code", signedOut: "Claude Code is not signed in. Run claude in Terminal, sign in there, then come back.",
  failed: "It did not work out", again: "Try again", stopped: "Stopped",
  changeWhat: "What should change?", changeHint: "e.g. a brighter chorus; larger words; snow in place of rain", changeGo: "Change",
  undo: "Back to the last version", reveal: "Show the files in the Finder", remove: "Move to the Trash", removeSure: "Really move it?",
  broke: "This theme stopped with an error.", repair: "Let Claude repair it",
  follow: (a) => `Follow ${a}`, elsewhere: (t) => `“${t}” is playing`, open: "Open its box", makeFor: "Make one for it",
  onlyMac: "In ThreeRT for Mac, you can turn your own song into a box.", refused: "Without your permission only the examples can be shown. Orgel asks again when you reopen it.",
  localGone: "This song's file is not where it was.", needsWatch: "This song plays in Spotify or Music. Start it there, then come back.",
};
type Tongue = "zh" | "en";
const kept = () => { try { return localStorage.getItem("language"); } catch { return null; } };
export let language: Tongue = (kept() as Tongue) ?? (/^zh|-CN$/i.test(navigator.language ?? "") ? "zh" : "en");
export let T = language === "zh" ? zh : en;
/** For Claude: the language the listener reads. */
export let readerLanguage = "";
const reader = () => (language === "zh" ? (/hant|tw|hk/i.test(navigator.language) ? "Chinese (Traditional)" : "Chinese (Simplified)") : "English");
readerLanguage = reader();
export function speak(l: Tongue) { language = l; T = l === "zh" ? zh : en; readerLanguage = reader(); try { localStorage.setItem("language", l); } catch { /* for this time only */ } }
