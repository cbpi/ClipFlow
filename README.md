# Video Transform

一个基于 `Electron + React + FFmpeg` 的本地视频处理桌面应用。

当前项目聚焦 3 个高频场景：

- 视频格式转换
- 多段视频拼接
- 音频替换

它不是重型剪辑软件，更像一个面向日常处理场景的轻量工作台：把视频拖进来，选好参数，直接开始处理。

## 功能概览

### 1. 视频格式转换

- 支持选择单个视频文件
- 支持导入 `mp4`、`mkv`、`mov`、`avi`、`webm`、`m4v`、`rm`、`rmvb` 等常见视频源文件
- 支持拖拽导入
- 支持输出为 `mp4`、`mov`、`mkv`、`webm`
- 支持配置视频编码与音频编码
- 提供常用转换预设
- 支持自定义输出路径

### 2. 视频拼接

- 支持多个视频按顺序拼接
- 支持拖拽追加素材
- 支持调整片段顺序
- 支持移除单个片段
- 拼接时会统一对齐分辨率、帧率和音频参数，再导出为一个新视频
- 支持输出编码选择

### 3. 音频替换

- 选择目标视频
- 选择替换音频
- 保留视频画面，仅替换音轨
- 当新音频短于视频时自动补齐静音
- 当新音频长于视频时以视频结束时间为准截断

### 4. 通用能力

- 自动检测本机 `ffmpeg` / `ffprobe`
- 实时展示任务进度
- 显示 FFmpeg 命令和日志
- 支持取消当前任务
- 自动探测输入和输出文件的基础媒体信息

## 技术栈

- `Electron`
- `React`
- `Vite`
- `Tailwind CSS`
- `shadcn/ui`
- `FFmpeg`

## License / 付费授权

项目当前已经接入第一版桌面授权架构，但默认已经切到“暂不启用在线授权”的模式：

- 本地试用期
- License Key 输入与本机激活
- 主进程授权校验
- 离线宽限期
- 功能级门禁预留

当前实现按 `Keygen-ready / custom-backend-ready` 结构预留，推荐通过环境变量配置：

```bash
VIDEO_TRANSFORM_LICENSE_PROVIDER=none
VIDEO_TRANSFORM_KEYGEN_ACCOUNT_ID=your_keygen_account_id_or_slug
VIDEO_TRANSFORM_TRIAL_DAYS=7
VIDEO_TRANSFORM_OFFLINE_GRACE_DAYS=7
```

开发阶段如果你只想临时跳过授权校验，可以使用：

```bash
VIDEO_TRANSFORM_DISABLE_LICENSE=1
```

说明：

- `VIDEO_TRANSFORM_LICENSE_PROVIDER=none` 时，不会拦截格式转换、拼接、音频替换，适合当前开发阶段
- 如果你后面要先恢复 Keygen 直连测试，可以把 `VIDEO_TRANSFORM_LICENSE_PROVIDER` 改成 `keygen`
- 如果你后面改成自有后端校验，可以把 `VIDEO_TRANSFORM_LICENSE_PROVIDER` 改成 `custom`，再把主进程授权逻辑改成请求你自己的接口
- 要接通真实付费激活，需要把 Keygen 账号 ID 或 slug 配到 Electron 运行环境里
- `允许激活几台设备` 这类上限规则，需要在 Keygen 后台的 policy 里配置；当前项目会按服务端返回结果执行校验
- 这只是第一版骨架，后续还可以继续补试用弹窗、套餐差异、机器解绑和更完整的后台回调

## 运行环境

开始前请确保本机已经安装：

- `Node.js`
- `npm`
- `ffmpeg`
- `ffprobe`

你可以先在终端里确认：

```bash
ffmpeg -version
ffprobe -version
```

如果这两个命令无法执行，应用虽然能打开，但实际视频任务无法开始。

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 启动开发环境

```bash
npm run dev
```

这条命令会同时启动：

- Vite 前端开发服务器
- Electron 桌面窗口

注意：

- 文件选择
- 拖拽导入
- FFmpeg 任务执行

都必须在 `Electron` 弹出的桌面窗口里测试，不要只在浏览器打开的 `http://127.0.0.1:5173` 页面里测试。

### 3. 代码检查

```bash
npm run lint
```

### 4. 构建前端资源

```bash
npm run build
```

### 5. 运行构建结果

```bash
npm run start
```

说明：

- `npm run start` 会直接打开 Electron，并读取 `dist/` 下的前端资源
- 所以正式运行前，通常要先执行一次 `npm run build`

## 可用脚本

```bash
npm run dev
npm run dev:renderer
npm run dev:electron
npm run build
npm run lint
npm run preview
npm run start
npm run pack
npm run pack:mac
npm run pack:win
npm run dist
npm run dist:mac
npm run dist:mac:unsigned
npm run dist:win
```

## 打包发布

项目已经接入 `electron-builder`，可以生成：

- macOS `.app`
- macOS `.dmg`
- Windows `NSIS` 安装包
- Windows `portable` 便携版

