import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  AudioLines,
  CheckCircle2,
  Clock3,
  Film,
  FolderOpen,
  LayoutGrid,
  LoaderCircle,
  LockKeyhole,
  Music4,
  Play,
  RefreshCw,
  ScissorsLineDashed,
  ShieldCheck,
  ShieldEllipsis,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Video,
  WandSparkles,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'

const features = [
  {
    key: 'convert',
    title: '格式转换',
    subtitle: '单个视频转成目标格式并查看实时进度。',
    icon: WandSparkles,
    badge: 'Ready',
  },
  {
    key: 'merge',
    title: '视频拼接',
    subtitle: '按顺序合并多个视频，导出成一个文件。',
    icon: ScissorsLineDashed,
    badge: 'Ready',
  },
  {
    key: 'replace',
    title: '音频替换',
    subtitle: '保留视频画面，用新的音频覆盖原音轨。',
    icon: AudioLines,
    badge: 'Ready',
  },
]

const convertPresets = [
  {
    key: 'web-upload',
    title: '网页上传',
    description: 'MP4 · H.264 · AAC · 更稳妥的兼容性',
    values: {
      outputFormat: 'mp4',
      videoCodec: 'h264',
      audioCodec: 'aac',
    },
    accent: true,
  },
  {
    key: 'archive',
    title: '高画质备份',
    description: 'MKV · H.265 · AAC · 更低压缩损失',
    values: {
      outputFormat: 'mkv',
      videoCodec: 'h265',
      audioCodec: 'aac',
    },
    accent: false,
  },
  {
    key: 'share',
    title: '微信发送',
    description: 'MP4 · H.264 · AAC · 更小体积',
    values: {
      outputFormat: 'mp4',
      videoCodec: 'h264',
      audioCodec: 'aac',
    },
    accent: false,
  },
]

function formatDuration(seconds) {
  if (!seconds || Number.isNaN(seconds)) {
    return '--:--'
  }

  const totalSeconds = Math.max(0, Math.round(seconds))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const remainingSeconds = totalSeconds % 60

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(
      remainingSeconds,
    ).padStart(2, '0')}`
  }

  return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`
}

function formatFileSize(bytes) {
  if (!bytes || Number.isNaN(bytes)) {
    return '--'
  }

  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let index = 0

  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }

  const fractionDigits = value >= 10 || index === 0 ? 0 : 1
  return `${value.toFixed(fractionDigits)} ${units[index]}`
}

function formatFrameRate(frameRate) {
  if (!frameRate || Number.isNaN(frameRate)) {
    return '--'
  }

  return `${frameRate.toFixed(frameRate >= 50 ? 0 : 2)} fps`
}

function formatCodecLabel(value) {
  if (!value) {
    return '--'
  }

  return value.toUpperCase()
}

function formatSecondsInput(value) {
  if (!Number.isFinite(value) || value <= 0) {
    return '0'
  }

  return String(Number(value.toFixed(2)))
}

function formatDateTime(value) {
  if (!value) {
    return '--'
  }

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return '--'
  }

  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function createInitialLicenseState() {
  return {
    canUse: true,
    mode: 'trial',
    provider: 'none',
    providerMode: 'none',
    providerConfigured: false,
    trialDaysRemaining: 0,
    trialExpired: false,
    licenseKeyMasked: '',
    licenseKeyPresent: false,
    lastValidatedAt: '',
    graceExpiresAt: '',
    expiresAt: '',
    ownerName: '',
    planName: '',
    machineName: '',
    isOfflineGrace: false,
    requiresActivation: false,
    message: '',
  }
}

function extractFileName(filePath) {
  if (!filePath) {
    return ''
  }

  const segments = filePath.split(/[/\\]/)
  return segments[segments.length - 1]
}

function buildOutputPath(basePath, suffix, outputFormat) {
  if (!basePath) {
    return ''
  }

  const lastSlashIndex = Math.max(basePath.lastIndexOf('/'), basePath.lastIndexOf('\\'))
  const directory = lastSlashIndex >= 0 ? basePath.slice(0, lastSlashIndex) : ''
  const fileName = lastSlashIndex >= 0 ? basePath.slice(lastSlashIndex + 1) : basePath
  const dotIndex = fileName.lastIndexOf('.')
  const baseName = dotIndex >= 0 ? fileName.slice(0, dotIndex) : fileName

  return `${directory ? `${directory}/` : ''}${baseName}${suffix}.${outputFormat}`
}

function buildMergeOutputPath(items, outputFormat) {
  if (!items.length) {
    return ''
  }

  return buildOutputPath(items[0].path, '-merged', outputFormat)
}

function buildReplaceOutputPath(videoPath, outputFormat) {
  return buildOutputPath(videoPath, '-replaced-audio', outputFormat)
}

function buildConvertOutputPath(inputPath, outputFormat) {
  if (!inputPath) {
    return ''
  }

  const currentExtension = extractFileName(inputPath).split('.').pop()?.toLowerCase()

  return buildOutputPath(
    inputPath,
    currentExtension === outputFormat.toLowerCase() ? '-converted' : '',
    outputFormat,
  )
}

function estimateOutputSize(sizeBytes, ratio) {
  if (!sizeBytes) {
    return '--'
  }

  return formatFileSize(sizeBytes * ratio)
}

function createInitialTaskState() {
  return {
    status: 'idle',
    taskType: '',
    progress: 0,
    speed: '',
    fps: '',
    processedSize: '',
    etaSeconds: null,
    logs: [],
    commandPreview: '',
    outputInfo: null,
    outputPath: '',
    label: '',
  }
}

function createFeatureNote(activeFeature) {
  if (activeFeature === 'merge') {
    return '拼接模式当前会统一对齐分辨率、帧率和音频参数，再导出为一个新视频。'
  }

  if (activeFeature === 'replace') {
    return '音频替换默认保留视频画面，并把新音频对齐到视频时长。'
  }

  return '格式转换已经接通真实 ffmpeg，可直接在桌面壳里测试。'
}

function matchesMediaKind(info, kind) {
  return kind === 'audio' ? Boolean(info?.hasAudio) : Boolean(info?.hasVideo)
}

async function resolveMediaItems(filePaths, kind) {
  const settledResults = await Promise.allSettled(
    filePaths.map((filePath) => window.videoTransform.getMediaInfo({ filePath })),
  )

  const items = []
  let skippedCount = 0

  settledResults.forEach((result, index) => {
    if (result.status !== 'fulfilled') {
      skippedCount += 1
      return
    }

    if (!matchesMediaKind(result.value, kind)) {
      skippedCount += 1
      return
    }

    items.push({
      path: filePaths[index],
      info: result.value,
    })
  })

  return {
    items,
    skippedCount,
  }
}

