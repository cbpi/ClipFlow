import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadProjectEnv } from './load-project-env.mjs'
import { activateLicenseKey, clearStoredLicense, getLicenseStatus } from './license-manager.mjs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

loadProjectEnv()

const VIDEO_EXTENSIONS = ['mp4', 'mkv', 'mov', 'avi', 'webm', 'm4v', 'rm', 'rmvb']
const AUDIO_EXTENSIONS = ['aac', 'mp3', 'wav', 'm4a', 'flac', 'ogg', 'opus']
const FASTSTART_FORMATS = new Set(['mp4', 'mov'])
const PLATFORM_BINARY_EXTENSION = process.platform === 'win32' ? '.exe' : ''

let mainWindowRef = null
let activeJob = null

function emitToRenderer(channel, payload) {
  if (!mainWindowRef || mainWindowRef.isDestroyed()) {
    return
  }

  mainWindowRef.webContents.send(channel, payload)
}

function formatErrorMessage(error) {
  if (typeof error === 'string') {
    return error
  }

  if (error instanceof Error) {
    return error.message
  }

  return '发生了未知错误。'
}

function resolveVideoCodec(codec) {
  switch (codec) {
    case 'h265':
      return 'libx265'
    case 'vp9':
      return 'libvpx-vp9'
    case 'copy':
      return 'copy'
    case 'h264':
    default:
      return 'libx264'
  }
}

function resolveAudioCodec(codec) {
  switch (codec) {
    case 'mp3':
      return 'libmp3lame'
    case 'opus':
      return 'libopus'
    case 'pcm':
      return 'pcm_s16le'
    case 'copy':
      return 'copy'
    case 'aac':
    default:
      return 'aac'
  }
}

function parseFrameRate(value) {
  if (!value || !value.includes('/')) {
    return null
  }

  const [numerator, denominator] = value.split('/').map(Number)

  if (!numerator || !denominator) {
    return null
  }

  return numerator / denominator
}

function appendProgressArgs(args, outputFormat, outputPath) {
  const nextArgs = [...args]

  if (FASTSTART_FORMATS.has(String(outputFormat || '').toLowerCase())) {
    nextArgs.push('-movflags', '+faststart')
  }

  nextArgs.push('-progress', 'pipe:1', '-nostats', outputPath)

  return nextArgs
}

function formatCommand(binary, args) {
  return [binary, ...args.map((arg) => (/[\s"'\\]/.test(arg) ? JSON.stringify(arg) : arg))].join(
    ' ',
  )
}

function getBundledBinaryRoots() {
  const platformArch = `${process.platform}-${process.arch}`
  const platformOnly = process.platform
  const baseDirectory = app.isPackaged
    ? path.join(process.resourcesPath, 'bin')
    : path.join(__dirname, '../resources/bin')

  return [path.join(baseDirectory, platformArch), path.join(baseDirectory, platformOnly)]
}

async function resolveBinaryPath(binary) {
  const binaryFileName = `${binary}${PLATFORM_BINARY_EXTENSION}`
  const candidatePaths = getBundledBinaryRoots().map((directoryPath) =>
    path.join(directoryPath, binaryFileName),
  )

  for (const candidatePath of candidatePaths) {
    try {
      await fs.access(candidatePath)
    } catch {
      continue
    }

    const isRunnable = await new Promise((resolve) => {
      const child = spawn(candidatePath, ['-version'], { stdio: 'ignore' })
      child.once('error', () => resolve(false))
      child.once('close', (code) => resolve(code === 0))
    })

    if (isRunnable) return candidatePath
  }

  return binary
}

async function runBinary(binary, args) {
  const resolvedBinaryPath = await resolveBinaryPath(binary)

  return new Promise((resolve, reject) => {
    const child = spawn(resolvedBinaryPath, args)
    let stdout = ''
    let stderr = ''

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString()
    })

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString()
    })

    child.on('error', reject)

    child.on('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr })
        return
      }

      reject(
        new Error(stderr.trim() || stdout.trim() || `${resolvedBinaryPath} exited with code ${code}`),
      )
    })
  })
}

