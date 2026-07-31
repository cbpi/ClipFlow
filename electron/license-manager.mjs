import { app } from 'electron'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const LICENSE_STATE_VERSION = 1
const REVALIDATE_AFTER_HOURS = 12
const REQUEST_TIMEOUT_MS = 8000
const KEYGEN_API_BASE_URL = 'https://api.keygen.sh/v1'

function normalizeProviderMode(value) {
  const normalizedValue = String(value || '')
    .trim()
    .toLowerCase()

  if (normalizedValue === 'keygen' || normalizedValue === 'custom') {
    return normalizedValue
  }

  return 'none'
}

function getLicenseConfig() {
  const providerMode = normalizeProviderMode(process.env.VIDEO_TRANSFORM_LICENSE_PROVIDER)
  const accountId = process.env.VIDEO_TRANSFORM_KEYGEN_ACCOUNT_ID || ''

  return {
    provider: providerMode === 'keygen' ? 'keygen' : providerMode,
    providerMode,
    accountId,
    trialDays: Number(process.env.VIDEO_TRANSFORM_TRIAL_DAYS || 7),
    offlineGraceDays: Number(process.env.VIDEO_TRANSFORM_OFFLINE_GRACE_DAYS || 7),
    bypass: process.env.VIDEO_TRANSFORM_DISABLE_LICENSE === '1',
    activationReady: providerMode === 'keygen' && Boolean(accountId),
  }
}

function createDefaultState() {
  return {
    version: LICENSE_STATE_VERSION,
    trial: {
      startedAt: '',
    },
    license: {
      key: '',
      id: '',
      machineId: '',
      lastValidatedAt: '',
      graceExpiresAt: '',
      expiresAt: '',
      ownerName: '',
      planName: '',
      status: '',
      message: '',
    },
  }
}

function getStateFilePath() {
  return path.join(app.getPath('userData'), 'license-state.json')
}

async function readState() {
  const stateFilePath = getStateFilePath()

  try {
    const raw = await fs.readFile(stateFilePath, 'utf8')
    const parsed = JSON.parse(raw)

    return {
      ...createDefaultState(),
      ...parsed,
      trial: {
        ...createDefaultState().trial,
        ...(parsed?.trial || {}),
      },
      license: {
        ...createDefaultState().license,
        ...(parsed?.license || {}),
      },
    }
  } catch {
    return createDefaultState()
  }
}

async function writeState(state) {
  const stateFilePath = getStateFilePath()
  await fs.mkdir(path.dirname(stateFilePath), { recursive: true })
  await fs.writeFile(stateFilePath, JSON.stringify(state, null, 2), 'utf8')
}

function addDays(date, amount) {
  return new Date(date.getTime() + amount * 24 * 60 * 60 * 1000)
}

function addHours(date, amount) {
  return new Date(date.getTime() + amount * 60 * 60 * 1000)
}

function isTimestampExpired(value, now = new Date()) {
  if (!value) {
    return true
  }

  const timestamp = new Date(value)
  return Number.isNaN(timestamp.getTime()) || timestamp <= now
}

function getMachineFingerprint() {
  const interfaces = os.networkInterfaces()
  const macAddresses = Object.values(interfaces)
    .flat()
    .filter(Boolean)
    .filter((item) => !item.internal && item.mac && item.mac !== '00:00:00:00:00:00')
    .map((item) => item.mac)
    .sort()

  const rawFingerprint = [
    os.platform(),
    os.arch(),
    os.hostname(),
    macAddresses.join(','),
  ].join('|')

  return createHash('sha256').update(rawFingerprint).digest('hex')
}

function getMachineName() {
  return `${os.hostname()} (${os.platform()}-${os.arch()})`
}

function maskLicenseKey(key) {
  if (!key) {
    return ''
  }

  const compact = key.replace(/\s+/g, '')

  if (compact.length <= 8) {
    return compact
  }

  return `${compact.slice(0, 6)}...${compact.slice(-4)}`
}

