<div align="center">
  <img src="docs/icon.png" alt="TinyPet" width="96" height="96" />
  <h1>TinyPet — 会陪你打字的 Mac 桌面宠物</h1>
  <p>
    <strong>以 ChatGPT 二次元人物形象制作的免费开源陪伴桌宠</strong><br />
    <sub>Rust + Tauri 2 · 安装包不到 10 MB · 打字内容不保存、不上传</sub>
  </p>
  <p>
    <img src="https://img.shields.io/badge/macOS-13%2B-818cf8?style=flat-square" alt="macOS 13+" />
    <img src="https://img.shields.io/badge/Apple%20%E8%8A%AF%E7%89%87%20%C2%B7%20Intel-38bdf8?style=flat-square" alt="Apple 芯片 · Intel" />
    <img src="https://img.shields.io/badge/%E4%BB%A3%E7%A0%81-MIT-22c55e?style=flat-square" alt="代码 MIT" />
    <img src="https://img.shields.io/badge/%E7%AB%8B%E7%BB%98-CC%20BY--NC--SA%204.0-f0468c?style=flat-square" alt="立绘 CC BY-NC-SA 4.0" />
  </p>
  <p>
    <a href="../../releases/latest"><strong>📥&nbsp;下载</strong></a> ·
    <a href="#features"><strong>✨&nbsp;能做什么</strong></a> ·
    <a href="#privacy"><strong>🔒&nbsp;隐私</strong></a> ·
    <a href="#dev"><strong>🛠&nbsp;自己构建</strong></a> ·
    <a href="#license"><strong>📄&nbsp;许可</strong></a>
  </p>
</div>

