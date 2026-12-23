# Orgel

[English](README.en.md)

一首歌，一个只属于它的播放器。

选一首你喜欢的歌，Orgel 用你自己电脑上的 Claude Code（你个人订阅的额度）为它写一个播放器主题。播放器没有窗口，直接立在桌面上：一座画架、一盏灯笼、一扇结霜的玻璃。歌唱到哪里，它就做到哪里。

![](docs/poster.jpg)

## 怎么用

需要 Mac 和 [ThreeRT](https://threert.app) 客户端。在客户端里打开 `github.com/doodlewind/orgel`。

1. 选歌。三种来源都可以：
   - 电脑里的文件：MP3、M4A、FLAC、WAV，旁边有同名的 `.lrc` 会一起用；
   - 音乐 App 里已经下载到本机的歌（iTunes Store 买的也算）；
   - 正在 Spotify 或音乐 App 里播放的歌。这时声音还从那边出来，Orgel 只跟着时间走。
2. 想要什么画面可以写一句，也可以不写。
3. 等几分钟。Claude 写代码、自己跑一遍、看截图、修改，过程都能看到。做好的主题是 `~/Library/Application Support` 里的几个普通文件，可以打开、改、删。

自带六个示例主题。示例放的是 Orgel 自己的曲子和歌词，换成你自己的歌之后，歌词和时间会对上你的录音。

制作主题需要本机装好并登录 [Claude Code](https://claude.com/claude-code)。Orgel 只运行你自己安装的程序，不接触你的账号和密钥。没有它也能用示例主题听自己的歌。

## 暂时不使用的部分

日语歌词的翻译和注音是上一个原型的功能，这个版本里没有启用。

## 网页版

`web/` 是一个介绍页，只展示几个主题，用来引导下载客户端。它不能读你的歌，也不能做新主题。

## 开发

```sh
npm install
npm run dev        # 在 Chrome 里打开；Mac 的本机能力由 tools/dev-mac.ts 代替
npm test && npm run check
npm run shots -- gunjou --each --dpr 2    # 给主题拍照：亮、暗两种桌面
npm run web -- --serve 8788               # 网页版
```

| 目录 | |
|---|---|
| `stage/` | 画主题的部分：主题能用的工具（`kit.ts`）、会留下来的笔触（`marks.ts`）、文字、声音分析、对时 |
| `make/` | 让 Claude 做主题的过程：给它资料，跑，拍照，挑毛病，再改 |
| `assets/guide.md` | 给 Claude 的说明书，也是手写主题时的文档 |
| `assets/themes/` | 示例主题，每个是一个 JavaScript 文件 |
| `app/` | 客户端里的界面 |
| `web/` | 网页版 |

想手写一个主题，从 `assets/guide.md` 和 `assets/themes/gunjou.js` 看起。

仓库里没有任何歌曲的录音、歌词和封面。示例主题里的画都是另画的。Orgel 与歌曲的作者、Anthropic、Spotify、Apple 没有关系。

MIT
