import { useEffect, useRef, useState } from 'react'
import { getVersion } from '@tauri-apps/api/app'
import { check } from '@tauri-apps/plugin-updater'
import { relaunch } from '@tauri-apps/plugin-process'
import { invoke } from '@tauri-apps/api/core'
import { isTauriRuntime } from '../desktop.js'
import { Button, Pill } from './ui.jsx'

const CHECK_TIMEOUT_MS = 15_000
const DOWNLOAD_TIMEOUT_MS = 30 * 60_000

export default function UpdaterPanel() {
  const [currentVersion, setCurrentVersion] = useState('')
  const [status, setStatus] = useState('idle')
  const [release, setRelease] = useState(null)
  const [progress, setProgress] = useState({ downloaded: 0, total: 0 })
  const [error, setError] = useState('')
  const [backendsStopped, setBackendsStopped] = useState(false)
  const updateRef = useRef(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    if (!isTauriRuntime()) {
      setCurrentVersion('开发模式')
      return undefined
    }

    getVersion()
      .then((version) => {
        if (mountedRef.current) setCurrentVersion(version)
      })
      .catch(() => {
        if (mountedRef.current) setCurrentVersion('未知')
      })

    return () => {
      mountedRef.current = false
      const update = updateRef.current
      updateRef.current = null
      if (update) void update.close().catch(() => {})
    }
  }, [])

  async function closeAvailableUpdate() {
    const update = updateRef.current
    updateRef.current = null
    setRelease(null)
    if (update) await update.close().catch(() => {})
  }

  async function checkForUpdate() {
    if (!isTauriRuntime()) {
      setStatus('desktop_only')
      return
    }

    await closeAvailableUpdate()
    setStatus('checking')
    setError('')
    setProgress({ downloaded: 0, total: 0 })

    try {
      const update = await check({ timeout: CHECK_TIMEOUT_MS })
      if (!mountedRef.current) {
        if (update) await update.close().catch(() => {})
        return
      }
      if (!update) {
        setStatus('current')
        return
      }

      updateRef.current = update
      setRelease({
        version: update.version,
        date: update.date,
        body: update.body,
      })
      setStatus('available')
    } catch (checkError) {
      if (mountedRef.current) {
        setStatus('error')
        setError(formatUpdateError(checkError))
      }
    }
  }

  async function downloadUpdate() {
    const update = updateRef.current
    if (!update) {
      setStatus('error')
      setError('更新信息已失效，请重新检查更新。')
      return
    }

    setStatus('downloading')
    setError('')
    setProgress({ downloaded: 0, total: 0 })

    try {
      await update.download((event) => {
        if (!mountedRef.current) return
        if (event.event === 'Started') {
          setProgress({
            downloaded: 0,
            total: event.data.contentLength || 0,
          })
        } else if (event.event === 'Progress') {
          setProgress((previous) => ({
            ...previous,
            downloaded: previous.downloaded + event.data.chunkLength,
          }))
        } else if (event.event === 'Finished') {
          setProgress((previous) => ({
            total: previous.total || previous.downloaded,
            downloaded: previous.total || previous.downloaded,
          }))
        }
      }, { timeout: DOWNLOAD_TIMEOUT_MS })

      if (mountedRef.current) setStatus('ready')
    } catch (downloadError) {
      if (mountedRef.current) {
        setStatus('error')
        setError(formatUpdateError(downloadError))
      }
    }
  }

  async function installUpdate() {
    const update = updateRef.current
    if (!update) {
      setStatus('error')
      setError('下载结果已失效，请重新检查并下载更新。')
      return
    }

    setStatus('installing')
    setError('')
    try {
      // Stop Gateway, universal-web-api and the controlled browser before
      // msiexec replaces files under the installation directory.
      await invoke('prepare_for_update')
      setBackendsStopped(true)
      await update.install({ restartAfterInstall: true })
    } catch (installError) {
      if (mountedRef.current) {
        setStatus('error')
        setBackendsStopped(true)
        setError(
          `更新安装未能启动：${formatUpdateError(installError)}。` +
          '聚元的后台服务已停止，请重启应用以恢复；现有用户数据没有被修改。',
        )
      }
    }
  }

  async function restartApplication() {
    setError('')
    try {
      await relaunch()
    } catch (restartError) {
      setError(`自动重启失败：${formatUpdateError(restartError)}。请从开始菜单重新打开聚元。`)
    }
  }

  const percent = progress.total > 0
    ? Math.min(100, Math.round((progress.downloaded / progress.total) * 100))
    : 0

  return (
    <section className="border-t border-line/70 pt-3.5">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-[13px] font-semibold text-ink">软件更新</h3>
          <p className="mt-0.5 text-[11px] text-ink-3">
            更新包通过 Tauri 签名校验，不会修改本地用户数据。
          </p>
        </div>
        <Pill tone="brand">当前版本 {currentVersion || '读取中'}</Pill>
      </div>

      <div className="rounded-xl border border-line/70 bg-surface-2/55 p-3">
        {status === 'idle' && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12px] leading-relaxed text-ink-2">
              手动检查 GitHub Releases 中是否有新版本。
            </span>
            <Button size="sm" onClick={checkForUpdate}>检查更新</Button>
          </div>
        )}

        {status === 'checking' && (
          <div className="flex items-center gap-2 text-[12px] text-ink-2">
            <span className="ring-spin size-4 rounded-full border-2 border-brand/20 border-t-brand" />
            正在连接更新服务器…
          </div>
        )}

        {status === 'current' && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12px] text-func-emerald">当前已经是最新版本。</span>
            <Button size="sm" onClick={checkForUpdate}>再次检查</Button>
          </div>
        )}

        {status === 'desktop_only' && (
          <p className="text-[12px] leading-relaxed text-ink-3">
            应用内更新仅在安装后的桌面版中可用。Web 开发模式请使用 Git 更新源码。
          </p>
        )}

        {release && ['available', 'downloading', 'ready', 'installing'].includes(status) && (
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[12px] font-medium text-ink">
                  发现新版本 v{release.version}
                </div>
                {release.date ? (
                  <div className="mt-0.5 text-[10px] text-ink-3">
                    发布于 {formatDate(release.date)}
                  </div>
                ) : null}
              </div>
              <Pill tone="orange">可更新</Pill>
            </div>

            <div className="max-h-28 overflow-y-auto whitespace-pre-wrap rounded-lg border border-line/60 bg-white/70 px-2.5 py-2 text-[11px] leading-relaxed text-ink-2">
              {release.body || '发布说明请查看对应的 GitHub Release。'}
            </div>

            {status === 'downloading' && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[11px] text-ink-3">
                  <span>正在下载更新包…</span>
                  <span>{progress.total ? `${percent}%` : formatBytes(progress.downloaded)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-line/60">
                  <div
                    className="h-full rounded-full bg-brand transition-[width] duration-200"
                    style={{ width: progress.total ? `${percent}%` : '35%' }}
                  />
                </div>
              </div>
            )}

            {status === 'available' && (
              <div className="flex justify-end">
                <Button size="sm" variant="primary" onClick={downloadUpdate}>下载更新</Button>
              </div>
            )}

            {status === 'ready' && (
              <div className="flex flex-col gap-2">
                <p className="text-[11px] leading-relaxed text-func-orange">
                  安装会短暂停止两个后台服务及受控浏览器。请先结束正在生成的对话或自动化任务。
                </p>
                <div className="flex justify-end">
                  <Button size="sm" variant="primary" onClick={installUpdate}>
                    安装并重启
                  </Button>
                </div>
              </div>
            )}

            {status === 'installing' && (
              <div className="flex items-center gap-2 text-[12px] text-ink-2">
                <span className="ring-spin size-4 rounded-full border-2 border-brand/20 border-t-brand" />
                正在停止后台服务并启动安装程序…
              </div>
            )}
          </div>
        )}

        {status === 'error' && (
          <div className="flex flex-col gap-2">
            <div className="rounded-lg border border-func-rose/15 bg-func-rose-soft px-2.5 py-2 text-[11px] leading-relaxed text-func-rose">
              {error}
            </div>
            <div className="flex justify-end gap-2">
              {backendsStopped ? (
                <Button size="sm" variant="primary" onClick={restartApplication}>
                  重启聚元恢复服务
                </Button>
              ) : (
                <Button size="sm" onClick={checkForUpdate}>重新检查</Button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function formatUpdateError(error) {
  const message = String(error?.message || error || '未知错误')
  const normalized = message.toLowerCase()
  if (normalized.includes('signature')) {
    return '更新包签名验证失败，安装已安全取消'
  }
  if (
    normalized.includes('valid release json') ||
    normalized.includes('could not fetch') ||
    normalized.includes('remote')
  ) {
    return 'GitHub 上暂时没有可用的更新清单，可能尚未发布正式版本，请稍后重试'
  }
  if (
    normalized.includes('network') ||
    normalized.includes('request') ||
    normalized.includes('dns') ||
    normalized.includes('connect')
  ) {
    return '无法连接 GitHub 更新服务器，请检查网络后重试'
  }
  return message
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / (1024 ** index)).toFixed(index === 0 ? 0 : 1)} ${units[index]}`
}

function formatDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('zh-CN')
}