function DropZone({
  isActive,
  title,
  description,
  actionLabel,
  onClick,
  onDrop,
  onDragChange,
  disabled,
  icon,
}) {
  const Icon = icon

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      onClick={() => {
        if (!disabled) {
          void onClick()
        }
      }}
      onKeyDown={(event) => {
        if ((event.key === 'Enter' || event.key === ' ') && !disabled) {
          event.preventDefault()
          void onClick()
        }
      }}
      onDragOver={(event) => {
        event.preventDefault()
        if (!disabled) {
          onDragChange(true)
        }
      }}
      onDragEnter={(event) => {
        event.preventDefault()
        if (!disabled) {
          onDragChange(true)
        }
      }}
      onDragLeave={() => {
        if (!disabled) {
          onDragChange(false)
        }
      }}
      onDrop={(event) => {
        event.preventDefault()
        if (!disabled) {
          onDragChange(false)
          void onDrop(event)
        }
      }}
      className={`w-full rounded-[28px] border border-dashed p-6 text-left transition ${
        isActive
          ? 'border-accent/80 bg-[linear-gradient(180deg,rgba(53,194,255,0.16),rgba(53,194,255,0.04))]'
          : 'border-accent/40 bg-[linear-gradient(180deg,rgba(53,194,255,0.1),rgba(53,194,255,0.02))] hover:border-accent/60'
      } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
    >
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent">
            <Icon className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className="break-words font-heading text-lg font-semibold text-foreground sm:text-xl"
              title={typeof title === 'string' ? title : undefined}
            >
              {title}
            </p>
            <p className="mt-1 max-w-xl break-words text-sm leading-5 text-muted-foreground">{description}</p>
          </div>
        </div>
        <span className="inline-flex h-9 w-fit shrink-0 items-center justify-center gap-2 rounded-md bg-accent px-3 py-2 text-sm font-medium text-accent-foreground">
          <Upload className="size-4" />
          {actionLabel}
        </span>
      </div>
    </div>
  )
}

function App() {
  const [activeFeature, setActiveFeature] = useState('convert')
  const [systemLoading, setSystemLoading] = useState(true)
  const [licenseLoading, setLicenseLoading] = useState(true)
  const [ffmpegStatus, setFfmpegStatus] = useState({
    available: false,
    versionLine: '',
    error: '',
  })
  const [licenseStatus, setLicenseStatus] = useState(createInitialLicenseState())
  const [statusMessage, setStatusMessage] = useState('正在初始化工作台...')
  const [task, setTask] = useState(createInitialTaskState())
  const [dragZones, setDragZones] = useState({
    convert: false,
    merge: false,
    replaceVideo: false,
    replaceAudio: false,
  })
  const [convert, setConvert] = useState({
    items: [],
    activeIndex: 0,
    outputPath: '',
    outputTouched: false,
    outputFormat: 'mp4',
    videoCodec: 'h264',
    audioCodec: 'aac',
    pickingInput: false,
    pickingOutput: false,
  })
  const [merge, setMerge] = useState({
    items: [],
    outputPath: '',
    outputTouched: false,
    outputFormat: 'mp4',
    videoCodec: 'h264',
    audioCodec: 'aac',
    pickingVideos: false,
    pickingOutput: false,
  })
  const [replace, setReplace] = useState({
    videoPath: '',
    videoInfo: null,
    audioPath: '',
    audioInfo: null,
    replaceStartSeconds: '0',
    audioStartSeconds: '0',
    outputPath: '',
    outputTouched: false,
    outputFormat: 'mp4',
    videoCodec: 'copy',
    audioCodec: 'aac',
    pickingVideo: false,
    pickingAudio: false,
    pickingOutput: false,
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [licensePanelOpen, setLicensePanelOpen] = useState(false)
  const [licenseKeyInput, setLicenseKeyInput] = useState('')
  const [licenseSubmitting, setLicenseSubmitting] = useState(false)

  const activeFeatureMeta = features.find((feature) => feature.key === activeFeature) ?? features[0]
  const ActiveIcon = activeFeatureMeta.icon
  const appVersion =
    typeof window !== 'undefined' && window.videoTransform ? window.videoTransform.versions.app : 'web-preview'
  const taskRunning = task.status === 'running' || task.status === 'starting'
  const licenseBlocked = !licenseLoading && !licenseStatus.canUse
  const licenseActivationAvailable = licenseStatus.providerConfigured || licenseStatus.licenseKeyPresent
  const activeConvertItem = convert.items[convert.activeIndex] ?? null
  const activeConvertInfo = activeConvertItem?.info ?? null
  const activeConvertPath = activeConvertItem?.path ?? ''

  const recentTasks = useMemo(() => {
    const items = []

    if (task.label) {
      items.push({
        name: task.label,
        state:
          task.status === 'completed'
            ? '完成'
            : task.status === 'running' || task.status === 'starting'
              ? '处理中'
              : task.status === 'error'
                ? '失败'
                : task.status === 'cancelled'
                  ? '已取消'
                  : '待命',
        detail: task.taskType
          ? `${task.taskType === 'convert' ? '格式转换' : task.taskType === 'merge' ? '视频拼接' : '音频替换'} · ${Math.round(task.progress)}%`
          : '任务进行中',
      })
    }

    if (merge.items[0]) {
      items.push({
        name: '拼接素材',
        state: `${merge.items.length} 段`,
        detail: merge.items.map((item) => item.info.fileName).join(' + '),
      })
    }

    if (replace.videoInfo && replace.audioInfo) {
      items.push({
        name: '音频替换',
        state: '就绪',
        detail: `${replace.videoInfo.fileName} + ${replace.audioInfo.fileName}`,
      })
    }

    return items.slice(0, 3)
  }, [merge.items, replace.audioInfo, replace.videoInfo, task])

  async function refreshLicenseStatus(options = {}) {
    if (!window.videoTransform?.getLicenseStatus) {
      setLicenseLoading(false)
      setLicenseStatus({
        ...createInitialLicenseState(),
        canUse: true,
        mode: 'development',
        message: '当前为浏览器预览环境，未启用桌面授权校验。',
      })
      return
    }

    try {
      if (options.withLoading !== false) {
        setLicenseLoading(true)
      }

      const result = await window.videoTransform.getLicenseStatus({
        force: Boolean(options.force),
      })

      setLicenseStatus(result)

      if (!result.canUse) {
        setLicensePanelOpen(true)
      }
    } catch (error) {
      setLicenseStatus({
        ...createInitialLicenseState(),
        canUse: false,
        mode: 'locked',
        requiresActivation: true,
        message: error.message || '读取授权状态失败。',
      })
      setLicensePanelOpen(true)
    } finally {
      setLicenseLoading(false)
    }
  }

  async function handleActivateLicense() {
    if (!window.videoTransform?.activateLicense) {
      setStatusMessage('当前窗口不在 Electron 环境里，无法激活授权。')
      return
    }

    const nextLicenseKey = licenseKeyInput.trim()

    if (!nextLicenseKey) {
      setStatusMessage('请输入授权码。')
      return
    }

    try {
      setLicenseSubmitting(true)
      const result = await window.videoTransform.activateLicense({
        licenseKey: nextLicenseKey,
      })

      setLicenseStatus(result)
      setLicenseKeyInput('')
      setLicensePanelOpen(false)
      setStatusMessage(result.message || '授权已激活，可以开始使用全部功能。')
    } catch (error) {
      setStatusMessage(error.message || '授权激活失败。')
    } finally {
      setLicenseSubmitting(false)
    }
  }

  async function handleRefreshLicense(force = true) {
    try {
      await refreshLicenseStatus({ force, withLoading: true })
      setStatusMessage('授权状态已刷新。')
    } catch (error) {
      setStatusMessage(error.message || '刷新授权状态失败。')
    }
  }

  async function handleClearLicense() {
    if (!window.videoTransform?.clearLicense) {
      return
    }

    try {
      setLicenseSubmitting(true)
      const result = await window.videoTransform.clearLicense()
      setLicenseStatus(result)
      setLicensePanelOpen(true)
      setLicenseKeyInput('')
      setStatusMessage('已移除本机授权，当前设备将回到试用或锁定状态。')
    } catch (error) {
      setStatusMessage(error.message || '移除本机授权失败。')
    } finally {
      setLicenseSubmitting(false)
    }
  }

  useEffect(() => {
    let mounted = true

    async function loadSystemStatus() {
      if (!window.videoTransform?.getSystemStatus) {
        if (!mounted) {
          return
        }

        setSystemLoading(false)
        setLicenseLoading(false)
        setFfmpegStatus({
          available: false,
          versionLine: '',
          error: '当前环境没有注入 Electron API，请使用 npm run dev 在桌面壳里运行。',
        })
        setLicenseStatus({
          ...createInitialLicenseState(),
          canUse: true,
          mode: 'development',
          message: '当前环境没有注入桌面授权 API，仅用于浏览器预览。',
        })
        setStatusMessage('当前环境没有注入 Electron API，请使用 npm run dev 在桌面壳里运行。')
        return
      }

      try {
        const [result, nextLicenseStatus] = await Promise.all([
          window.videoTransform.getSystemStatus(),
          window.videoTransform.getLicenseStatus({ force: false }),
        ])

        if (!mounted) {
          return
        }

        setFfmpegStatus(result)
        setLicenseStatus(nextLicenseStatus)
        setLicensePanelOpen(!nextLicenseStatus.canUse)
        setStatusMessage(
          !nextLicenseStatus.canUse
            ? nextLicenseStatus.message || '试用已到期，请先激活授权。'
            : result.available
              ? 'ffmpeg 已就绪，可以直接测试拖拽、转换、拼接和音频替换。'
              : result.error || '没有找到 ffmpeg，请先安装。',
        )
      } catch (error) {
        if (!mounted) {
          return
        }

        setFfmpegStatus({
          available: false,
          versionLine: '',
          error: error.message || '检测 ffmpeg 状态失败。',
        })
        setLicenseStatus({
          ...createInitialLicenseState(),
          canUse: false,
          mode: 'locked',
          requiresActivation: true,
          message: error.message || '初始化授权状态失败。',
        })
        setLicensePanelOpen(true)
        setStatusMessage(error.message || '检测 ffmpeg 状态失败。')
      } finally {
        if (mounted) {
          setSystemLoading(false)
          setLicenseLoading(false)
        }
      }
    }

    void loadSystemStatus()

    const unsubscribers = [
      window.videoTransform?.onTaskProgress?.((payload) => {
        setTask((previous) => ({
          ...previous,
          progress: payload.progress ?? previous.progress,
          fps: payload.fps ?? previous.fps,
          speed: payload.speed ?? previous.speed,
          processedSize: payload.processedSize ?? previous.processedSize,
          etaSeconds: payload.etaSeconds ?? previous.etaSeconds,
        }))
      }),
      window.videoTransform?.onTaskLog?.((payload) => {
        setTask((previous) => ({
          ...previous,
          logs: [...previous.logs, ...payload.lines].slice(-10),
        }))
      }),
      window.videoTransform?.onTaskStatus?.((payload) => {
        setTask((previous) => ({
          ...previous,
          status: payload.status,
          taskType: payload.taskType || previous.taskType,
          commandPreview: payload.command || previous.commandPreview,
          outputPath: payload.outputPath || previous.outputPath,
          outputInfo: payload.outputInfo || previous.outputInfo,
          progress: payload.status === 'completed' ? 100 : previous.progress,
        }))

        if (payload.status === 'running') {
          setStatusMessage('正在调用 ffmpeg 处理素材，请保持窗口开启。')
          return
        }

        if (payload.status === 'completed') {
          setStatusMessage('任务完成，可以在输出目录查看结果。')
          return
        }

        if (payload.status === 'cancelled') {
          setStatusMessage(payload.message || '任务已取消。')
          return
        }

        if (payload.status === 'error') {
          setStatusMessage(payload.message || '任务失败，请检查输入文件和编码参数。')
        }
      }),
    ].filter(Boolean)

    return () => {
      mounted = false
      unsubscribers.forEach((unsubscribe) => unsubscribe())
    }
  }, [])

  useEffect(() => {
    if (!activeConvertPath || convert.outputTouched) {
      return
    }

    setConvert((previous) => ({
      ...previous,
      outputPath: buildConvertOutputPath(activeConvertPath, previous.outputFormat),
    }))
  }, [activeConvertPath, convert.outputFormat, convert.outputTouched])

  useEffect(() => {
    if (!merge.items.length || merge.outputTouched) {
      return
    }

    setMerge((previous) => ({
      ...previous,
      outputPath: buildMergeOutputPath(previous.items, previous.outputFormat),
    }))
  }, [merge.items, merge.outputFormat, merge.outputTouched])

  useEffect(() => {
    if (!replace.videoPath || replace.outputTouched) {
      return
    }

    setReplace((previous) => ({
      ...previous,
      outputPath: buildReplaceOutputPath(previous.videoPath, previous.outputFormat),
    }))
  }, [replace.videoPath, replace.outputFormat, replace.outputTouched])

  async function pickMediaFiles(kind, multiple = false) {
    if (!window.videoTransform?.pickMediaFiles) {
      throw new Error('当前窗口不在 Electron 环境里，无法打开文件选择器。')
    }

    const paths = await window.videoTransform.pickMediaFiles({ kind, multiple })

    if (!paths || paths.length === 0) {
      return {
        items: [],
        skippedCount: 0,
      }
    }

    return resolveMediaItems(paths, kind)
  }

  async function inspectDroppedFiles(event, kind = 'video') {
    if (!window.videoTransform?.getMediaInfo) {
      throw new Error('当前窗口不在 Electron 环境里，无法读取拖拽文件。')
    }

    const paths = Array.from(event.dataTransfer?.files || [])
      .map((file) => file.path)
      .filter(Boolean)

    if (!paths.length) {
      return {
        items: [],
        skippedCount: 0,
      }
    }

    return resolveMediaItems(paths, kind)
  }

  function setDragZone(zone, value) {
    setDragZones((previous) => ({
      ...previous,
      [zone]: value,
    }))
  }

  function resetTaskDraft(taskType, label) {
    setTask({
      ...createInitialTaskState(),
      status: 'starting',
      taskType,
      label,
    })
  }

  function applyConvertSelection(fileItems) {
    const validItems = fileItems.filter((item) => item.info.hasVideo)

    if (!validItems.length) {
      setStatusMessage('拖入的文件里没有可用的视频素材。')
      return
    }

    setConvert((previous) => {
      const mergedItems = [...previous.items]

      validItems.forEach((item) => {
        if (!mergedItems.find((existing) => existing.path === item.path)) {
          mergedItems.push(item)
        }
      })

      const nextActiveIndex =
        previous.items.length === 0 ? 0 : Math.min(previous.activeIndex, mergedItems.length - 1)
      const nextActiveItem = mergedItems[nextActiveIndex] ?? null

      return {
        ...previous,
        items: mergedItems,
        activeIndex: nextActiveIndex,
        outputPath:
          previous.outputTouched || !nextActiveItem
            ? previous.outputPath
            : buildConvertOutputPath(nextActiveItem.path, previous.outputFormat),
      }
    })
    setStatusMessage(`已加入 ${validItems.length} 个待转换视频。`)
  }

  function setActiveConvertItem(index) {
    setConvert((previous) => {
      if (index < 0 || index >= previous.items.length || index === previous.activeIndex) {
        return previous
      }

      const nextActiveItem = previous.items[index]

      return {
        ...previous,
        activeIndex: index,
        outputPath:
          previous.outputTouched || !nextActiveItem
            ? previous.outputPath
            : buildConvertOutputPath(nextActiveItem.path, previous.outputFormat),
      }
    })
  }

  function removeConvertItem(index) {
    setConvert((previous) => {
      const nextItems = previous.items.filter((_, itemIndex) => itemIndex !== index)

      if (!nextItems.length) {
        return {
          ...previous,
          items: [],
          activeIndex: 0,
          outputPath: '',
          outputTouched: false,
        }
      }

      const nextActiveIndex = Math.min(previous.activeIndex > index ? previous.activeIndex - 1 : previous.activeIndex, nextItems.length - 1)
      const nextActiveItem = nextItems[nextActiveIndex]

      return {
        ...previous,
        items: nextItems,
        activeIndex: nextActiveIndex,
        outputPath:
          previous.outputTouched
            ? previous.outputPath
            : buildConvertOutputPath(nextActiveItem.path, previous.outputFormat),
      }
    })
  }

  function applyMergeSelection(fileItems) {
    const validItems = fileItems.filter((item) => item.info.hasVideo)

    if (!validItems.length) {
      setStatusMessage('拖入的文件里没有可用的视频素材。')
      return
    }

    setMerge((previous) => {
      const mergedItems = [...previous.items]

      validItems.forEach((item) => {
        if (!mergedItems.find((existing) => existing.path === item.path)) {
          mergedItems.push(item)
        }
      })

      return {
        ...previous,
        items: mergedItems,
        outputPath: previous.outputTouched
          ? previous.outputPath
          : buildMergeOutputPath(mergedItems, previous.outputFormat),
      }
    })
    setStatusMessage(`已加入 ${validItems.length} 段视频素材。`)
  }

  function applyReplaceVideoSelection(fileItem) {
    if (!fileItem?.info?.hasVideo) {
      setStatusMessage('请选择包含视频流的素材。')
      return
    }

    setReplace((previous) => ({
      ...previous,
      videoPath: fileItem.path,
      videoInfo: fileItem.info,
      replaceStartSeconds: formatSecondsInput(
        Math.min(Number(previous.replaceStartSeconds || 0) || 0, fileItem.info.durationSeconds || 0),
      ),
      outputPath: previous.outputTouched
        ? previous.outputPath
        : buildReplaceOutputPath(fileItem.path, previous.outputFormat),
    }))
    setStatusMessage('替换目标视频已载入。')
  }

  function applyReplaceAudioSelection(fileItem) {
    if (!fileItem?.info?.hasAudio) {
      setStatusMessage('请选择包含音频流的文件。')
      return
    }

    setReplace((previous) => ({
      ...previous,
      audioPath: fileItem.path,
      audioInfo: fileItem.info,
      audioStartSeconds: formatSecondsInput(
        Math.min(Number(previous.audioStartSeconds || 0) || 0, fileItem.info.durationSeconds || 0),
      ),
    }))
    setStatusMessage('替换音频已载入。')
  }

  async function handlePickConvertInput() {
    try {
      setConvert((previous) => ({ ...previous, pickingInput: true }))
      const { items, skippedCount } = await pickMediaFiles('video', true)

      if (items.length) {
        applyConvertSelection(items)
        return
      }

      if (skippedCount > 0) {
        setStatusMessage('选中的文件里没有可用的视频素材。')
      }
    } catch (error) {
      setStatusMessage(error.message || '读取视频信息失败。')
    } finally {
      setConvert((previous) => ({ ...previous, pickingInput: false }))
    }
  }

  async function handlePickMergeInputs() {
    try {
      setMerge((previous) => ({ ...previous, pickingVideos: true }))
      const { items, skippedCount } = await pickMediaFiles('video', true)

      if (items.length) {
        applyMergeSelection(items)
        return
      }

      if (skippedCount > 0) {
        setStatusMessage('选中的文件里没有可用的视频素材。')
      }
    } catch (error) {
      setStatusMessage(error.message || '读取拼接素材失败。')
    } finally {
      setMerge((previous) => ({ ...previous, pickingVideos: false }))
    }
  }

  async function handlePickReplaceVideo() {
    try {
      setReplace((previous) => ({ ...previous, pickingVideo: true }))
      const { items, skippedCount } = await pickMediaFiles('video', false)

      if (items[0]) {
        applyReplaceVideoSelection(items[0])
        return
      }

      if (skippedCount > 0) {
        setStatusMessage('选中的文件里没有可用的视频素材。')
      }
    } catch (error) {
      setStatusMessage(error.message || '读取视频素材失败。')
    } finally {
      setReplace((previous) => ({ ...previous, pickingVideo: false }))
    }
  }

  async function handlePickReplaceAudio() {
    try {
      setReplace((previous) => ({ ...previous, pickingAudio: true }))
      const { items, skippedCount } = await pickMediaFiles('audio', false)

      if (items[0]) {
        applyReplaceAudioSelection(items[0])
        return
      }

      if (skippedCount > 0) {
        setStatusMessage('选中的文件里没有可用的音频素材。')
      }
    } catch (error) {
      setStatusMessage(error.message || '读取音频素材失败。')
    } finally {
      setReplace((previous) => ({ ...previous, pickingAudio: false }))
    }
  }

  async function handleDropConvert(event) {
    try {
      const { items, skippedCount } = await inspectDroppedFiles(event, 'video')

      if (items.length) {
        applyConvertSelection(items)
        return
      }

      if (skippedCount > 0) {
        setStatusMessage('拖入的内容里没有可用的视频素材。')
      }
    } catch (error) {
      setStatusMessage(error.message || '读取拖拽文件失败。')
    }
  }

  async function handleDropMerge(event) {
    try {
      const { items, skippedCount } = await inspectDroppedFiles(event, 'video')

      if (items.length) {
        applyMergeSelection(items)
        return
      }

      if (skippedCount > 0) {
        setStatusMessage('拖入的内容里没有可用的视频素材。')
      }
    } catch (error) {
      setStatusMessage(error.message || '读取拖拽文件失败。')
    }
  }

  async function handleDropReplaceVideo(event) {
    try {
      const { items, skippedCount } = await inspectDroppedFiles(event, 'video')

      if (items[0]) {
        applyReplaceVideoSelection(items[0])
        return
      }

      if (skippedCount > 0) {
        setStatusMessage('拖入的内容里没有可用的视频素材。')
      }
    } catch (error) {
      setStatusMessage(error.message || '读取拖拽视频失败。')
    }
  }

  async function handleDropReplaceAudio(event) {
    try {
      const { items, skippedCount } = await inspectDroppedFiles(event, 'audio')

      if (items[0]) {
        applyReplaceAudioSelection(items[0])
        return
      }

      if (skippedCount > 0) {
        setStatusMessage('拖入的内容里没有可用的音频素材。')
      }
    } catch (error) {
      setStatusMessage(error.message || '读取拖拽音频失败。')
    }
  }

  async function chooseOutputPath(defaultPath, format, onApply, onLoading) {
    if (!window.videoTransform?.chooseOutputPath) {
      return
    }

    try {
      onLoading(true)
      const selectedPath = await window.videoTransform.chooseOutputPath({
        defaultPath,
        format,
      })

      if (selectedPath) {
        onApply(selectedPath)
      }
    } catch (error) {
      setStatusMessage(error.message || '选择输出路径失败。')
    } finally {
      onLoading(false)
    }
  }

  function applyConvertPreset(preset) {
    setConvert((previous) => ({
      ...previous,
      outputFormat: preset.values.outputFormat,
      videoCodec: preset.values.videoCodec,
      audioCodec: preset.values.audioCodec,
      outputPath:
        previous.outputTouched || !previous.items[previous.activeIndex]
          ? previous.outputPath
          : buildConvertOutputPath(previous.items[previous.activeIndex].path, preset.values.outputFormat),
    }))
    setStatusMessage(`已应用预设：${preset.title}`)
  }

  function moveMergeItem(index, direction) {
    setMerge((previous) => {
      const nextItems = [...previous.items]
      const targetIndex = index + direction

      if (targetIndex < 0 || targetIndex >= nextItems.length) {
        return previous
      }

      const [item] = nextItems.splice(index, 1)
      nextItems.splice(targetIndex, 0, item)

      return {
        ...previous,
        items: nextItems,
        outputPath: previous.outputTouched
          ? previous.outputPath
          : buildMergeOutputPath(nextItems, previous.outputFormat),
      }
    })
  }

  function removeMergeItem(index) {
    setMerge((previous) => {
      const nextItems = previous.items.filter((_, itemIndex) => itemIndex !== index)

      return {
        ...previous,
        items: nextItems,
        outputPath:
          previous.outputTouched
            ? previous.outputPath
            : nextItems.length
              ? buildMergeOutputPath(nextItems, previous.outputFormat)
              : '',
      }
    })
  }

  async function handleStartTask(taskType) {
    if (!window.videoTransform?.startJob) {
      setStatusMessage('当前窗口不在 Electron 环境里，无法启动任务。')
      return
    }

    if (!licenseStatus.canUse) {
      setLicensePanelOpen(true)
      setStatusMessage(licenseStatus.message || '当前授权不可用，请先激活 License。')
      return
    }

    try {
      setIsSubmitting(true)

      if (taskType === 'convert') {
        if (!activeConvertInfo || !activeConvertPath || !convert.outputPath || !ffmpegStatus.available) {
          setStatusMessage('请先选择视频文件并确认 ffmpeg 状态正常。')
          return
        }

        resetTaskDraft('convert', `${activeConvertInfo.fileName} → ${extractFileName(convert.outputPath)}`)
        await window.videoTransform.startJob({
          type: 'convert',
          inputPath: activeConvertPath,
          outputPath: convert.outputPath,
          outputFormat: convert.outputFormat,
          videoCodec: convert.videoCodec,
          audioCodec: convert.audioCodec,
          durationSeconds: activeConvertInfo.durationSeconds,
        })
        return
      }

      if (taskType === 'merge') {
        if (merge.items.length < 2 || !merge.outputPath || !ffmpegStatus.available) {
          setStatusMessage('请至少选择两个视频，并确认输出路径与 ffmpeg 状态正常。')
          return
        }

        resetTaskDraft('merge', `${merge.items.length} 段视频 → ${extractFileName(merge.outputPath)}`)
        await window.videoTransform.startJob({
          type: 'merge',
          inputPaths: merge.items.map((item) => item.path),
          outputPath: merge.outputPath,
          outputFormat: merge.outputFormat,
          videoCodec: merge.videoCodec,
          audioCodec: merge.audioCodec,
          durationSeconds: merge.items.reduce(
            (total, item) => total + (item.info.durationSeconds || 0),
            0,
          ),
        })
        return
      }

      if (!replace.videoInfo || !replace.audioInfo || !replace.outputPath || !ffmpegStatus.available) {
        setStatusMessage('请先选择视频、音频，并确认输出路径与 ffmpeg 状态正常。')
        return
      }

      const replaceStartSeconds =
        replace.replaceStartSeconds === '' ? 0 : Number(replace.replaceStartSeconds)
      const audioStartSeconds = replace.audioStartSeconds === '' ? 0 : Number(replace.audioStartSeconds)

      if (!Number.isFinite(replaceStartSeconds) || replaceStartSeconds < 0) {
        setStatusMessage('请输入合法的替换开始时间，单位为秒。')
        return
      }

      if (!Number.isFinite(audioStartSeconds) || audioStartSeconds < 0) {
        setStatusMessage('请输入合法的音频开始时间，单位为秒。')
        return
      }

      if (replaceStartSeconds > (replace.videoInfo.durationSeconds || 0)) {
        setStatusMessage('替换开始时间不能超过当前视频时长。')
        return
      }

      if (audioStartSeconds > (replace.audioInfo.durationSeconds || 0)) {
        setStatusMessage('音频开始时间不能超过当前替换音频时长。')
        return
      }

      resetTaskDraft(
        'replace',
        `${replace.videoInfo.fileName} + ${replace.audioInfo.fileName} → ${extractFileName(replace.outputPath)}`,
      )
      await window.videoTransform.startJob({
        type: 'replace',
        videoPath: replace.videoPath,
        audioPath: replace.audioPath,
        outputPath: replace.outputPath,
        outputFormat: replace.outputFormat,
        videoCodec: replace.videoCodec,
        audioCodec: replace.audioCodec,
        replaceStartSeconds,
        audioStartSeconds,
        durationSeconds: replace.videoInfo.durationSeconds,
      })
    } catch (error) {
      setTask((previous) => ({
        ...previous,
        status: 'error',
      }))
      setStatusMessage(error.message || '启动任务失败。')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleCancelTask() {
    if (!window.videoTransform?.cancelJob) {
      return
    }

    try {
      await window.videoTransform.cancelJob()
      setStatusMessage('正在取消任务...')
    } catch (error) {
      setStatusMessage(error.message || '取消任务失败。')
    }
  }

  function renderConvertWorkspace() {
    return (
      <section className="grid min-w-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.95fr)]">
        <div className="grid gap-4">
          <Card className="overflow-hidden">
            <CardHeader className="border-b border-white/6 pb-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <CardTitle>1. 输入文件</CardTitle>
                  <CardDescription>支持点击选择和真实拖拽上传，自动读取视频信息。</CardDescription>
                </div>
                <Button
                  variant="secondary"
                  className="sm:w-fit"
                  onClick={handlePickConvertInput}
                  disabled={convert.pickingInput || taskRunning}
                >
                  {convert.pickingInput ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <FolderOpen className="size-4" />
                  )}
                  {convert.pickingInput ? '读取中...' : '选择文件'}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 p-5">
              <DropZone
                isActive={dragZones.convert}
                title={
                  convert.items.length
                    ? convert.items.length === 1
                      ? activeConvertInfo?.fileName || '已选择 1 个文件'
                      : `已选择 ${convert.items.length} 个文件`
                    : '拖入或选择视频文件'
                }
                description={
                  activeConvertInfo
                    ? convert.items.length === 1
                      ? `已读取 ${formatDuration(activeConvertInfo.durationSeconds)}，接下来可以直接转换。`
                      : `当前高亮 ${activeConvertInfo.fileName}，可以继续添加素材，或在下面切换当前待转换文件。`
                    : '把视频从 Finder 拖进来就能开始测试；也可以点击这里打开系统文件选择器。'
                }
                actionLabel={convert.items.length ? '继续添加' : '浏览本地视频'}
                onClick={handlePickConvertInput}
                onDrop={handleDropConvert}
                onDragChange={(value) => setDragZone('convert', value)}
                disabled={taskRunning}
                icon={Video}
              />

              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px_180px]">
                <div className="rounded-3xl border border-white/8 bg-surface p-4">
                  <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">已选素材</p>
                  <p className="mt-2 truncate font-medium text-foreground">
                    {activeConvertInfo?.fileName || '尚未选择文件'}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {activeConvertInfo
                      ? `${formatFileSize(activeConvertInfo.sizeBytes)} · ${activeConvertInfo.width || '--'}×${activeConvertInfo.height || '--'} · ${formatCodecLabel(activeConvertInfo.videoCodec)} · ${formatDuration(activeConvertInfo.durationSeconds)}`
                      : '选择文件后这里会显示大小、分辨率和时长'}
                  </p>
                </div>
                <div className="rounded-3xl border border-white/8 bg-surface p-4">
                  <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">音频流</p>
                  <p className="mt-2 font-medium text-foreground">
                    {activeConvertInfo?.audioCodec ? formatCodecLabel(activeConvertInfo.audioCodec) : '--'}
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {activeConvertInfo?.audioSampleRate
                      ? `${Math.round(activeConvertInfo.audioSampleRate / 1000)} kHz`
                      : '选择文件后会显示采样率'}
                  </p>
                </div>
                <div className="rounded-3xl border border-white/8 bg-surface p-4">
                  <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">输出预估</p>
                  <p className="mt-2 font-medium text-foreground">
                    {estimateOutputSize(
                      activeConvertInfo?.sizeBytes,
                      convert.videoCodec === 'copy'
                        ? 1
                        : convert.videoCodec === 'h265'
                          ? 0.52
                          : convert.videoCodec === 'vp9'
                            ? 0.6
                            : 0.72,
                    )}
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {activeConvertInfo
                      ? `${formatFrameRate(activeConvertInfo.frameRate)} · ${convert.outputFormat.toUpperCase()}`
                      : '根据当前编码粗略估算'}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {convert.items.length ? (
                  convert.items.map((item, index) => (
                    <div
                      key={item.path}
                      onClick={() => setActiveConvertItem(index)}
                      onKeyDown={(event) => {
                        if ((event.key === 'Enter' || event.key === ' ') && !taskRunning) {
                          event.preventDefault()
                          setActiveConvertItem(index)
                        }
                      }}
                      role="button"
                      tabIndex={taskRunning ? -1 : 0}
                      className={`flex w-full items-center justify-between gap-3 rounded-3xl border p-4 text-left transition ${
                        index === convert.activeIndex
                          ? 'border-accent/35 bg-accent/10'
                          : 'border-white/8 bg-surface hover:border-white/12 hover:bg-white/5'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                          文件 {index + 1}
                        </p>
                        <p className="mt-2 truncate font-medium text-foreground">{item.info.fileName}</p>
                        <p className="mt-1 truncate text-sm text-muted-foreground">
                          {formatDuration(item.info.durationSeconds)} · {item.info.width || '--'}×
                          {item.info.height || '--'} · {formatCodecLabel(item.info.videoCodec)}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(event) => {
                          event.stopPropagation()
                          removeConvertItem(index)
                        }}
                        disabled={taskRunning}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))
                ) : (
                  <div className="rounded-3xl border border-white/8 bg-surface p-4 text-sm leading-6 text-muted-foreground">
                    还没有待转换文件，可以一次多选多个视频加入列表。
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 xl:grid-cols-4">
            <Card>
              <CardHeader>
                <CardTitle>2. 输出格式</CardTitle>
                <CardDescription>封装格式和目标兼容性。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Select
                  value={convert.outputFormat}
                  onValueChange={(value) =>
                    setConvert((previous) => ({
                      ...previous,
                      outputFormat: value,
                      outputPath:
                        previous.outputTouched || !previous.items[previous.activeIndex]
                          ? previous.outputPath
                          : buildConvertOutputPath(previous.items[previous.activeIndex].path, value),
                    }))
                  }
                  disabled={taskRunning}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="选择格式" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mp4">MP4</SelectItem>
                    <SelectItem value="mov">MOV</SelectItem>
                    <SelectItem value="mkv">MKV</SelectItem>
                    <SelectItem value="webm">WEBM</SelectItem>
                  </SelectContent>
                </Select>
                <div className="rounded-2xl border border-white/6 bg-white/4 p-4 text-sm leading-6 text-muted-foreground">
                  {convert.outputFormat === 'mp4'
                    ? '最稳妥的默认选项，适合浏览器、播放器和平台上传。'
                    : '已切换容器格式，某些编码组合可能由 ffmpeg 决定是否兼容。'}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>3. 编码设置</CardTitle>
                <CardDescription>视频和音频编码拆开配置。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">视频编码</label>
                  <Select
                    value={convert.videoCodec}
                    onValueChange={(value) =>
                      setConvert((previous) => ({
                        ...previous,
                        videoCodec: value,
                      }))
                    }
                    disabled={taskRunning}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="选择视频编码" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="h264">H.264</SelectItem>
                      <SelectItem value="h265">H.265 / HEVC</SelectItem>
                      <SelectItem value="vp9">VP9</SelectItem>
                      <SelectItem value="copy">直接拷贝流</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm text-muted-foreground">音频编码</label>
                  <Select
                    value={convert.audioCodec}
                    onValueChange={(value) =>
                      setConvert((previous) => ({
                        ...previous,
                        audioCodec: value,
                      }))
                    }
                    disabled={taskRunning}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="选择音频编码" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="aac">AAC</SelectItem>
                      <SelectItem value="mp3">MP3</SelectItem>
                      <SelectItem value="opus">Opus</SelectItem>
                      <SelectItem value="pcm">PCM</SelectItem>
                      <SelectItem value="copy">直接拷贝流</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>4. 输出位置</CardTitle>
                <CardDescription>文件名、目录和快捷动作。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  value={convert.outputPath}
                  onChange={(event) =>
                    setConvert((previous) => ({
                      ...previous,
                      outputTouched: true,
                      outputPath: event.target.value,
                    }))
                  }
                  placeholder="选择输入文件后自动生成"
                  disabled={taskRunning}
                />
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    className="flex-1"
                    onClick={() =>
                      chooseOutputPath(
                        convert.outputPath ||
                          buildConvertOutputPath(activeConvertPath, convert.outputFormat),
                        convert.outputFormat,
                        (selectedPath) =>
                          setConvert((previous) => ({
                            ...previous,
                            outputTouched: true,
                            outputPath: selectedPath,
                          })),
                        (loading) =>
                          setConvert((previous) => ({
                            ...previous,
                            pickingOutput: loading,
                          })),
                      )
                    }
                    disabled={!activeConvertPath || convert.pickingOutput || taskRunning}
                  >
                    {convert.pickingOutput ? '选择中...' : '浏览'}
                  </Button>
                  <Button
                    variant="ghost"
                    className="flex-1"
                    onClick={() =>
                      setConvert((previous) => ({
                        ...previous,
                        outputTouched: false,
                        outputPath: buildConvertOutputPath(
                          previous.items[previous.activeIndex]?.path,
                          previous.outputFormat,
                        ),
                      }))
                    }
                    disabled={!activeConvertPath || taskRunning}
                  >
                    自动命名
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        <div className="grid gap-4">
          <Card>
            <CardHeader>
              <CardTitle>快速预设</CardTitle>
              <CardDescription>一键切换常见导出配置。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {convertPresets.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => applyConvertPreset(preset)}
                  className={`w-full rounded-3xl border p-4 text-left transition ${
                    preset.accent
                      ? 'border-accent/30 bg-accent/10 hover:bg-accent/14'
                      : 'border-white/8 bg-white/4 hover:bg-white/6'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-foreground">{preset.title}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{preset.description}</p>
                    </div>
                    <ArrowRight className={`size-4 ${preset.accent ? 'text-accent' : 'text-muted-foreground'}`} />
                  </div>
                </button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>任务动作</CardTitle>
              <CardDescription>直接开始转换，或在处理中取消当前任务。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                className="w-full justify-between"
                onClick={() => handleStartTask('convert')}
                disabled={!activeConvertInfo || !convert.outputPath || !ffmpegStatus.available || !licenseStatus.canUse || taskRunning || isSubmitting}
              >
                <span>{isSubmitting && activeFeature === 'convert' ? '准备中...' : '开始转换'}</span>
                {isSubmitting && activeFeature === 'convert' ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Play className="size-4" />
                )}
              </Button>
              <Button
                variant="secondary"
                className="w-full justify-between"
                onClick={handleCancelTask}
                disabled={!taskRunning}
              >
                <span>取消任务</span>
                <Square className="size-4" />
              </Button>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-white/5 via-white/3 to-transparent">
            <CardHeader>
              <CardTitle>运行摘要</CardTitle>
              <CardDescription>当前选择的真实转换参数。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
              <p className="truncate" title={activeConvertPath || '未选择'}>
                输入文件：{activeConvertPath || '未选择'}
              </p>
              <p>
                输出格式：{convert.outputFormat.toUpperCase()} / 视频 {convert.videoCodec} / 音频{' '}
                {convert.audioCodec}
              </p>
              <p className="truncate" title={convert.outputPath || '未设置'}>
                输出位置：{convert.outputPath || '未设置'}
              </p>
            </CardContent>
          </Card>
        </div>
      </section>
    )
  }

  function renderMergeWorkspace() {
    return (
      <section className="grid min-w-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.95fr)]">
        <div className="grid gap-4">
          <Card className="overflow-hidden">
            <CardHeader className="border-b border-white/6 pb-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <CardTitle>1. 拼接素材</CardTitle>
                  <CardDescription>拖入两个或更多视频，按列表顺序导出为一个文件。</CardDescription>
                </div>
                <Button
                  variant="secondary"
                  className="sm:w-fit"
                  onClick={handlePickMergeInputs}
                  disabled={merge.pickingVideos || taskRunning}
                >
                  {merge.pickingVideos ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <FolderOpen className="size-4" />
                  )}
                  {merge.pickingVideos ? '读取中...' : '添加视频'}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 p-5">
              <DropZone
                isActive={dragZones.merge}
                title={merge.items.length ? `已选择 ${merge.items.length} 段视频` : '拖入多个视频文件'}
                description={
                  merge.items.length
                    ? '可以继续拖入素材追加到列表，或者在下面调整顺序。'
                    : '第一版支持真实拖拽；拼接顺序默认就是你现在看到的列表顺序。'
                }
                actionLabel={merge.items.length ? '继续添加' : '浏览本地视频'}
                onClick={handlePickMergeInputs}
                onDrop={handleDropMerge}
                onDragChange={(value) => setDragZone('merge', value)}
                disabled={taskRunning}
                icon={ScissorsLineDashed}
              />

              <div className="space-y-3">
                {merge.items.length ? (
                  merge.items.map((item, index) => (
                    <div key={item.path} className="rounded-3xl border border-white/8 bg-surface p-4">
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <div className="min-w-0">
                          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                            片段 {index + 1}
                          </p>
                          <p className="mt-2 truncate font-medium text-foreground">{item.info.fileName}</p>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {formatDuration(item.info.durationSeconds)} · {item.info.width || '--'}×
                            {item.info.height || '--'} · {formatCodecLabel(item.info.videoCodec)}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => moveMergeItem(index, -1)}
                            disabled={index === 0 || taskRunning}
                          >
                            <ArrowUp className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => moveMergeItem(index, 1)}
                            disabled={index === merge.items.length - 1 || taskRunning}
                          >
                            <ArrowDown className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => removeMergeItem(index)}
                            disabled={taskRunning}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-3xl border border-white/8 bg-surface p-4 text-sm leading-6 text-muted-foreground">
                    还没有拼接素材，先拖入两个视频试试看。
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 xl:grid-cols-5">
            <Card>
              <CardHeader>
                <CardTitle>2. 输出格式</CardTitle>
                <CardDescription>拼接后的目标容器。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Select
                  value={merge.outputFormat}
                  onValueChange={(value) =>
                    setMerge((previous) => ({
                      ...previous,
                      outputFormat: value,
                      outputPath:
                        previous.outputTouched || !previous.items.length
                          ? previous.outputPath
                          : buildMergeOutputPath(previous.items, value),
                    }))
                  }
                  disabled={taskRunning}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="选择格式" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mp4">MP4</SelectItem>
                    <SelectItem value="mov">MOV</SelectItem>
                    <SelectItem value="mkv">MKV</SelectItem>
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>3. 编码策略</CardTitle>
                  <CardDescription>拼接时会统一重编码，保证时间轴更稳定。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Select
                  value={merge.videoCodec}
                  onValueChange={(value) =>
                    setMerge((previous) => ({
                      ...previous,
                      videoCodec: value,
                    }))
                  }
                  disabled={taskRunning}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="视频编码" />
                  </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="h264">H.264</SelectItem>
                      <SelectItem value="h265">H.265 / HEVC</SelectItem>
                    </SelectContent>
                  </Select>
                <Select
                  value={merge.audioCodec}
                  onValueChange={(value) =>
                    setMerge((previous) => ({
                      ...previous,
                      audioCodec: value,
                    }))
                  }
                  disabled={taskRunning}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="音频编码" />
                  </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="aac">AAC</SelectItem>
                      <SelectItem value="mp3">MP3</SelectItem>
                    </SelectContent>
                  </Select>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>4. 输出位置</CardTitle>
                <CardDescription>默认以第一段素材所在目录命名。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  value={merge.outputPath}
                  onChange={(event) =>
                    setMerge((previous) => ({
                      ...previous,
                      outputTouched: true,
                      outputPath: event.target.value,
                    }))
                  }
                  placeholder="选择素材后自动生成"
                  disabled={taskRunning}
                />
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    className="flex-1"
                    onClick={() =>
                      chooseOutputPath(
                        merge.outputPath || buildMergeOutputPath(merge.items, merge.outputFormat),
                        merge.outputFormat,
                        (selectedPath) =>
                          setMerge((previous) => ({
                            ...previous,
                            outputTouched: true,
                            outputPath: selectedPath,
                          })),
                        (loading) =>
                          setMerge((previous) => ({
                            ...previous,
                            pickingOutput: loading,
                          })),
                      )
                    }
                    disabled={!merge.items.length || merge.pickingOutput || taskRunning}
                  >
                    {merge.pickingOutput ? '选择中...' : '浏览'}
                  </Button>
                  <Button
                    variant="ghost"
                    className="flex-1"
                    onClick={() =>
                      setMerge((previous) => ({
                        ...previous,
                        outputTouched: false,
                        outputPath: buildMergeOutputPath(previous.items, previous.outputFormat),
                      }))
                    }
                    disabled={!merge.items.length || taskRunning}
                  >
                    自动命名
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        <div className="grid gap-4">
          <Card>
            <CardHeader>
              <CardTitle>拼接提示</CardTitle>
              <CardDescription>当前实现会先统一素材参数，再做时间轴拼接。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
              <p>每段视频会先对齐到统一的分辨率、帧率和音频采样参数，再进入最终拼接。</p>
              <p>这样做会比直接拼容器更稳，尤其能减少总时长对不上的情况。</p>
              <p>默认建议保留 H.264 + AAC；如果更想压缩体积，可以切到 H.265。</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>任务动作</CardTitle>
              <CardDescription>按当前列表顺序拼接导出。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                className="w-full justify-between"
                onClick={() => handleStartTask('merge')}
                disabled={merge.items.length < 2 || !merge.outputPath || !ffmpegStatus.available || !licenseStatus.canUse || taskRunning || isSubmitting}
              >
                <span>{isSubmitting && activeFeature === 'merge' ? '准备中...' : '开始拼接'}</span>
                {isSubmitting && activeFeature === 'merge' ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Play className="size-4" />
                )}
              </Button>
              <Button
                variant="secondary"
                className="w-full justify-between"
                onClick={handleCancelTask}
                disabled={!taskRunning}
              >
                <span>取消任务</span>
                <Square className="size-4" />
              </Button>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-white/5 via-white/3 to-transparent">
            <CardHeader>
              <CardTitle>运行摘要</CardTitle>
              <CardDescription>当前拼接队列和导出配置。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
              <p>素材数量：{merge.items.length} 段</p>
              <p>
                输出格式：{merge.outputFormat.toUpperCase()} / 视频 {merge.videoCodec} / 音频{' '}
                {merge.audioCodec}
              </p>
              <p className="truncate" title={merge.outputPath || '未设置'}>
                输出位置：{merge.outputPath || '未设置'}
              </p>
            </CardContent>
          </Card>
        </div>
      </section>
    )
  }

  function renderReplaceWorkspace() {
    return (
      <section className="grid min-w-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.95fr)]">
        <div className="grid gap-4">
          <Card className="overflow-hidden">
            <CardHeader className="border-b border-white/6 pb-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <CardTitle>1. 输入素材</CardTitle>
                  <CardDescription>选择要保留画面的目标视频，以及用于替换的新音频。</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 p-5 lg:grid-cols-2">
              <div className="space-y-4">
                <Button
                  variant="secondary"
                  className="w-full justify-start"
                  onClick={handlePickReplaceVideo}
                  disabled={replace.pickingVideo || taskRunning}
                >
                  {replace.pickingVideo ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <Video className="size-4" />
                  )}
                  {replace.pickingVideo ? '读取视频中...' : '选择目标视频'}
                </Button>
                <DropZone
                  isActive={dragZones.replaceVideo}
                  title={replace.videoInfo ? replace.videoInfo.fileName : '拖入目标视频'}
                  description={
                    replace.videoInfo
                      ? `${formatDuration(replace.videoInfo.durationSeconds)} · ${replace.videoInfo.width || '--'}×${replace.videoInfo.height || '--'}`
                      : '这里放要保留画面的那个视频。'
                  }
                  actionLabel="选择视频"
                  onClick={handlePickReplaceVideo}
                  onDrop={handleDropReplaceVideo}
                  onDragChange={(value) => setDragZone('replaceVideo', value)}
                  disabled={taskRunning}
                  icon={Video}
                />
              </div>
              <div className="space-y-4">
                <Button
                  variant="secondary"
                  className="w-full justify-start"
                  onClick={handlePickReplaceAudio}
                  disabled={replace.pickingAudio || taskRunning}
                >
                  {replace.pickingAudio ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <Music4 className="size-4" />
                  )}
                  {replace.pickingAudio ? '读取音频中...' : '选择替换音频'}
                </Button>
                <DropZone
                  isActive={dragZones.replaceAudio}
                  title={replace.audioInfo ? replace.audioInfo.fileName : '拖入新音频'}
                  description={
                    replace.audioInfo
                      ? `${formatDuration(replace.audioInfo.durationSeconds)} · ${formatCodecLabel(replace.audioInfo.audioCodec)}`
                      : '支持音频文件，也接受包含音频流的视频素材。'
                  }
                  actionLabel="选择音频"
                  onClick={handlePickReplaceAudio}
                  onDrop={handleDropReplaceAudio}
                  onDragChange={(value) => setDragZone('replaceAudio', value)}
                  disabled={taskRunning}
                  icon={Music4}
                />
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>2. 输出格式</CardTitle>
                <CardDescription>替换后的导出容器。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Select
                  value={replace.outputFormat}
                  onValueChange={(value) =>
                    setReplace((previous) => ({
                      ...previous,
                      outputFormat: value,
                      outputPath:
                        previous.outputTouched || !previous.videoPath
                          ? previous.outputPath
                          : buildReplaceOutputPath(previous.videoPath, value),
                    }))
                  }
                  disabled={taskRunning}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="选择格式" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mp4">MP4</SelectItem>
                    <SelectItem value="mov">MOV</SelectItem>
                    <SelectItem value="mkv">MKV</SelectItem>
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>3. 流策略</CardTitle>
                <CardDescription>默认保留画面，重新编码音频。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Select
                  value={replace.videoCodec}
                  onValueChange={(value) =>
                    setReplace((previous) => ({
                      ...previous,
                      videoCodec: value,
                    }))
                  }
                  disabled={taskRunning}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="视频编码" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="copy">保留原视频流</SelectItem>
                    <SelectItem value="h264">重新编码为 H.264</SelectItem>
                    <SelectItem value="h265">重新编码为 H.265</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={replace.audioCodec}
                  onValueChange={(value) =>
                    setReplace((previous) => ({
                      ...previous,
                      audioCodec: value,
                    }))
                  }
                  disabled={taskRunning}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="音频编码" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="aac">AAC</SelectItem>
                    <SelectItem value="mp3">MP3</SelectItem>
                    <SelectItem value="opus">Opus</SelectItem>
                    <SelectItem value="pcm">PCM</SelectItem>
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>4. 开始替换时间</CardTitle>
                <CardDescription>从视频的这个时间点开始接入新音频。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  type="number"
                  min="0"
                  step="0.1"
                  value={replace.replaceStartSeconds}
                  onChange={(event) =>
                    setReplace((previous) => ({
                      ...previous,
                      replaceStartSeconds: event.target.value,
                    }))
                  }
                  placeholder="0"
                  disabled={!replace.videoInfo || taskRunning}
                />
                <div className="rounded-2xl border border-white/6 bg-white/4 p-4 text-sm leading-6 text-muted-foreground">
                  {replace.videoInfo
                    ? `当前视频时长 ${formatDuration(replace.videoInfo.durationSeconds)}。0 秒表示从开头整段替换。`
                    : '先选择目标视频，再设置从第几秒开始替换。'}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>5. 音频开始时间</CardTitle>
                <CardDescription>从新音频的这个时间点开始取样。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  type="number"
                  min="0"
                  step="0.1"
                  value={replace.audioStartSeconds}
                  onChange={(event) =>
                    setReplace((previous) => ({
                      ...previous,
                      audioStartSeconds: event.target.value,
                    }))
                  }
                  placeholder="0"
                  disabled={!replace.audioInfo || taskRunning}
                />
                <div className="rounded-2xl border border-white/6 bg-white/4 p-4 text-sm leading-6 text-muted-foreground">
                  {replace.audioInfo
                    ? `当前替换音频时长 ${formatDuration(replace.audioInfo.durationSeconds)}。0 秒表示从音频开头开始取。`
                    : '先选择替换音频，再设置从第几秒开始取音频。'}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>6. 输出位置</CardTitle>
                <CardDescription>默认在原视频目录旁边生成新文件。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  value={replace.outputPath}
                  onChange={(event) =>
                    setReplace((previous) => ({
                      ...previous,
                      outputTouched: true,
                      outputPath: event.target.value,
                    }))
                  }
                  placeholder="选择视频后自动生成"
                  disabled={taskRunning}
                />
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    className="flex-1"
                    onClick={() =>
                      chooseOutputPath(
                        replace.outputPath || buildReplaceOutputPath(replace.videoPath, replace.outputFormat),
                        replace.outputFormat,
                        (selectedPath) =>
                          setReplace((previous) => ({
                            ...previous,
                            outputTouched: true,
                            outputPath: selectedPath,
                          })),
                        (loading) =>
                          setReplace((previous) => ({
                            ...previous,
                            pickingOutput: loading,
                          })),
                      )
                    }
                    disabled={!replace.videoPath || replace.pickingOutput || taskRunning}
                  >
                    {replace.pickingOutput ? '选择中...' : '浏览'}
                  </Button>
                  <Button
                    variant="ghost"
                    className="flex-1"
                    onClick={() =>
                      setReplace((previous) => ({
                        ...previous,
                        outputTouched: false,
                        outputPath: buildReplaceOutputPath(previous.videoPath, previous.outputFormat),
                      }))
                    }
                    disabled={!replace.videoPath || taskRunning}
                  >
                    自动命名
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        <div className="grid gap-4">
          <Card>
            <CardHeader>
              <CardTitle>替换提示</CardTitle>
              <CardDescription>当前逻辑会优先保持视频长度稳定，并支持局部替换音频。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
              <p>开始替换时间控制视频从哪里开始被替换，音频开始时间控制新音频从哪里开始取样。</p>
              <p>开始时间之前会保留原视频音频；如果原视频没有音轨，则会自动补静音。</p>
              <p>若新音频短于视频剩余时长，系统会自动补静音到视频长度。</p>
              <p>若新音频长于视频剩余时长，导出会在视频结束时截断。</p>
              <p>默认建议保留原视频流，仅重新编码音频，速度会更快。</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>任务动作</CardTitle>
              <CardDescription>开始替换当前视频的音轨。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                className="w-full justify-between"
                onClick={() => handleStartTask('replace')}
                disabled={!replace.videoInfo || !replace.audioInfo || !replace.outputPath || !ffmpegStatus.available || !licenseStatus.canUse || taskRunning || isSubmitting}
              >
                <span>{isSubmitting && activeFeature === 'replace' ? '准备中...' : '开始替换'}</span>
                {isSubmitting && activeFeature === 'replace' ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Play className="size-4" />
                )}
              </Button>
              <Button
                variant="secondary"
                className="w-full justify-between"
                onClick={handleCancelTask}
                disabled={!taskRunning}
              >
                <span>取消任务</span>
                <Square className="size-4" />
              </Button>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-white/5 via-white/3 to-transparent">
            <CardHeader>
              <CardTitle>运行摘要</CardTitle>
              <CardDescription>当前视频与音频替换配置。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
              <p className="truncate" title={replace.videoInfo?.fileName || '未选择'}>
                目标视频：{replace.videoInfo?.fileName || '未选择'}
              </p>
              <p className="truncate" title={replace.audioInfo?.fileName || '未选择'}>
                替换音频：{replace.audioInfo?.fileName || '未选择'}
              </p>
              <p>开始替换：{replace.replaceStartSeconds === '' ? '0' : replace.replaceStartSeconds} 秒</p>
              <p>音频起点：{replace.audioStartSeconds === '' ? '0' : replace.audioStartSeconds} 秒</p>
              <p>
                输出格式：{replace.outputFormat.toUpperCase()} / 视频 {replace.videoCodec} / 音频{' '}
                {replace.audioCodec}
              </p>
            </CardContent>
          </Card>
        </div>
      </section>
    )
  }

  const renderWorkspace =
    activeFeature === 'convert'
      ? renderConvertWorkspace
      : activeFeature === 'merge'
        ? renderMergeWorkspace
        : renderReplaceWorkspace

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(53,194,255,0.16),_transparent_32%),radial-gradient(circle_at_bottom_right,_rgba(255,184,77,0.12),_transparent_30%)]" />

      <main className="relative mx-auto flex min-h-screen w-full max-w-[1600px] flex-col px-4 py-4 sm:px-6 lg:px-8">
        <section className="grid flex-1 gap-4 lg:grid-cols-[272px_minmax(0,1fr)]">
          <aside className="rounded-[28px] border border-border/70 bg-panel/95 p-4 shadow-[0_28px_80px_rgba(0,0,0,0.35)] backdrop-blur">
            <div className="flex h-full flex-col">
              <div className="flex items-center gap-3 rounded-3xl border border-white/8 bg-white/5 px-3 py-3">
                <div className="flex size-11 items-center justify-center rounded-2xl bg-accent/15 text-accent">
                  <Film className="size-5" />
                </div>
                <div>
                  <p className="font-heading text-lg font-semibold tracking-tight text-foreground">
                    Video Transform
                  </p>
                  <p className="text-sm text-muted-foreground">Electron + FFmpeg 工作台</p>
                </div>
              </div>

              <nav className="mt-6 space-y-2">
                {features.map((feature) => {
                  const ItemIcon = feature.icon

                  return (
                    <button
                      key={feature.key}
                      type="button"
                      onClick={() => setActiveFeature(feature.key)}
                      className={`group flex w-full items-start gap-3 rounded-3xl border px-3 py-3 text-left transition ${
                        feature.key === activeFeature
                          ? 'border-accent/40 bg-accent/12 text-foreground shadow-[0_20px_45px_rgba(53,194,255,0.16)]'
                          : 'border-transparent bg-transparent text-muted-foreground hover:border-white/8 hover:bg-white/4 hover:text-foreground'
                      }`}
                    >
                      <div
                        className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-2xl ${
                          feature.key === activeFeature
                            ? 'bg-accent text-accent-foreground'
                            : 'bg-white/6 text-muted-foreground group-hover:text-foreground'
                        }`}
                      >
                        <ItemIcon className="size-[18px]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">{feature.title}</span>
                          <Badge variant={feature.key === activeFeature ? 'accent' : 'secondary'}>
                            {feature.badge}
                          </Badge>
                        </div>
                        <p className="mt-1 text-sm leading-5 text-muted-foreground">{feature.subtitle}</p>
                      </div>
                    </button>
                  )
                })}
              </nav>

              <Separator className="my-5" />

              <div className="mb-4 space-y-3 rounded-[26px] border border-white/6 bg-surface/70 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {licenseStatus.canUse ? (
                      <ShieldCheck className="size-4 text-emerald-300" />
                    ) : (
                      <LockKeyhole className="size-4 text-amber-300" />
                    )}
                    <p className="font-medium text-foreground">License</p>
                  </div>
                  <Badge
                    variant={
                      licenseStatus.mode === 'licensed' || licenseStatus.mode === 'development'
                        ? 'accent'
                        : licenseStatus.canUse
                          ? 'secondary'
                          : 'outline'
                    }
                  >
                    {licenseLoading
                      ? '检查中'
                      : licenseStatus.mode === 'licensed'
                        ? licenseStatus.isOfflineGrace
                          ? '离线宽限'
                          : '已激活'
                        : licenseStatus.mode === 'development'
                          ? '开发模式'
                          : licenseStatus.mode === 'open'
                            ? '未启用'
                          : licenseStatus.canUse
                            ? `试用 ${licenseStatus.trialDaysRemaining} 天`
                            : '已锁定'}
                  </Badge>
                </div>
                <div className="rounded-2xl border border-white/6 bg-black/15 p-3 text-sm leading-6 text-muted-foreground">
                  <p>{licenseLoading ? '正在检查授权状态...' : licenseStatus.message}</p>
                  {licenseStatus.licenseKeyMasked ? (
                    <p className="mt-2 text-foreground">授权码：{licenseStatus.licenseKeyMasked}</p>
                  ) : null}
                  {licenseStatus.planName ? (
                    <p className="mt-2">套餐：{licenseStatus.planName}</p>
                  ) : null}
                  {licenseStatus.lastValidatedAt ? (
                    <p className="mt-2">最近校验：{formatDateTime(licenseStatus.lastValidatedAt)}</p>
                  ) : null}
                </div>
                <div className="flex gap-2">
                  <Button
                    variant={licensePanelOpen ? 'secondary' : 'ghost'}
                    className="flex-1"
                    onClick={() => setLicensePanelOpen((previous) => !previous)}
                  >
                    {licenseActivationAvailable ? '管理授权' : '查看说明'}
                  </Button>
                  {licenseActivationAvailable ? (
                    <Button
                      variant="ghost"
                      className="flex-1"
                      onClick={() => handleRefreshLicense(true)}
                      disabled={licenseLoading || licenseSubmitting}
                    >
                      <RefreshCw className="size-4" />
                      刷新
                    </Button>
                  ) : null}
                </div>

                {licensePanelOpen ? (
                  <div className="space-y-3 rounded-2xl border border-white/6 bg-black/15 p-3">
                    {licenseActivationAvailable ? (
                      <>
                        <div>
                          <p className="text-sm font-medium text-foreground">授权码激活</p>
                          <p className="mt-1 text-sm leading-6 text-muted-foreground">
                            当前仍保留在线授权入口。激活成功后会保存本机状态，并支持离线宽限期。
                          </p>
                        </div>
                        <Input
                          value={licenseKeyInput}
                          onChange={(event) => setLicenseKeyInput(event.target.value)}
                          placeholder="输入你的 License Key"
                          disabled={licenseSubmitting}
                        />
                        <div className="grid gap-2">
                          <Button
                            className="w-full justify-between"
                            onClick={handleActivateLicense}
                            disabled={licenseSubmitting}
                          >
                            <span>{licenseSubmitting ? '激活中...' : '激活当前设备'}</span>
                            {licenseSubmitting ? (
                              <LoaderCircle className="size-4 animate-spin" />
                            ) : (
                              <ShieldEllipsis className="size-4" />
                            )}
                          </Button>
                          {licenseStatus.licenseKeyPresent ? (
                            <Button
                              variant="secondary"
                              className="w-full"
                              onClick={handleClearLicense}
                              disabled={licenseSubmitting}
                            >
                              移除本机授权
                            </Button>
                          ) : null}
                        </div>
                        <div className="rounded-2xl border border-white/6 bg-white/4 px-3 py-3 text-xs leading-6 text-muted-foreground">
                          已检测到授权服务配置。后续如果要切换成你自己的后端，只需要把主进程校验逻辑改成请求你的接口即可。
                        </div>
                      </>
                    ) : (
                      <div className="space-y-3">
                        <div>
                          <p className="text-sm font-medium text-foreground">授权功能暂时搁置</p>
                          <p className="mt-1 text-sm leading-6 text-muted-foreground">
                            目前已经保留好桌面端授权结构，但默认不再拦截功能使用，方便我们先把核心视频能力继续做完。
                          </p>
                        </div>
                        <div className="rounded-2xl border border-white/6 bg-white/4 px-3 py-3 text-xs leading-6 text-muted-foreground">
                          后续如果要恢复在线授权：
                          1. 把环境变量 `VIDEO_TRANSFORM_LICENSE_PROVIDER` 改成 `keygen` 或未来的 `custom`。
                          2. 在主进程里把授权校验改成请求你自己的后端接口。
                          3. 再决定是否重新打开功能门禁。
                        </div>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              <div className="space-y-3 rounded-[26px] border border-white/6 bg-surface/70 p-4">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-foreground">最近任务</p>
                  <Badge variant="outline">{recentTasks.length}</Badge>
                </div>
                <div className="space-y-3 text-sm">
                  {recentTasks.length ? (
                    recentTasks.map((item) => (
                      <div key={`${item.name}-${item.state}`} className="rounded-2xl border border-white/6 bg-black/15 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-foreground">{item.name}</span>
                          <span
                            className={
                              item.state === '完成'
                                ? 'text-emerald-300'
                                : item.state === '处理中'
                                  ? 'text-accent'
                                  : item.state === '失败'
                                    ? 'text-rose-300'
                                    : 'text-amber-300'
                            }
                          >
                            {item.state}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-muted-foreground" title={item.detail}>
                          {item.detail}
                        </p>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-2xl border border-white/6 bg-black/15 p-3 text-muted-foreground">
                      还没有最近任务，先跑一个试试看。
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-auto rounded-[26px] border border-white/8 bg-gradient-to-br from-accent/16 via-accent/6 to-transparent p-4">
                <div className="flex items-center gap-2 text-sm text-accent">
                  <Sparkles className="size-4" />
                  FFmpeg Status
                </div>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {systemLoading
                    ? '正在检测 ffmpeg...'
                    : ffmpegStatus.available
                      ? ffmpegStatus.versionLine
                      : ffmpegStatus.error || '没有找到 ffmpeg。'}
                </p>
              </div>
            </div>
          </aside>

          <section className="flex min-w-0 flex-col gap-4">
            <header className="rounded-[28px] border border-border/70 bg-panel/95 px-5 py-5 shadow-[0_24px_70px_rgba(0,0,0,0.22)] backdrop-blur">
              <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <Badge variant="outline" className="gap-2">
                      <LayoutGrid className="size-3.5" />
                      Workspace
                    </Badge>
                    <Badge variant="secondary">A + B 结构</Badge>
                    <Badge variant="secondary">shadcn/ui</Badge>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex size-12 items-center justify-center rounded-2xl bg-accent/15 text-accent">
                      <ActiveIcon className="size-5" />
                    </div>
                    <div>
                      <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                        {activeFeatureMeta.title}
                      </h1>
                      <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
                        {createFeatureNote(activeFeature)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3 xl:w-[520px]">
                  <Card className="bg-white/3">
                    <CardContent className="p-4">
                      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">当前版本</p>
                      <p className="mt-2 font-heading text-2xl text-foreground">v0.3.0</p>
                    </CardContent>
                  </Card>
                  <Card className="bg-white/3">
                    <CardContent className="p-4">
                      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">任务状态</p>
                      <p className="mt-2 font-heading text-2xl text-foreground">
                        {taskRunning ? '运行中' : task.status === 'completed' ? '已完成' : '待命'}
                      </p>
                    </CardContent>
                  </Card>
                  <Card className="bg-white/3">
                    <CardContent className="p-4">
                      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">运行环境</p>
                      <p className="mt-2 font-heading text-2xl text-foreground">{appVersion}</p>
                    </CardContent>
                  </Card>
                </div>
              </div>

              <div className="mt-4 flex items-start gap-3 rounded-3xl border border-white/8 bg-white/4 px-4 py-4">
                {ffmpegStatus.available ? (
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-300" />
                ) : (
                  <AlertCircle className="mt-0.5 size-5 shrink-0 text-amber-300" />
                )}
                <div>
                  <p className="font-medium text-foreground">当前提示</p>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">{statusMessage}</p>
                </div>
              </div>
            </header>

            {licenseBlocked ? (
              <Card className="border-amber-300/20 bg-[linear-gradient(180deg,rgba(255,184,77,0.12),rgba(255,184,77,0.04))]">
                <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-start gap-3">
                    <LockKeyhole className="mt-0.5 size-5 shrink-0 text-amber-300" />
                    <div>
                      <p className="font-medium text-foreground">当前已进入授权门禁</p>
                      <p className="mt-1 text-sm leading-6 text-muted-foreground">
                        {licenseStatus.message || '试用期已结束，请输入有效授权码继续使用。'}
                      </p>
                      <p className="mt-2 text-sm text-muted-foreground">
                        试用剩余：{licenseStatus.trialDaysRemaining} 天 · 最近校验：
                        {formatDateTime(licenseStatus.lastValidatedAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => setLicensePanelOpen(true)}>
                      打开授权面板
                    </Button>
                    <Button variant="ghost" onClick={() => handleRefreshLicense(true)}>
                      重新校验
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : null}

            {renderWorkspace()}

            <footer className="rounded-[28px] border border-border/70 bg-panel/95 p-5 shadow-[0_24px_70px_rgba(0,0,0,0.2)] backdrop-blur">
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.55fr)]">
                <div className="space-y-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-heading text-xl font-semibold text-foreground">当前任务进度</p>
                      <p className="mt-1 truncate text-sm text-muted-foreground" title={task.label || '尚未启动任务'}>
                        {task.label || '尚未启动任务'}
                        {task.outputPath ? <span className="mx-1 text-white/20">→</span> : null}
                        {task.outputPath ? (
                          <span title={extractFileName(task.outputPath)}>{extractFileName(task.outputPath)}</span>
                        ) : (
                          ''
                        )}
                      </p>
                    </div>
                    <Badge
                      variant={
                        task.status === 'completed'
                          ? 'accent'
                          : task.status === 'error'
                            ? 'outline'
                            : 'secondary'
                      }
                      className="w-fit"
                    >
                      {task.status === 'running' || task.status === 'starting'
                        ? '处理中'
                        : task.status === 'completed'
                          ? '已完成'
                          : task.status === 'error'
                            ? '失败'
                            : task.status === 'cancelled'
                              ? '已取消'
                              : '待命'}
                    </Badge>
                  </div>

                  <Progress value={task.progress} />

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-2xl border border-white/8 bg-surface p-4">
                      <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">进度</p>
                      <p className="mt-2 font-heading text-3xl text-foreground">
                        {Math.round(task.progress)}%
                      </p>
                    </div>
                    <div className="rounded-2xl border border-white/8 bg-surface p-4">
                      <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">速率 / fps</p>
                      <p className="mt-2 font-heading text-3xl text-foreground">
                        {task.speed || task.fps || '--'}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-white/8 bg-surface p-4">
                      <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">预计剩余</p>
                      <p className="mt-2 font-heading text-3xl text-foreground">
                        {task.etaSeconds != null ? formatDuration(task.etaSeconds) : '--:--'}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-[24px] border border-white/8 bg-black/25 p-4">
                    <p className="font-medium text-foreground">FFmpeg 实时日志</p>
                    <div className="mt-3 space-y-2 font-mono text-sm text-muted-foreground">
                      <p className="break-all text-white/70">
                        {task.commandPreview || '开始任务后，这里会显示真实的 ffmpeg 命令。'}
                      </p>
                      {task.logs.length ? (
                        task.logs.map((line, index) => (
                          <p key={`${line}-${index}`} className="break-all">
                            {line}
                          </p>
                        ))
                      ) : (
                        <p>日志会在任务开始后滚动显示。</p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-4 rounded-[24px] border border-white/8 bg-surface p-4">
                  <div>
                    <p className="font-medium text-foreground">队列摘要</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      三个功能现在共用同一套底部任务区和取消逻辑。
                    </p>
                  </div>
                  <div className="space-y-3 text-sm">
                    <div className="flex items-center justify-between rounded-2xl border border-white/6 bg-white/4 px-4 py-3">
                      <span className="text-foreground">正在处理</span>
                      <span className="text-accent">{taskRunning ? '1 项' : '0 项'}</span>
                    </div>
                    <div className="flex items-center justify-between rounded-2xl border border-white/6 bg-white/4 px-4 py-3">
                      <span className="text-foreground">等待队列</span>
                      <span className="text-amber-300">0 项</span>
                    </div>
                    <div className="rounded-2xl border border-white/6 bg-white/4 px-4 py-3">
                      <p className="text-foreground">输出结果</p>
                      <p className="mt-1 text-muted-foreground">
                        {task.outputInfo
                          ? `${formatFileSize(task.outputInfo.sizeBytes)} · ${task.outputInfo.width || '--'}×${task.outputInfo.height || '--'}`
                          : task.outputPath || '完成后会在这里展示导出摘要'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </footer>
          </section>
        </section>
      </main>
    </div>
  )
}

export default App