function calculateTrialDaysRemaining(startedAt, trialDays, now = new Date()) {
  if (!startedAt) {
    return trialDays
  }

  const trialEnd = addDays(new Date(startedAt), trialDays)
  const remainingMs = trialEnd.getTime() - now.getTime()

  if (remainingMs <= 0) {
    return 0
  }

  return Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)))
}

function createLicenseStatus(state, overrides = {}) {
  const config = getLicenseConfig()
  const now = new Date()
  const trialStartedAt = state.trial.startedAt || now.toISOString()
  const trialEndsAt = addDays(new Date(trialStartedAt), config.trialDays).toISOString()
  const trialDaysRemaining = calculateTrialDaysRemaining(trialStartedAt, config.trialDays, now)
  const licenseKey = state.license.key || ''
  const graceExpiresAt = state.license.graceExpiresAt || ''
  const expiresAt = state.license.expiresAt || ''
  const lastValidatedAt = state.license.lastValidatedAt || ''
  const providerConfigured = config.activationReady
  const hasActiveLicense = Boolean(licenseKey)
  const licenseExpired = Boolean(expiresAt) && isTimestampExpired(expiresAt, now)
  const withinGracePeriod = Boolean(graceExpiresAt) && !isTimestampExpired(graceExpiresAt, now)
  const trialAvailable = trialDaysRemaining > 0
  const machineFingerprint = getMachineFingerprint()
  const machineName = getMachineName()

  let mode = 'trial'
  let canUse = trialAvailable
  let message = trialAvailable
    ? `试用期剩余 ${trialDaysRemaining} 天，激活授权后可持续使用。`
    : '试用期已结束，请输入授权码继续使用。'
  let isOfflineGrace = false

  if (config.bypass) {
    mode = 'development'
    canUse = true
    message = '开发模式已跳过 License 校验。'
  } else if (config.providerMode === 'none') {
    mode = 'open'
    canUse = true
    message = '商业授权暂未启用，当前版本不限制使用。后续可切到你自己的后端校验。'
  } else if (config.providerMode === 'custom') {
    mode = 'open'
    canUse = true
    message = '已预留自有后端授权模式，当前尚未接入服务端校验，暂不限制使用。'
  } else if (hasActiveLicense && !licenseExpired) {
    mode = 'licensed'
    canUse = true
    message = state.license.message || '授权已激活，可以继续使用全部功能。'

    if (withinGracePeriod && providerConfigured && lastValidatedAt) {
      isOfflineGrace = false
    }
  } else if (hasActiveLicense && withinGracePeriod && !licenseExpired) {
    mode = 'licensed'
    canUse = true
    isOfflineGrace = true
    message = state.license.message || '当前处于离线宽限期内，可临时继续使用。'
  } else if (hasActiveLicense) {
    mode = 'locked'
    canUse = false
    message = state.license.message || '当前授权需要重新验证，请检查网络或重新激活。'
  } else if (!trialAvailable) {
    mode = 'locked'
    canUse = false
  }

  return {
    canUse,
    mode,
    provider: config.provider,
    providerMode: config.providerMode,
    providerConfigured,
    trialStartedAt,
    trialEndsAt,
    trialDaysRemaining,
    trialExpired: !trialAvailable,
    licenseKeyMasked: maskLicenseKey(licenseKey),
    licenseKeyPresent: hasActiveLicense,
    lastValidatedAt,
    graceExpiresAt,
    expiresAt,
    ownerName: state.license.ownerName || '',
    planName: state.license.planName || '',
    machineId: state.license.machineId || '',
    machineFingerprint,
    machineName,
    isOfflineGrace,
    requiresActivation: !canUse,
    message,
    ...overrides,
  }
}

function createAbortSignal(timeoutMs) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  return {
    signal: controller.signal,
    cancel: () => clearTimeout(timer),
  }
}