你好，TinyPet 是我以 ChatGPT 的二次元拟人形象为基础，借鉴 [KuroCat](https://github.com/qianyiai/KuroCat) 中大肥鱼的打字和键鼠互动实现的 Mac 桌面宠物。我为她添加了更多表情和交互细节，也加入了一些简单的小功能（⇧ + 左键点她，进入菜单界面）。

希望你能喜欢！愿她陪你敲下的每一个字都顺顺利利，累了就停下来摸摸她的头，歇一会儿。祝你天天开心～

**TinyPet** is a free desktop pet for macOS. She types along with you, covers her eyes while you enter a password, reacts to ⌘C / ⌘V, and opens a little phone full of handy tools. Built with Rust + Tauri 2. The interface is in Chinese. Code is MIT; the character art is CC BY-NC-SA 4.0 (non-commercial).

## 🎬 演示

<img src="docs/typing.webp" alt="她跟着你打字：开心、大笑、冒汗、有点累，最后趴下" width="100%" />

<p align="center"><sub>为了好看，动图里每个阶段缩短了；实际要连续飞快地打 15 秒左右，她才会趴下。</sub><br /><a href="../../releases/latest">更多功能的宣传片（1080p，有声音）在最新版的附件里 →</a></p>

<a id="features"></a>

## ✨ 能做什么

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/typing.jpg" alt="她跟着你打字" /><br /><strong>⌨️ 跟着你打字</strong><br />你敲哪个键，她就敲哪个键。打得越快她越开心，一直飞快地打，她会冒汗、累趴。键盘有 42 / 49 / 61 / 68 / 87 / 108 键六种，可以朝向你或朝向她。</td>
    <td width="50%" valign="top"><img src="docs/shortcuts.jpg" alt="快捷键小动作" /><br /><strong>✂️ 快捷键有小动作</strong><br />⌘C 蹦出小文件夹，⌘V 弹出一张纸，⌘X 剪开，⌘S 盖个勾。半秒就结束，不打断你。</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/clean.jpg" alt="清理桌面截图" /><br /><strong>🧹 一键清理桌面截图</strong><br />她用尾巴一拍删除键，截图全部移到废纸篓，可以撤销。只动系统自动命名的截图，你改过名的不碰。</td>
    <td width="50%" valign="top"><strong>🙈 输密码时捂住眼睛</strong><br />系统进入安全输入时，她会捂眼，也不再跟着敲。<br /><br /><strong>👋 有脾气的小互动</strong><br />摸头开心，点身子害羞，左右摇她会晕，甩到屏幕边会撞出包。你一巴掌拍在键盘上，她也跟着砸。<br /><br /><strong>😴 会犯困，也会躲起来</strong><br />30 秒不动打瞌睡，90 秒睡着。玩游戏、全屏看视频时自动安静。</td>
  </tr>
</table>

### 📱 翻开她的手机

按住 **⇧ 点她** 打开，再来一次收起。

| 主页 | 倒数日 | 手帐 |
| :---: | :---: | :---: |
| <img src="docs/phone-home.jpg" alt="手机主页" width="240" /> | <img src="docs/phone-days.jpg" alt="倒数日" width="240" /> | <img src="docs/phone-diary.jpg" alt="手帐" width="240" /> |

<sub>图里都是示例数据。</sub>

- **搜索框**：打开应用、找文件、算算式、设提醒（「10分钟后提醒我喝水」）
- **全屏截图、新建终端、清理截图**
- **小表情**：点一下就复制成透明背景的图片
- **电子签名**：手写，生成透明背景的 PNG
- **倒数日**：可以重复、换背景，自动列出纪念日
- **手帐**：她每天记一页，你敲了多少键、什么时候最忙
- **剪贴板**：最近三条文字，密码管理器的内容不记
- **这台电脑**：CPU、内存、磁盘，点开看谁最占资源
- **把文件拖给她**：转格式、压缩、缩小图片、复制路径
- **插线显示 iPhone 画面**：只能看，不保存
- **Codex**（可选）：装了 ChatGPT 桌面版并登录后，可以看额度、把文件交给它、和 G娘聊天

<a id="download"></a>

## 📥 下载安装

到 [**Releases**](../../releases/latest) 下载，需要 macOS 13 或更高版本。

| 你的 Mac | 文件 |
| --- | --- |
| Apple 芯片（M1 及以后） | `TinyPet-版本号-mac-arm64.dmg` |
| Intel | `TinyPet-版本号-mac-x64.dmg` |

1. 双击 `.dmg`，把 TinyPet 拖进「应用程序」。
2. 第一次打开，系统会提示无法验证，因为这个应用没有苹果的付费开发者签名。到「系统设置 → 隐私与安全性」点「仍要打开」，只需要一次。
3. 想让她跟着打字，在「隐私与安全性 → 辅助功能」里允许 TinyPet。

更新、权限和卸载见 [安装说明](docs/安装说明.md)。Intel 版只检查过架构和签名，还没有在真机上跑过，遇到问题欢迎提 Issue。

### 常用操作

| 操作 | 结果 |
| --- | --- |
| ⇧ + 点她 | 打开 / 收起手机 |
| ⇧ + 右键点她 | 安静 / 回来 |
| 点头 / 点身子 / 点她的键盘 | 开心 / 害羞 / 敲那个键 |
| 按住拖动 | 搬家；贴到屏幕左右边，她会探头 |
| ⌥⇧Space | 和 G娘说话（需要 Codex） |
| 右键点她 | 菜单，退出也在里面 |

前两个快捷键可以在手机的「设置」里改。

<a id="privacy"></a>

## 🔒 隐私

- **打字内容不保存、不上传。** 按键只用来决定她敲哪个键；手帐只记次数和时间。
- **输密码时**，只知道「有键按下」，不知道是哪个。
- **⌘C / ⌘X 的小动作**只看剪贴板有没有变，不看内容。「最近三条文字」只在内存里，可以关掉。
- **手帐、倒数日、设置都在你自己的电脑里**，没有账号，没有统计。
- **会联网的只有这几处**：小表情的图片（emojirepo.org）、Codex 重置预测（codex-reset.com，可以关）、你主动用的 Codex 和网页搜索。

<a id="dev"></a>

## 🛠 自己构建

需要 macOS、Xcode Command Line Tools、Node 18+、Rust（stable），见 [Tauri 2 的准备说明](https://v2.tauri.app/start/prerequisites/)。

```bash
npm install
npm run tauri dev            # 开发模式
npm run package -- arm64     # 打包到 release/，Intel 用 x64，不写就两个都打
```

只想看界面：`npm run dev`，然后用浏览器打开 `http://localhost:1420/menu.html`（手机，用示例数据）或 `/wardrobe.html`（她的全部表情和动作）。

如果链接时报 `tapi error: malformed file`，把 `SDKROOT` 指向旧一点的 macOS SDK。

<details>
<summary><b>代码结构</b></summary>

```
src/main.ts               桌宠窗口：输入、拖动、点击、位置
src/pet/xiaohei.js        角色渲染器，整个角色都在这里；改完跑 node scripts/check-names.mjs
src/pet/mind.ts           她的状态和反应
src/menu.ts、src/phone.ts  手机和里面的各个页面
src/setup.ts、src/acts.ts  「设置」和「表情」两页
src/chat.ts、src/agents/   聊天框和 Codex 适配器（types.ts 是通用接口）
src-tauri/src/            窗口、输入、截图、格式转换等系统功能
scripts/package.sh        打包
promo/                    宣传片的源码：画面和声音都由代码生成
```

</details>

欢迎提 Issue 和 PR。

<a id="license"></a>

## 📄 许可与致谢

- **代码**：[MIT](LICENSE)。
- **G娘立绘**：来自 [CrossPet](https://github.com/lokicorvus/crosspet)，角色设计「御姐白龙」ZipZipPipe，[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)，**不可商用**，改动后要用同样的许可。
- **桌宠外壳**源自 [KuroCat](https://github.com/qianyiai/KuroCat)（MIT），很多动作设计也参考了它，感谢。
- 其他素材和依赖见 [NOTICE.md](NOTICE.md)。

TinyPet 是爱好者项目，与 OpenAI、Apple 没有关系。
