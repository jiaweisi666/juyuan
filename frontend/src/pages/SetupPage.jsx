/**
 * SetupPage.jsx - DeepSeek 连接中心。
 *
 * 当前版本只正式支持 DeepSeek，因此不再把“账号管理”和“模型配置”拆成两个
 * 容易混淆的子页面。普通用户只需要一个动作：打开 DeepSeek 专用登录窗口，
 * 登录完成后聚元会自动保存并刷新模型状态。
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  accountsHealthCheck,
  autoImportAccounts,
  createAccount,
  deleteAccount,
  getAccounts,
  getGatewayInfo,
  getModels,
  getPlatforms,
  openLoginPage,
  readImportAccount,
} from '../api.js'
import {
  AccountsIcon,
  AlertIcon,
  CheckIcon,
  ChevronDownIcon,
  InfoIcon,
  LinkIcon,
  ModelsIcon,
  PlusIcon,
  RefreshIcon,
  ShieldIcon,
  TrashIcon,
} from '../components/icons.jsx'
import {
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Pill,
  Spinner,
  Textarea,
} from '../components/ui.jsx'

const DEEPSEEK = 'deepseek'

const MODEL_INFO = [
  {
    id: 'deepseek-chat',
    name: 'DeepSeek Chat',
    description: '日常问答、写作与内容总结',
  },
  {
    id: 'deepseek-reasoner',
    name: 'DeepSeek Reasoner',
    description: '复杂问题分析与深度推理',
  },
  {
    id: 'deepseek-chat-online',
    name: 'DeepSeek Chat 联网',
    description: '回答前先检索最新网页信息',
  },
  {
    id: 'deepseek-reasoner-online',
    name: 'DeepSeek Reasoner 联网',
    description: '深度推理并结合联网搜索',
  },
]

const STATUS_META = {
  active: { tone: 'emerald', label: '正常' },
  cooldown: { tone: 'orange', label: '冷却中' },
  limited: { tone: 'orange', label: '限流' },
  invalid: { tone: 'rose', label: '需要重新登录' },
}

function emptyManualForm() {
  return {
    platform: DEEPSEEK,
    email: '',
    session_key: '',
    cookies: '',
    storage: '',
    remark: '',
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export default function SetupPage({ onToast }) {
  const [accounts, setAccounts] = useState([])
  const [platforms, setPlatforms] = useState([])
  const [models, setModels] = useState([])
  const [info, setInfo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [loginPolling, setLoginPolling] = useState(false)
  const [loginStage, setLoginStage] = useState('idle')
  const [loginError, setLoginError] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [showManual, setShowManual] = useState(false)
  const [manualForm, setManualForm] = useState(emptyManualForm())
  const loginRunRef = useRef(0)

  async function load(showSpinner = true) {
    if (showSpinner) setLoading(true)
    try {
      const [accountData, platformData, modelData, gatewayInfo] = await Promise.all([
        getAccounts(),
        getPlatforms(),
        getModels(),
        getGatewayInfo(),
      ])
      setAccounts(accountData?.accounts || [])
      setPlatforms(platformData?.platforms || [])
      setModels(modelData?.data || [])
      setInfo(gatewayInfo)
    } catch (err) {
      onToast?.(err.message, 'error')
    } finally {
      if (showSpinner) setLoading(false)
    }
  }

  useEffect(() => {
    load()
    return () => {
      loginRunRef.current += 1
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const deepSeekPlatform = useMemo(
    () => platforms.find((item) => item.platform_id === DEEPSEEK) || null,
    [platforms],
  )
  const activeAccounts = accounts.filter((account) => account.status === 'active')
  const connected = activeAccounts.length > 0
  const needsRelogin = accounts.length > 0 && accounts.every((account) => account.status === 'invalid')
  const availableModelIds = useMemo(() => new Set(models.map((model) => model.id)), [models])

  async function connectDeepSeek() {
    if (loginPolling) return
    const runId = loginRunRef.current + 1
    loginRunRef.current = runId
    setLoginPolling(true)
    setLoginStage('opening')
    setLoginError('')

    try {
      const opened = await openLoginPage(DEEPSEEK)
      if (opened?.success === false) {
        throw new Error('无法打开 DeepSeek 登录窗口，请确认受控浏览器已经启动')
      }
      if (loginRunRef.current !== runId) return

      setLoginStage('waiting')
      onToast?.('DeepSeek 登录窗口已打开，完成登录后会自动保存', 'success')

      // 给用户充足时间完成验证码或扫码登录；期间只做只读检测。
      for (let attempt = 0; attempt < 60; attempt += 1) {
        await sleep(3000)
        if (loginRunRef.current !== runId) return
        const result = await readImportAccount(DEEPSEEK)
        if (result?.status === 'added' || result?.status === 'updated') {
          await load(false)
          if (loginRunRef.current !== runId) return
          setLoginStage('success')
          onToast?.('DeepSeek 已连接，登录信息已安全保存到本机', 'success')
          return
        }
      }
      throw new Error('还没有检测到登录状态，请确认已经在 DeepSeek 窗口完成登录')
    } catch (err) {
      if (loginRunRef.current === runId) {
        setLoginStage('error')
        setLoginError(err.message || '连接 DeepSeek 失败，请稍后重试')
        onToast?.(err.message || '连接 DeepSeek 失败，请稍后重试', 'error')
      }
    } finally {
      if (loginRunRef.current === runId) setLoginPolling(false)
    }
  }

  async function scanExistingLogin() {
    setBusy(true)
    try {
      const result = await autoImportAccounts()
      const changed = Number(result?.added || 0) + Number(result?.updated || 0)
      if (changed > 0) {
        onToast?.(`已更新 DeepSeek 登录状态（${changed} 个账号）`, 'success')
        await load(false)
      } else {
        onToast?.('没有发现可导入的 DeepSeek 登录状态', 'info')
      }
    } catch (err) {
      onToast?.(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function healthCheck() {
    setBusy(true)
    try {
      const result = await accountsHealthCheck()
      const checks = result?.results || []
      const healthy = checks.filter((item) => item.healthy).length
      if (!checks.length) {
        onToast?.('请先连接 DeepSeek，再检查连接状态', 'info')
      } else if (healthy === checks.length) {
        onToast?.('DeepSeek 连接正常，可以在对话和 API 中使用', 'success')
      } else {
        const reason = checks.find((item) => !item.healthy)?.reason || '登录状态可能已失效'
        onToast?.(`DeepSeek 暂不可用：${reason}`, 'error')
      }
      await load(false)
    } catch (err) {
      onToast?.(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function removeAccount(account) {
    if (!window.confirm(`确认移除 DeepSeek 账号 ${account.email || ''}？`)) return
    try {
      await deleteAccount(account.id)
      onToast?.('账号已移除', 'success')
      await load(false)
    } catch (err) {
      onToast?.(err.message, 'error')
    }
  }

  async function submitManualAccount() {
    if (!manualForm.email.trim()) {
      onToast?.('请填写 DeepSeek 账号的标识或备注', 'error')
      return
    }
    if (!manualForm.session_key.trim() && !manualForm.cookies.trim() && !manualForm.storage.trim()) {
      onToast?.('Session Key、Cookies 或 localStorage 至少填写一项', 'error')
      return
    }
    setBusy(true)
    try {
      await createAccount({ ...manualForm, platform: DEEPSEEK })
      setShowManual(false)
      setManualForm(emptyManualForm())
      onToast?.('DeepSeek 登录信息已保存', 'success')
      await load(false)
    } catch (err) {
      onToast?.(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const statusTitle = loginPolling
    ? '正在等待 DeepSeek 登录'
    : connected
      ? 'DeepSeek 已连接'
      : needsRelogin
        ? 'DeepSeek 登录已失效'
        : '连接你的 DeepSeek 账号'

  const statusCopy = loginPolling
    ? '请在弹出的专用 DeepSeek 窗口完成登录。保持窗口打开，聚元会自动检测并保存。'
    : connected
      ? '现在可以直接在“对话”中使用，也可以到“API”创建密钥供其他应用调用。'
      : needsRelogin
        ? '重新登录一次即可恢复对话和 API，已有配置不会丢失。'
        : '点击一次按钮，聚元会打开专用 DeepSeek 登录窗口。你不需要手工查找 Cookie。'

  return (
    <div className="flex h-full flex-col px-5 py-4">
      <PageHeader
        title="连接 DeepSeek"
        desc="只需登录一次。聚元会保存登录状态，并用于内置对话和本地 API。"
      />

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <Spinner size={22} />
          </div>
        ) : (
          <div className="flex flex-col gap-4 pb-3">
            <Card className="relative overflow-hidden p-0">
              <div className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full bg-brand/15 blur-3xl" />
              <div className="relative flex flex-col gap-5 p-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-start gap-4">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-white bg-white shadow-[0_12px_28px_-18px_rgba(18,89,191,0.65)]">
                    <img src="./juyuan-logo.png" alt="" className="size-10 object-contain" />
                  </span>
                  <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <Pill tone={connected ? 'emerald' : loginPolling ? 'orange' : 'brand'} dot>
                        {connected ? '账号已就绪' : loginPolling ? '等待登录' : '未连接'}
                      </Pill>
                      <span className="text-[11px] text-ink-3">当前仅正式支持 DeepSeek</span>
                    </div>
                    <h2 className="text-[20px] font-semibold tracking-tight text-ink">{statusTitle}</h2>
                    <p className="mt-1 max-w-[640px] text-[12px] leading-relaxed text-ink-2">
                      {statusCopy}
                    </p>
                  </div>
                </div>
                <Button
                  size="lg"
                  variant="primary"
                  icon={LinkIcon}
                  loading={loginPolling}
                  onClick={connectDeepSeek}
                  className="min-w-[172px] shrink-0"
                >
                  {loginPolling ? '等待登录…' : connected ? '重新登录 DeepSeek' : '连接 DeepSeek'}
                </Button>
              </div>

              {loginPolling ? (
                <div className="relative flex items-center gap-2.5 border-t border-brand/10 bg-brand-soft/70 px-5 py-3 text-[12px] text-brand-ink">
                  <Spinner size={15} />
                  {loginStage === 'opening'
                    ? '正在打开专用登录窗口…'
                    : '请在新打开的 DeepSeek 窗口完成登录，成功后这里会自动更新。'}
                </div>
              ) : null}

              {loginStage === 'error' && loginError ? (
                <div className="relative flex items-start gap-2.5 border-t border-func-rose/15 bg-func-rose-soft/80 px-5 py-3 text-[12px] text-func-rose">
                  <AlertIcon size={15} className="mt-0.5 shrink-0" />
                  <span>{loginError}</span>
                </div>
              ) : null}

              <div className="relative grid grid-cols-3 border-t border-line/70 bg-white/55 text-center">
                {[
                  ['1', '打开专用登录窗口', '只用于 DeepSeek 登录'],
                  ['2', '完成网页登录', '登录态只保存在本机'],
                  ['3', '自动返回聚元', '对话与 API 立即可用'],
                ].map(([number, title, hint], index) => (
                  <div
                    key={number}
                    className={`px-3 py-3 ${index > 0 ? 'border-l border-line/70' : ''}`}
                  >
                    <span className="mx-auto mb-1.5 flex size-6 items-center justify-center rounded-full bg-brand-soft text-[11px] font-semibold text-brand-ink">
                      {number}
                    </span>
                    <div className="text-[11px] font-medium text-ink-2">{title}</div>
                    <div className="mt-0.5 text-[10px] text-ink-3">{hint}</div>
                  </div>
                ))}
              </div>
            </Card>

            <section>
              <div className="mb-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-brand-soft text-brand-ink">
                    <ModelsIcon size={14} />
                  </span>
                  <div>
                    <h2 className="text-[13px] font-semibold text-ink">连接后可用的模型</h2>
                    <p className="text-[11px] text-ink-3">这 4 个就是当前版本支持的全部模型。</p>
                  </div>
                </div>
                <Button size="sm" variant="ghost" icon={RefreshIcon} onClick={() => load()} loading={loading}>
                  刷新
                </Button>
              </div>
              <Card className="grid grid-cols-1 overflow-hidden md:grid-cols-2">
                {MODEL_INFO.map((model, index) => {
                  const available = connected && availableModelIds.has(model.id)
                  return (
                    <div
                      key={model.id}
                      className={`flex items-start gap-3 px-4 py-3.5 ${
                        index % 2 === 0 ? 'md:border-r md:border-line/70' : ''
                      } ${index < 2 ? 'border-b border-line/70' : ''} ${
                        index === 2 ? 'border-b border-line/70 md:border-b-0' : ''
                      }`}
                    >
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft/80 text-brand-ink">
                        {model.name.includes('Reasoner') ? <ShieldIcon size={15} /> : <ModelsIcon size={15} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[12px] font-semibold text-ink">{model.name}</span>
                          <span className="text-[10px] text-ink-3">{model.description}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-ink-2">
                            {model.id}
                          </code>
                          <span
                            className={`text-[10px] ${
                              available ? 'text-func-emerald' : 'text-ink-3'
                            }`}
                          >
                            {available ? '可用' : connected ? '暂不可用' : '登录后可用'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </Card>
            </section>

            {accounts.length > 0 ? (
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <div>
                    <h2 className="text-[13px] font-semibold text-ink">已保存的 DeepSeek 账号</h2>
                    <p className="text-[11px] text-ink-3">
                      登录信息经过加密后保存在这台电脑，不会上传到云端。
                    </p>
                  </div>
                  <Pill tone="neutral">{accounts.length} 个</Pill>
                </div>
                <Card className="divide-y divide-line/70">
                  {accounts.map((account) => {
                    const meta = STATUS_META[account.status] || {
                      tone: 'neutral',
                      label: account.status,
                    }
                    return (
                      <div key={account.id} className="flex items-center gap-3 px-4 py-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#eaf4ff] to-white text-brand-ink ring-1 ring-brand/10">
                          <AccountsIcon size={17} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12px] font-medium text-ink">
                            {account.email || 'DeepSeek 账号'}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-[10px] text-ink-3">
                            <span>DeepSeek</span>
                            {account.remark ? <span>· {account.remark}</span> : null}
                          </div>
                        </div>
                        <Pill tone={meta.tone} dot>
                          {meta.label}
                        </Pill>
                        <button
                          onClick={() => removeAccount(account)}
                          title="移除这个账号"
                          className="ui-press rounded-lg p-2 text-ink-3 transition-colors hover:bg-func-rose-soft hover:text-func-rose"
                        >
                          <TrashIcon size={15} />
                        </button>
                      </div>
                    )
                  })}
                </Card>
              </section>
            ) : null}

            <section>
              <button
                type="button"
                onClick={() => setShowAdvanced((value) => !value)}
                className="flex w-full items-center justify-between rounded-xl border border-line/70 bg-white/50 px-3.5 py-2.5 text-left text-[12px] text-ink-2 transition-colors hover:bg-white"
              >
                <span className="flex items-center gap-2">
                  <InfoIcon size={14} className="text-ink-3" />
                  高级选项与连接详情
                </span>
                <ChevronDownIcon
                  size={14}
                  className={`text-ink-3 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
                />
              </button>

              {showAdvanced ? (
                <Card className="mt-2 flex flex-col gap-3 p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill tone="neutral">聚元 {info?.version || '-'}</Pill>
                    <Pill tone={info?.real_browser_enabled ? 'emerald' : 'orange'}>
                      {info?.real_browser_enabled ? 'DeepSeek 浏览器通道已启用' : '当前为模拟模式'}
                    </Pill>
                    <span className="font-mono text-[10px] text-ink-3">
                      {info?.host || '127.0.0.1'}:{info?.port || '-'}
                    </span>
                    {deepSeekPlatform?.account_count !== undefined ? (
                      <span className="text-[10px] text-ink-3">
                        平台识别到 {deepSeekPlatform.account_count} 个账号
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[11px] leading-relaxed text-ink-3">
                    通常不需要使用这里的按钮。只有在自动登录失败、需要排查连接或迁移旧登录信息时再操作。
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" icon={RefreshIcon} onClick={scanExistingLogin} loading={busy}>
                      重新扫描已登录状态
                    </Button>
                    <Button size="sm" icon={ShieldIcon} onClick={healthCheck} loading={busy}>
                      检查连接
                    </Button>
                    <Button size="sm" icon={PlusIcon} onClick={() => setShowManual(true)}>
                      手动导入登录信息
                    </Button>
                  </div>
                </Card>
              ) : null}
            </section>
          </div>
        )}
      </div>

      <Modal
        open={showManual}
        title="手动导入 DeepSeek 登录信息"
        width="540px"
        onClose={() => setShowManual(false)}
        footer={
          <>
            <Button onClick={() => setShowManual(false)}>取消</Button>
            <Button
              variant="primary"
              icon={CheckIcon}
              loading={busy}
              onClick={submitManualAccount}
            >
              保存
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-2 rounded-xl bg-func-orange-soft px-3 py-2.5 text-[11px] leading-relaxed text-func-orange">
            <AlertIcon size={14} className="mt-0.5 shrink-0" />
            这是高级迁移入口。普通使用请返回上一页，直接点击“连接 DeepSeek”。
          </div>
          <Field label="账号标识 / 备注" required>
            <Input
              value={manualForm.email}
              placeholder="例如：我的 DeepSeek 账号"
              onChange={(event) => setManualForm({ ...manualForm, email: event.target.value })}
            />
          </Field>
          <Field label="Session Key" hint="敏感信息会由后端加密保存">
            <Input
              value={manualForm.session_key}
              onChange={(event) =>
                setManualForm({ ...manualForm, session_key: event.target.value })
              }
            />
          </Field>
          <Field label="Cookies" hint="支持 JSON 或原始 Cookie 字符串">
            <Textarea
              rows={3}
              value={manualForm.cookies}
              onChange={(event) =>
                setManualForm({ ...manualForm, cookies: event.target.value })
              }
            />
          </Field>
          <Field label="localStorage" hint='支持 JSON 对象，例如 {"userToken":"..."}'>
            <Textarea
              rows={3}
              value={manualForm.storage}
              onChange={(event) =>
                setManualForm({ ...manualForm, storage: event.target.value })
              }
            />
          </Field>
          <Field label="备注">
            <Input
              value={manualForm.remark}
              onChange={(event) => setManualForm({ ...manualForm, remark: event.target.value })}
            />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