async function requestKeygen(url, options = {}) {
  const { signal, cancel } = createAbortSignal(REQUEST_TIMEOUT_MS)

  try {
    const response = await fetch(url, {
      ...options,
      signal,
      headers: {
        Accept: 'application/vnd.api+json',
        'Content-Type': 'application/vnd.api+json',
        ...(options.headers || {}),
      },
    })

    const text = await response.text()
    const payload = text ? JSON.parse(text) : {}

    if (!response.ok) {
      const detail =
        payload?.errors?.[0]?.detail ||
        payload?.meta?.detail ||
        `License 请求失败（${response.status}）`

      const title = payload?.errors?.[0]?.title || ''
      const sourcePointer = payload?.errors?.[0]?.source?.pointer || ''
      const debugMessage = [title, detail, sourcePointer].filter(Boolean).join(' | ')
      const error = new Error(debugMessage || detail)
      error.status = response.status
      error.payload = payload
      throw error
    }

    return payload
  } finally {
    cancel()
  }
}

async function validateKeygenLicense(accountId, licenseKey, fingerprint) {
  return requestKeygen(`${KEYGEN_API_BASE_URL}/accounts/${accountId}/licenses/actions/validate-key`, {
    method: 'POST',
    body: JSON.stringify({
      meta: {
        key: licenseKey,
        scope: fingerprint ? { fingerprint } : undefined,
      },
    }),
  })
}

async function activateKeygenMachine(accountId, licenseKey, licenseId, fingerprint, machineName) {
  try {
    return await requestKeygen(`${KEYGEN_API_BASE_URL}/accounts/${accountId}/machines`, {
      method: 'POST',
      headers: {
        Authorization: `License ${licenseKey}`,
      },
      body: JSON.stringify({
        data: {
          type: 'machines',
          attributes: {
            fingerprint,
            name: machineName,
            platform: `${os.platform()}-${os.arch()}`,
            hostname: os.hostname(),
          },
          relationships: {
            license: {
              data: {
                type: 'licenses',
                id: licenseId,
              },
            },
          },
        },
      }),
    })
  } catch (error) {
    if (error.status === 409) {
      return null
    }

    throw error
  }
}

async function validateOrActivateLicense(licenseKey) {
  const config = getLicenseConfig()

  if (!config.accountId) {
    throw new Error('还没有配置 Keygen 账号 ID，请先设置 VIDEO_TRANSFORM_KEYGEN_ACCOUNT_ID。')
  }

  const fingerprint = getMachineFingerprint()
  const machineName = getMachineName()
  const scopedValidation = await validateKeygenLicense(config.accountId, licenseKey, fingerprint)

  if (scopedValidation?.meta?.valid) {
    return {
      data: scopedValidation.data,
      machineId: '',
      detail: scopedValidation.meta.detail,
    }
  }

  const baseValidation = await validateKeygenLicense(config.accountId, licenseKey)

  if (!baseValidation?.meta?.valid) {
    throw new Error(baseValidation?.meta?.detail || '授权码无效，请检查后重试。')
  }

  await activateKeygenMachine(
    config.accountId,
    licenseKey,
    baseValidation.data.id,
    fingerprint,
    machineName,
  )

  const finalValidation = await validateKeygenLicense(config.accountId, licenseKey, fingerprint)

  if (!finalValidation?.meta?.valid) {
    throw new Error(finalValidation?.meta?.detail || '授权激活失败，请稍后再试。')
  }

  return {
    data: finalValidation.data,
    machineId: '',
    detail: finalValidation.meta.detail,
  }
}

function extractLicenseMetadata(licenseData) {
  return {
    expiresAt: licenseData?.attributes?.expiry || '',
    ownerName:
      licenseData?.attributes?.name ||
      licenseData?.relationships?.owner?.data?.id ||
      '',
    planName: licenseData?.attributes?.metadata?.planName || licenseData?.attributes?.name || '',
    status: licenseData?.attributes?.status || '',
  }
}

function shouldSkipOnlineValidation(lastValidatedAt) {
  if (!lastValidatedAt) {
    return false
  }

  const validatedAt = new Date(lastValidatedAt)

  if (Number.isNaN(validatedAt.getTime())) {
    return false
  }

  return addHours(validatedAt, REVALIDATE_AFTER_HOURS) > new Date()
}