async function probeMediaFile(filePath) {
  const { stdout } = await runBinary('ffprobe', [
    '-v',
    'error',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath,
  ])
  const parsed = JSON.parse(stdout)
  const videoStream = parsed.streams?.find((stream) => stream.codec_type === 'video')
  const audioStream = parsed.streams?.find((stream) => stream.codec_type === 'audio')

  return {
    path: filePath,
    fileName: path.basename(filePath),
    durationSeconds: Number(parsed.format?.duration || videoStream?.duration || 0),
    sizeBytes: Number(parsed.format?.size || 0),
    width: videoStream?.width ?? null,
    height: videoStream?.height ?? null,
    formatName: parsed.format?.format_name ?? '',
    videoCodec: videoStream?.codec_name ?? '',
    audioCodec: audioStream?.codec_name ?? '',
    audioSampleRate: audioStream?.sample_rate ? Number(audioStream.sample_rate) : null,
    frameRate: parseFrameRate(videoStream?.avg_frame_rate) ?? parseFrameRate(videoStream?.r_frame_rate),
    hasVideo: Boolean(videoStream),
    hasAudio: Boolean(audioStream),
  }
}

async function ensureFfmpegReady() {
  try {
    const ffmpegPath = await resolveBinaryPath('ffmpeg')
    const { stdout } = await runBinary('ffmpeg', ['-version'])

    return {
      available: true,
      binaryPath: ffmpegPath,
      versionLine: stdout.split(os.EOL)[0] || stdout.split('\n')[0] || 'ffmpeg',
    }
  } catch (error) {
    return {
      available: false,
      versionLine: '',
      error: formatErrorMessage(error),
    }
  }
}

function createConvertArgs(payload) {
  return appendProgressArgs(
    [
      '-y',
      '-i',
      payload.inputPath,
      '-c:v',
      resolveVideoCodec(payload.videoCodec),
      '-c:a',
      resolveAudioCodec(payload.audioCodec),
    ],
    payload.outputFormat,
    payload.outputPath,
  )
}

function formatFilterDuration(seconds) {
  if (!seconds || Number.isNaN(seconds) || seconds <= 0) {
    return '0.1'
  }

  return String(Number(seconds.toFixed(3)))
}

async function createMergeArgs(payload) {
  const mediaInfos = await Promise.all(payload.inputPaths.map((inputPath) => probeMediaFile(inputPath)))
  const baseVideoInfo = mediaInfos.find((info) => info.hasVideo)

  if (!baseVideoInfo) {
    throw new Error('拼接素材里没有检测到可用的视频流。')
  }

  if (payload.videoCodec === 'copy' || payload.audioCodec === 'copy') {
    throw new Error('当前拼接模式为了保证时长正确，只支持重编码输出，请不要选择直接拷贝流。')
  }

  const targetWidth = baseVideoInfo.width || 1280
  const targetHeight = baseVideoInfo.height || 720
  const targetFrameRate = Math.max(1, Math.round(baseVideoInfo.frameRate || 30))
  const targetSampleRate = baseVideoInfo.audioSampleRate || 48000
  const filterChains = []
  const concatInputLabels = []

  mediaInfos.forEach((info, index) => {
    const videoLabel = `v${index}`
    const audioLabel = `a${index}`

    filterChains.push(
      `[${index}:v:0]scale=${targetWidth}:${targetHeight}:force_original_aspect_ratio=decrease,pad=${targetWidth}:${targetHeight}:(ow-iw)/2:(oh-ih)/2:black,fps=${targetFrameRate},format=yuv420p,setsar=1,setpts=PTS-STARTPTS[${videoLabel}]`,
    )

    if (info.hasAudio) {
      filterChains.push(
        `[${index}:a:0]aresample=${targetSampleRate}:async=1:first_pts=0,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS[${audioLabel}]`,
      )
    } else {
      filterChains.push(
        `anullsrc=channel_layout=stereo:sample_rate=${targetSampleRate},atrim=duration=${formatFilterDuration(
          info.durationSeconds,
        )},asetpts=PTS-STARTPTS[${audioLabel}]`,
      )
    }

    concatInputLabels.push(`[${videoLabel}]`, `[${audioLabel}]`)
  })

  filterChains.push(
    `${concatInputLabels.join('')}concat=n=${mediaInfos.length}:v=1:a=1[vout][aout]`,
  )

  return {
    args: appendProgressArgs(
      [
        '-y',
        ...payload.inputPaths.flatMap((inputPath) => ['-i', inputPath]),
        '-filter_complex',
        filterChains.join(';'),
        '-map',
        '[vout]',
        '-map',
        '[aout]',
        '-c:v',
        resolveVideoCodec(payload.videoCodec),
        '-c:a',
        resolveAudioCodec(payload.audioCodec),
      ],
      payload.outputFormat,
      payload.outputPath,
    ),
    cleanupFiles: [],
  }
}

