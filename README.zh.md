# Orgel

[English](README.md)

一个跟着歌变样子的桌面播放器。

平时它是一台二十年前那种带皮肤的经典播放器。放到某首有专属主题的歌，整个播放器就变成那首歌的样子：一座画架、一块天空、一条雨后的夜路。放到没有主题的歌，播放器会问你要不要做一个，由你 Mac 上已有的编程 agent 来做。

![](docs/poster.jpg)

## 怎么用

这是一个 Mac 应用，需要 Apple 芯片和 macOS 14 以上。现在还没有可下载的版本，可以[自己构建](#开发)。

**放歌。** 把文件拖到播放器上，或者点 “Add songs”。三种来源都可以：

- 电脑里的文件：MP3、M4A、FLAC、WAV，旁边有同名的 `.lrc` 会一起用；
- 音乐 App 里已经下载到本机的歌，iTunes Store 买的也算；
- 正在 Spotify 或音乐 App 里播放的歌。这时声音还从那边出来，Orgel 只跟着走。

**选播放器。** 自带三台：*Silver Quartet*、*Deep Lagoon*、*Hot Mercury*。每台都有列表、歌词、十段均衡器和可视化。

**自动换主题。** 自带十五个示例主题。放到对应的歌时，Orgel 自己换上它的主题，时间对着你的录音。下一首没有主题，就换回你选的播放器。

**做一个新的。** 放着没有主题的歌时，点 “Make one”。想要什么画面可以写一句，也可以不写。agent 先上网查这首歌：为什么而写、作者怎么说、歌词是什么意思。然后写代码，Orgel 跑一遍，agent 看截图再改，要 10 到 25 分钟，期间音乐照放。做好的主题是几个普通文件，可以打开、改、删（菜单 File → Show My Themes in the Finder）。

制作主题需要本机装好并登录下面三个里的一个。只支持这三个：

| | |
|---|---|
| [Claude Code](https://claude.com/claude-code) | `claude` |
| [Codex](https://openai.com/codex) | `codex` |
| [Antigravity](https://antigravity.google) | `agy` |

Orgel 只运行你自己安装的程序，用你自己的订阅，不接触你的账号和密钥。做主题时，agent 会拿到这一首歌的歌名、歌手、歌词、时间和封面。它只能上网搜索和读网页，不能运行命令，也碰不到文件。一个都没有时，播放器和示例主题照常能用。

## 网页版

`web/` 是介绍页，展示播放器和几个主题，引导下载应用。它不能读你的歌，也不能做新主题。

## 开发

应用本身是一个 three.js 页面，但不需要浏览器：[ThreeRT](https://github.com/meshy-dev/ThreeRT) 用 Metal 原生画出来，外面一层很薄的 Swift 外壳负责无边框窗口和读取 Mac 上的东西。目录结构沿用 ThreeRT 的[应用模板](https://github.com/threert/native-app-template)。

需要 Node 24、Xcode 16 以上、[Rust](https://rustup.rs) 和 `brew install xcodegen`。

```sh
git submodule update --init   # engine/：没有改动过的 ThreeRT
npm install
npm run app                   # 构建 .build/Orgel.app 并打开
npm run try                   # 用脚本点一遍真正的应用窗口，并拍照
```

大部分改动可以直接在 Chrome 里做：

```sh
npm run dev        # Mac 的本机能力由 tools/dev-mac.ts 代替
npm test && npm run check
node tools/app.ts                         # 在 Chrome 里把整个应用走一遍并拍照
npm run shots -- gunjou --each --dpr 2    # 给主题拍照：亮、暗两种桌面
node tools/players.ts quiet --each        # 给播放器拍照：各种必须好看的状态
npm run web -- --serve 8788               # 网页版
```

| 目录 | |
|---|---|
| `stage/` | 画主题和播放器的部分：它们能用的工具（`kit.ts`）、会留下来的笔触（`marks.ts`）、文字、声音分析、对时，以及播放器知道的事（`deck.ts`） |
| `make/` | 让 agent 做主题的过程：给它资料，让它上网查，跑，拍照，挑毛病，再改 |
| `assets/guide.md` | 给 agent 的说明书，也是手写主题时的文档 |
| `assets/players.md` | 写一台播放器的文档 |
| `assets/themes/`、`assets/players/` | 示例主题和播放器，每个是一个 JavaScript 文件 |
| `app/` | 应用的页面：列表、声音、切换、制作 |
| `macos/App/` | Swift 外壳：窗口、页面、歌曲、Spotify 和音乐 App、三个 agent |
| `macos/page/host.ts` | 外壳提供给页面的接口 |
| `tools/macos.ts` | 构建应用；`--release` 签名、公证并生成磁盘映像（`SIGN_IDENTITY`、`NOTARY_PROFILE`） |
| `engine/` | ThreeRT 子模块 |
| `web/` | 网页版 |

想手写一个主题，从 `assets/guide.md` 和 `assets/themes/gunjou.js` 看起。

仓库里没有任何歌曲的录音、歌词和封面。播放器和主题里的画都是原创的。Orgel 与歌曲的作者，以及 Anthropic、OpenAI、Google、Spotify、Apple 都没有关系。

MIT