export async function getLicenseStatus({ force = false } = {}) {
  const config = getLicenseConfig()
  const state = await readState()

  if (!state.trial.startedAt) {
    state.trial.startedAt = new Date().toISOString()
    await writeState(state)
  }

  if (config.bypass) {
    return createLicenseStatus(state)
  }

  if (config.providerMode === 'none' || config.providerMode === 'custom') {
    return createLicenseStatus(state)
  }

  if (!state.license.key) {
    return createLicenseStatus(state)
  }

  if (!config.activationReady) {
    state.license.message = '当前设备存在授权码，但尚未配置 Keygen 账号 ID。'
    await writeState(state)
    return createLicenseStatus(state, {
      canUse: false,
      mode: 'locked',
      requiresActivation: true,
    })
  }

  if (!force && shouldSkipOnlineValidation(state.license.lastValidatedAt)) {
    return createLicenseStatus(state)
  }

  try {
    const result = await validateOrActivateLicense(state.license.key)
    const metadata = extractLicenseMetadata(result.data)
    const now = new Date()

    state.license = {
      ...state.license,
      id: result.data?.id || state.license.id,
      machineId: result.machineId || state.license.machineId,
      lastValidatedAt: now.toISOString(),
      graceExpiresAt: addDays(now, config.offlineGraceDays).toISOString(),
      expiresAt: metadata.expiresAt,
      ownerName: metadata.ownerName,
      planName: metadata.planName,
      status: metadata.status,
      message: '授权验证成功，当前设备已解锁。',
    }

    await writeState(state)

    return createLicenseStatus(state)
  } catch (error) {
    const baseStatus = createLicenseStatus(state, {
      message: error.message || '授权验证失败。',
    })

    if (state.license.graceExpiresAt && !isTimestampExpired(state.license.graceExpiresAt)) {
      state.license.message = `联网验证失败，已进入离线宽限期：${error.message || '请稍后重试。'}`
      await writeState(state)

      return createLicenseStatus(state, {
        canUse: true,
        mode: 'licensed',
        isOfflineGrace: true,
        requiresActivation: false,
      })
    }

    state.license.message = error.message || '授权验证失败。'
    await writeState(state)

    return {
      ...baseStatus,
      canUse: false,
      mode: 'locked',
      requiresActivation: true,
    }
  }
}

export async function activateLicenseKey(rawLicenseKey) {
  const licenseKey = String(rawLicenseKey || '').trim()

  if (!licenseKey) {
    throw new Error('请输入授权码。')
  }

  const config = getLicenseConfig()

  if (config.bypass) {
    const state = await readState()
    state.license.key = licenseKey
    state.license.message = '开发模式下已接受授权码输入。'
    await writeState(state)
    return createLicenseStatus(state)
  }

  if (config.providerMode === 'none') {
    throw new Error('当前版本暂未启用在线授权。后续接入自有后端后，再开放激活。')
  }

  if (config.providerMode === 'custom') {
    throw new Error('授权模式已预留给自有后端，但当前还没有接入服务端校验接口。')
  }

  if (!config.activationReady) {
    throw new Error('还没有配置 Keygen 账号 ID，请先设置 VIDEO_TRANSFORM_KEYGEN_ACCOUNT_ID。')
  }

  const state = await readState()
  const result = await validateOrActivateLicense(licenseKey)
  const metadata = extractLicenseMetadata(result.data)
  const now = new Date()

  state.license = {
    ...state.license,
    key: licenseKey,
    id: result.data?.id || '',
    machineId: result.machineId || '',
    lastValidatedAt: now.toISOString(),
    graceExpiresAt: addDays(now, config.offlineGraceDays).toISOString(),
    expiresAt: metadata.expiresAt,
    ownerName: metadata.ownerName,
    planName: metadata.planName,
    status: metadata.status,
    message: result.detail || '授权已激活。',
  }

  await writeState(state)

  return createLicenseStatus(state, {
    canUse: true,
    mode: 'licensed',
    requiresActivation: false,
  })
}

export async function clearStoredLicense() {
  const state = await readState()

  state.license = {
    ...createDefaultState().license,
  }

  await writeState(state)

  return createLicenseStatus(state)
}