async function createReplaceAudioArgs(payload) {
  const replaceStartSeconds = Number(payload.replaceStartSeconds || 0)
  const audioStartSeconds = Number(payload.audioStartSeconds || 0)

  if (!Number.isFinite(replaceStartSeconds) || replaceStartSeconds < 0) {
    throw new Error('音频替换起始时间不合法。')
  }

  if (!Number.isFinite(audioStartSeconds) || audioStartSeconds < 0) {
    throw new Error('替换音频起始时间不合法。')
  }

  if (replaceStartSeconds <= 0 && audioStartSeconds <= 0) {
    const args = [
      '-y',
      '-i',
      payload.videoPath,
      '-i',
      payload.audioPath,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-c:v',
      resolveVideoCodec(payload.videoCodec),
      '-c:a',
      resolveAudioCodec(payload.audioCodec),
    ]

    if (payload.audioCodec !== 'copy') {
      args.push('-af', 'apad')
    }

    args.push('-shortest')

    return appendProgressArgs(args, payload.outputFormat, payload.outputPath)
  }

  const [videoInfo, audioInfo] = await Promise.all([
    probeMediaFile(payload.videoPath),
    probeMediaFile(payload.audioPath),
  ])
  const clampedStartSeconds = Math.min(replaceStartSeconds, videoInfo.durationSeconds || replaceStartSeconds)
  const clampedAudioStartSeconds = Math.min(audioStartSeconds, audioInfo.durationSeconds || audioStartSeconds)
  const targetSampleRate = videoInfo.audioSampleRate || audioInfo.audioSampleRate || 48000
  const filterChains = []

  if (videoInfo.hasAudio) {
    filterChains.push(
      `[0:a:0]atrim=0:${formatFilterDuration(clampedStartSeconds)},asetpts=PTS-STARTPTS,aresample=${targetSampleRate}:async=1:first_pts=0,aformat=channel_layouts=stereo[aprefix]`,
    )
  } else {
    filterChains.push(
      `anullsrc=channel_layout=stereo:sample_rate=${targetSampleRate},atrim=duration=${formatFilterDuration(
        clampedStartSeconds,
      )},asetpts=PTS-STARTPTS[aprefix]`,
    )
  }

  filterChains.push(
    clampedAudioStartSeconds < (audioInfo.durationSeconds || 0)
      ? `[1:a:0]atrim=start=${formatFilterDuration(
          clampedAudioStartSeconds,
        )},asetpts=PTS-STARTPTS,aresample=${targetSampleRate}:async=1:first_pts=0,aformat=channel_layouts=stereo,apad[areplace]`
      : `anullsrc=channel_layout=stereo:sample_rate=${targetSampleRate},asetpts=PTS-STARTPTS,apad[areplace]`,
  )
  filterChains.push('[aprefix][areplace]concat=n=2:v=0:a=1[aout]')

  return appendProgressArgs(
    [
      '-y',
      '-i',
      payload.videoPath,
      '-i',
      payload.audioPath,
      '-filter_complex',
      filterChains.join(';'),
      '-map',
      '0:v:0',
      '-map',
      '[aout]',
      '-c:v',
      resolveVideoCodec(payload.videoCodec),
      '-c:a',
      resolveAudioCodec(payload.audioCodec),
      '-shortest',
    ],
    payload.outputFormat,
    payload.outputPath,
  )
}

