<img src="web/art/icon.png" width="112" alt="">

# ThreeTunes

[English](README.md)

**唱片有两面，这是第三面。** ThreeTunes 是一个跟着歌变样子的桌面播放器，画面用 three.js 画成。

平时它是一台二十年前那种带皮肤的经典播放器。放到某首有专属主题的歌，整个播放器就变成那首歌的样子：一座画架、一块天空、一条雨后的夜路。放到没有主题的歌，播放器会问你要不要做一个，由你 Mac 上已有的编程 agent 来做。

![](docs/poster.jpg)

## 怎么用

这是一个 Mac 应用，需要 Apple 芯片和 macOS 14 以上。现在还没有可下载的版本，可以[自己构建](#开发)。

**先随便看看。** 一首歌都没有时，它放自己的一首小曲子。按 Next，会依次走一遍十五个示例主题。

**歌由你自己准备。** MP3、FLAC、M4A、WAV 等文件都行：拖到播放器上，或者指定一个文件夹，每次启动会自动看里面有没有新歌。文件留在原处不动，旁边有同名的 `.lrc` 会一起用。应用不附带任何录音。

**选播放器。** 自带三台：*Silver Quartet*、*Deep Lagoon*、*Hot Mercury*。每台都有列表、歌词、十段均衡器和可视化。

**自动换主题。** 自带十五个示例主题。放到对应的歌时，主题会自己换上，时间对着你的录音。下一首没有主题，就换回你选的播放器。播放器靠声音本身、ISRC 或者歌名加歌手认歌；设置里可以自己加规则，也可以给某一首歌单独指定主题（[匹配顺序](docs/SONGS.md#which-theme-a-song-gets)）。

**用别人做的主题。** 一个 GitHub 仓库可以放一首歌的主题，也可以放一张专辑，或者某个人喜欢的播放列表。填仓库地址就能加进来：主题由仓库提供，歌你自己带。

**做一个新的。** 放着没有主题的歌时，点 “Make one”。想要什么画面可以写一句，也可以不写。agent 先上网查这首歌：为什么而写、作者怎么说、歌词是什么意思。然后写代码，播放器跑一遍，agent 看截图再改，要 10 到 25 分钟，期间音乐照放。做好的主题是一个小文件夹，可以打开、改、分享。

制作主题需要本机装好并登录下面三个里的一个。只支持这三个：

| | |
|---|---|
| [Claude Code](https://claude.com/claude-code) | `claude` |
| [Codex](https://openai.com/codex) | `codex` |
| [Antigravity](https://antigravity.google) | `agy` |

应用只运行你自己安装的程序，用你自己的订阅，不接触你的账号和密钥。做主题时，agent 会拿到这一首歌的歌名、歌手、歌词、时间和封面。它只能上网搜索和读网页，不能运行命令，也碰不到文件。一个都没有时，播放器、示例主题和别人的主题照常能用。

## 歌曲主题的格式

[docs/SONGS.md](docs/SONGS.md) 是格式说明：每首歌一个文件夹，里面有 `threert.json`；专辑或播放列表再在上面加一个。[docs/SETTINGS.md](docs/SETTINGS.md) 是设置文件的说明。

## 网页版

`web/` 是介绍页，展示播放器和几个主题，引导下载应用。它不能读你的歌，也不能做新主题。

## 开发

应用分三部分。窗口和所有碰到 Mac 本机的事是 Swift。播放器的逻辑（列表、哪首歌用哪个主题、制作过程）是不带页面的 TypeScript，测试里和应用里跑的是同一份。桌面上的那个东西是一个 three.js 页面，由 [ThreeRT](https://github.com/meshy-dev/ThreeRT) 用 Metal 画出来，窗口用的是它的桌面控件套件。主题就在这个页面里运行，没有网络，读不到文件，也碰不到应用的其他部分。

需要 Node 24、Xcode 16 以上和 [Rust](https://rustup.rs)。

```sh
git clone --recurse-submodules https://github.com/doodlewind/ThreeTunes && cd ThreeTunes
npm install
npm run app                   # 构建 .build/ThreeTunes.app 并打开
npm run app -- --quick        # 再构建一次，只要几秒
npm test && npm run check
npm run try                   # 用脚本把真正的应用用一遍，并给窗口拍照
```

主题和播放器可以在 Chrome 里看：

```sh
npm run shots -- gunjou --each --dpr 2    # 给主题拍照：亮、暗两种桌面
node tools/players.ts quiet --each        # 给播放器拍照：几种容易出错的状态
node tools/theme.ts                       # 给主题作者：new、poster、recording、which、check
npm run web -- --serve 8788               # 网页
```

| 目录 | |
|---|---|
| `themes/`、`players/` | 示例主题和播放器，格式见 [docs/SONGS.md](docs/SONGS.md) |
| `songs/`、`schema/`、`threert.host.json` | 这套格式：读取和检查、匹配、标签、哈希、声音指纹 |
| `core/` | 播放器的逻辑：曲库、列表、设置、合集、制作 |
| `macos/App/` | Swift 写的 Mac 应用：窗口、声音、文件、三个 agent |
| `page/` | 桌面上的页面 |
| `stage/` | 画主题和播放器：工具（`kit.ts`）、光、文字、声音分析、时间 |
| `make/` | agent 怎样做一个主题：资料、上网调研、试跑、截图、挑毛病、修改 |
| `assets/guide.md`、`assets/players.md` | 写主题和写播放器的手册，agent 拿到的是第一本 |
| `tools/icon.ts` | 用 Blender 画应用图标 |
| `tools/macos.ts` | 构建应用；`--release` 会签名、公证并做成磁盘映像（`SIGN_IDENTITY`、`NOTARY_PROFILE`） |
| `engine/` | ThreeRT，作为子模块 |
| `web/` | 网页 |

仓库里没有任何歌曲的录音、歌词和封面。播放器和主题里的画都是原创的。ThreeTunes 与歌曲的作者，以及 Anthropic、OpenAI、Google、Apple 都没有关系。

## 许可

[MIT](LICENSE)，示例主题和播放器也在内。网页用的字体子集遵循 [SIL Open Font License](web/fonts/OFL.txt)。`engine/` 是 ThreeRT，许可见其自身仓库。