### 先准备这些东西

#### 1. 应用图标

建议放到：

- `build/icon.icns`
- `build/icon.ico`

如果没有准备，打包仍然可以继续，但会回退到默认 Electron 图标。

#### 2. FFmpeg 二进制

如果你希望“别人安装后无需手动装 FFmpeg 就能直接用”，需要把对应平台的二进制放到：

```text
resources/bin/
├── darwin-arm64/
│   ├── ffmpeg
│   └── ffprobe
├── darwin-x64/
│   ├── ffmpeg
│   └── ffprobe
└── win32-x64/
    ├── ffmpeg.exe
    └── ffprobe.exe
```

当前运行逻辑是：

1. 优先查找应用内置二进制
2. 找不到时回退到系统环境里的 `ffmpeg` / `ffprobe`

这意味着：

- 开发阶段可以继续用系统安装版 FFmpeg
- 正式分发时最好内置对应平台二进制

#### 3. 构建环境

建议按目标平台准备构建机器：

- 打 macOS 包：在 macOS 上执行
- 打 Windows 包：优先在 Windows 上执行，或者放到 CI 里跑

项目当前已经做了两层处理：

1. 同平台打包时，优先复用本机 `node_modules/electron/dist`
2. 跨平台打包时，交给 `electron-builder` 按标准流程获取目标平台 Electron

所以：

- `npm run pack` / `npm run dist` 在当前平台本地验证会更顺畅
- `npm run dist:win` 如果你是在 macOS 上执行，通常需要正常联网，或者改到 Windows 机器上执行

#### 4. 签名材料

如果只是你自己本机测试，可以先不做签名。

如果要正式分发给别人，建议准备：

- macOS 开发者账号与 Developer ID 证书
- Windows 代码签名证书

没有签名也能打包，但系统可能会弹安全警告。

### 打包命令

#### 打包当前平台正式产物

```bash
npm run dist
```

#### 打包当前平台未封装目录

```bash
npm run pack
```

#### 只打 macOS

```bash
npm run dist:mac
```

如果你只是本机测试，也可以跳过签名自动发现：

```bash
npm run dist:mac:unsigned
```

#### 只打 Windows

```bash
npm run dist:win
```

#### 只生成平台目录

```bash
npm run pack:mac
npm run pack:win
```

打包产物默认会输出到：

```text
release/
```

## 使用说明

### 格式转换

1. 打开“格式转换”
2. 选择或拖入一个视频文件
3. 选择输出格式、视频编码、音频编码
4. 确认输出路径
5. 点击“开始转换”

### 视频拼接

1. 打开“视频拼接”
2. 选择或拖入多个视频
3. 按需要调整片段顺序
4. 选择输出格式和编码
5. 确认输出路径
6. 点击“开始拼接”

说明：

- 当前拼接模式会统一重编码
- 这样做的目的，是尽量减少不同素材之间的时间轴和时长异常
- 如果你拿两段各 60 秒的视频去拼接，结果通常应接近 120 秒

### 音频替换

1. 打开“音频替换”
2. 选择目标视频
3. 选择要替换进去的音频
4. 选择输出格式和编码
5. 确认输出路径
6. 点击“开始替换”

## 当前限制

- 如果没有在 `resources/bin/` 下提供平台对应的 FFmpeg 二进制，目标机器仍需要系统安装 `ffmpeg` / `ffprobe`
- 同一时间只支持执行一个任务
- 视频拼接当前走统一重编码路径，不支持“直接拷贝流”的无损拼接模式

## 常见问题

### 1. 提示“当前窗口不在 Electron 环境里，无法打开文件选择器”

通常说明你当前打开的是浏览器页面，而不是 Electron 桌面窗口。

正确做法：

```bash
npm run dev
```

然后在弹出的 Electron 窗口里测试。

### 2. 启动后提示找不到 FFmpeg

说明系统环境里没有可用的 `ffmpeg` 或 `ffprobe`。

请先确认：

```bash
ffmpeg -version
ffprobe -version
```

### 3. 拼接后时长不对

旧版本曾出现过拼接后总时长对不上的问题。

当前实现已经改成：

- 先对齐分辨率
- 再对齐帧率
- 再统一音频采样参数
- 最后统一时间轴后拼接

如果你仍然遇到问题，优先查看底部任务区里的 FFmpeg 实时日志。

## 项目结构

```text
video-transform/
├── electron/
│   ├── main.mjs
│   ├── preload.cjs
│   └── preload.mjs
├── src/
│   ├── components/ui/
│   ├── lib/
│   ├── App.jsx
│   ├── index.css
│   └── main.jsx
├── public/
├── package.json
└── README.md
```

## 后续方向

- 打包内置 FFmpeg，降低环境依赖
- 增加任务历史记录
- 增加输出前的更多参数控制
- 提供安装包构建流程
- 补充更完整的异常提示和输入校验

## License

当前仓库未单独声明许可证。