async function createJobSpec(payload) {
  switch (payload.type) {
    case 'convert':
      return {
        args: createConvertArgs(payload),
        cleanupFiles: [],
      }
    case 'merge':
      return createMergeArgs(payload)
    case 'replace':
      return {
        args: await createReplaceAudioArgs(payload),
        cleanupFiles: [],
      }
    default:
      throw new Error('暂不支持该任务类型。')
  }
}

async function cleanupFiles(filePaths = []) {
  await Promise.all(
    filePaths.map(async (filePath) => {
      try {
        await fs.unlink(filePath)
      } catch {
        return null
      }

      return null
    }),
  )
}

async function validateJobPayload(payload) {
  if (!payload?.type) {
    throw new Error('缺少任务类型。')
  }

  if (!payload.outputPath) {
    throw new Error('输出路径不能为空。')
  }

  if (payload.type === 'convert') {
    if (!payload.inputPath) {
      throw new Error('请选择一个输入视频。')
    }

    await fs.access(payload.inputPath)
    return
  }

  if (payload.type === 'merge') {
    if (!Array.isArray(payload.inputPaths) || payload.inputPaths.length < 2) {
      throw new Error('至少选择两个视频才能拼接。')
    }

    await Promise.all(payload.inputPaths.map((inputPath) => fs.access(inputPath)))
    return
  }

  if (payload.type === 'replace') {
    if (!payload.videoPath || !payload.audioPath) {
      throw new Error('请选择视频和音频文件。')
    }

    if (
      payload.replaceStartSeconds != null &&
      (!Number.isFinite(Number(payload.replaceStartSeconds)) || Number(payload.replaceStartSeconds) < 0)
    ) {
      throw new Error('替换开始时间必须是大于等于 0 的数字。')
    }

    if (
      payload.audioStartSeconds != null &&
      (!Number.isFinite(Number(payload.audioStartSeconds)) || Number(payload.audioStartSeconds) < 0)
    ) {
      throw new Error('替换音频开始时间必须是大于等于 0 的数字。')
    }

    await Promise.all([fs.access(payload.videoPath), fs.access(payload.audioPath)])
  }
}

async function startJob(payload) {
  if (activeJob?.process) {
    throw new Error('当前已有任务正在处理，请先等待完成或取消。')
  }

  const licenseStatus = await getLicenseStatus()

  if (!licenseStatus.canUse) {
    throw new Error(licenseStatus.message || '当前授权不可用，请先激活 License。')
  }

  await validateJobPayload(payload)
  const jobSpec = await createJobSpec(payload)
  const ffmpegPath = await resolveBinaryPath('ffmpeg')
  const child = spawn(ffmpegPath, jobSpec.args)
  let stderrBuffer = ''
  let progressSnapshot = {}

  activeJob = {
    type: payload.type,
    process: child,
    outputPath: payload.outputPath,
    cleanupFiles: jobSpec.cleanupFiles,
  }

  emitToRenderer('video-transform:task-status', {
    status: 'running',
    taskType: payload.type,
    outputPath: payload.outputPath,
    command: formatCommand(ffmpegPath, jobSpec.args),
  })

  child.stdout.on('data', (chunk) => {
    const lines = chunk
      .toString()
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)

    for (const line of lines) {
      const [rawKey, ...rest] = line.split('=')
      if (!rawKey || rest.length === 0) {
        continue
      }

      const key = rawKey.trim()
      const value = rest.join('=').trim()
      progressSnapshot[key] = value

      if (key === 'progress') {
        const outTimeMs = Number(progressSnapshot.out_time_ms || 0)
        const progressPercent =
          payload.durationSeconds > 0
            ? Math.min(100, (outTimeMs / 1_000_000 / payload.durationSeconds) * 100)
            : 0
        const speedValue = Number(String(progressSnapshot.speed || '').replace('x', ''))

        emitToRenderer('video-transform:task-progress', {
          progress: Number(progressPercent.toFixed(1)),
          fps: progressSnapshot.fps ?? '',
          processedSize: progressSnapshot.total_size
            ? `${(Number(progressSnapshot.total_size) / 1024 / 1024).toFixed(1)} MB`
            : '',
          etaSeconds:
            speedValue > 0 && payload.durationSeconds > 0
              ? Math.max(0, payload.durationSeconds - outTimeMs / 1_000_000) / speedValue
              : null,
          timeSeconds: outTimeMs / 1_000_000,
          speed: progressSnapshot.speed ?? '',
          status: value,
        })
      }
    }
  })

  child.stderr.on('data', (chunk) => {
    const text = chunk.toString()
    stderrBuffer += text

    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)

    if (lines.length > 0) {
      emitToRenderer('video-transform:task-log', {
        lines: lines.slice(-4),
      })
    }
  })

  child.on('error', async (error) => {
    const cleanupTargets = activeJob?.cleanupFiles || []
    activeJob = null
    await cleanupFiles(cleanupTargets)

    emitToRenderer('video-transform:task-status', {
      status: 'error',
      taskType: payload.type,
      message: formatErrorMessage(error),
    })
  })

  child.on('close', async (code, signal) => {
    const cleanupTargets = activeJob?.cleanupFiles || []
    activeJob = null
    await cleanupFiles(cleanupTargets)

    if (signal === 'SIGTERM') {
      emitToRenderer('video-transform:task-status', {
        status: 'cancelled',
        taskType: payload.type,
        message: '任务已取消。',
      })
      return
    }

    if (code === 0) {
      let outputInfo = null

      try {
        outputInfo = await probeMediaFile(payload.outputPath)
      } catch {
        outputInfo = null
      }

      emitToRenderer('video-transform:task-progress', {
        progress: 100,
        status: 'end',
      })
      emitToRenderer('video-transform:task-status', {
        status: 'completed',
        taskType: payload.type,
        outputPath: payload.outputPath,
        outputInfo,
      })
      return
    }

    emitToRenderer('video-transform:task-status', {
      status: 'error',
      taskType: payload.type,
      message: stderrBuffer.trim() || `ffmpeg exited with code ${code}`,
    })
  })
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1520,
    height: 980,
    minWidth: 1200,
    minHeight: 760,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#0b0f15',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  mainWindowRef = mainWindow

  const devServerUrl = process.env.VITE_DEV_SERVER_URL

  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl)
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }
}

ipcMain.handle('video-transform:get-system-status', async () => ensureFfmpegReady())
ipcMain.handle('video-transform:get-license-status', async (_event, payload) =>
  getLicenseStatus({ force: Boolean(payload?.force) }),
)
ipcMain.handle('video-transform:activate-license', async (_event, payload) =>
  activateLicenseKey(payload?.licenseKey),
)
ipcMain.handle('video-transform:clear-license', async () => clearStoredLicense())

ipcMain.handle('video-transform:pick-media-files', async (_event, payload) => {
  const kind = payload?.kind === 'audio' ? 'audio' : 'video'
  const allowMultiple = Boolean(payload?.multiple)
  const result = await dialog.showOpenDialog(mainWindowRef, {
    properties: allowMultiple ? ['openFile', 'multiSelections'] : ['openFile'],
    filters: [
      {
        name: kind === 'audio' ? 'Audio Files' : 'Video Files',
        extensions: kind === 'audio' ? AUDIO_EXTENSIONS : VIDEO_EXTENSIONS,
      },
    ],
  })

  if (result.canceled || result.filePaths.length === 0) {
    return null
  }

  return result.filePaths
})

ipcMain.handle('video-transform:choose-output-path', async (_event, payload) => {
  const result = await dialog.showSaveDialog(mainWindowRef, {
    defaultPath: payload?.defaultPath,
    filters: [
      {
        name: `${String(payload?.format || 'video').toUpperCase()} File`,
        extensions: [payload?.format || 'mp4'],
      },
    ],
  })

  if (result.canceled || !result.filePath) {
    return null
  }

  return result.filePath
})

ipcMain.handle('video-transform:get-media-info', async (_event, payload) => {
  if (!payload?.filePath) {
    throw new Error('缺少文件路径。')
  }

  return probeMediaFile(payload.filePath)
})

ipcMain.handle('video-transform:start-job', async (_event, payload) => {
  await startJob(payload)

  return { ok: true }
})

ipcMain.handle('video-transform:cancel-job', async () => {
  if (!activeJob?.process) {
    return { ok: false }
  }

  activeJob.process.kill('SIGTERM')
  return { ok: true }
})

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
