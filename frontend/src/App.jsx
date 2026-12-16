/**
 * App.jsx - 应用外壳。
 *
 * 浅色云白底 + 聚元蓝；左侧品牌标签栏，右侧内容区。
 * 底部提供用户指南和“设置与关于”，右上角为全局提示。
 */

import { useEffect, useState } from 'react'
import ChatPage from './pages/ChatPage.jsx'
import SetupPage from './pages/SetupPage.jsx'
import KeysPage from './pages/KeysPage.jsx'
import { getClientConfig, getGatewayInfo, saveClientConfig } from './api.js'
import { isTauriRuntime } from './desktop.js'
import {
  ChatIcon,
  KeyIcon,
  LinkIcon,
  SettingsIcon,
  GuideIcon,
  CheckIcon,
  AlertIcon,
  InfoIcon,
} from './components/icons.jsx'
import { Button, Field, Input, Modal, Pill } from './components/ui.jsx'
import UpdaterPanel from './components/UpdaterPanel.jsx'
import UserGuide from './components/UserGuide.jsx'

const TABS = [
  { id: 'chat', label: '对话', icon: ChatIcon },
  { id: 'keys', label: 'API', icon: KeyIcon },
  { id: 'setup', label: '连接', icon: LinkIcon },
]

export default function App() {
  const [tab, setTab] = useState('chat')
  const [chatResetKey, setChatResetKey] = useState(0)
  const [toasts, setToasts] = useState([])
  const [showSettings, setShowSettings] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  const [gateway, setGateway] = useState(null)
  const [online, setOnline] = useState(null)

  useEffect(() => {
    getGatewayInfo()
      .then((info) => {
        setGateway(info)
        setOnline(true)
      })
      .catch(() => setOnline(false))
  }, [])

  function toast(message, tone = 'info') {
    const id = Math.random().toString(36).slice(2)
    setToasts((prev) => [...prev, { id, message, tone }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3600)
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-canvas">
      <div className="app-window app-shell relative flex overflow-hidden">
        {/* 左侧品牌标签栏 */}
        <nav className="relative z-10 flex w-[78px] shrink-0 flex-col items-center border-r border-white/70 bg-white/65 py-4 shadow-[1px_0_0_rgba(214,228,247,0.65)] backdrop-blur-xl">
          {/* 品牌 Logo */}
          <button
            onClick={() => {
              setTab('chat')
              setChatResetKey((k) => k + 1)
            }}
            title="聚元 · 返回对话"
            className="brand-mark flex size-12 items-center justify-center overflow-hidden rounded-2xl border border-white/90 bg-white"
          >
            <img
              src="./juyuan-logo.png"
              alt="聚元"
              className="size-11 object-contain"
              draggable="false"
            />
          </button>
          <div className="mb-5 mt-1.5 text-[10px] font-semibold tracking-[0.22em] text-brand-ink/75">
            聚元
          </div>

          <div className="flex flex-1 flex-col items-center gap-2">
            {TABS.map((t) => {
              const Icon = t.icon
              const active = tab === t.id
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  title={t.label}
                  data-active={active}
                  className="nav-item flex w-[58px] flex-col items-center gap-1 rounded-xl py-2.5 text-ink-3"
                >
                  <Icon size={19} className={active ? 'text-brand-ink' : ''} />
                  <span className="text-[10px] font-medium">{t.label}</span>
                </button>
              )
            })}
          </div>

          <button
            onClick={() => setShowGuide(true)}
            title="用户指南"
            className="ui-press flex w-[58px] flex-col items-center gap-1 rounded-xl py-2.5 text-ink-3 transition-colors hover:bg-white hover:text-ink-2"
          >
            <GuideIcon size={19} />
            <span className="text-[10px] font-medium">指南</span>
          </button>

          <button
            onClick={() => setShowSettings(true)}
            title="设置与关于"
            className="ui-press flex w-[58px] flex-col items-center gap-1 rounded-xl py-2.5 text-ink-3 transition-colors hover:bg-white hover:text-ink-2"
          >
            <SettingsIcon size={19} />
            <span className="text-[10px] font-medium">设置</span>
          </button>

          <div
            className="mt-3 flex flex-col items-center gap-1 rounded-full bg-white/80 px-2 py-1.5 shadow-[0_1px_2px_rgba(18,54,105,0.04)]"
            title={online ? '网关在线' : '网关离线'}
          >
            <span
              className={`block size-2 rounded-full ${
                online === null
                  ? 'bg-ink-3'
                  : online
                    ? 'bg-func-emerald animate-pulse-dot'
                    : 'bg-func-rose animate-pulse-dot'
              }`}
            />
            <span className="text-[9px] font-medium leading-none text-ink-3">
              {online === null ? '检测' : online ? '在线' : '离线'}
            </span>
          </div>
        </nav>

        {/* 内容区 */}
        <main className="relative flex min-w-0 flex-1 flex-col bg-transparent">
          <div key={tab} className="fade-in flex min-h-0 flex-1 flex-col">
            {tab === 'chat' && <ChatPage onToast={toast} resetKey={chatResetKey} />}
            {tab === 'keys' && <KeysPage onToast={toast} />}
            {tab === 'setup' && <SetupPage onToast={toast} />}
          </div>
        </main>

        {/* 全局提示 */}
        <div className="pointer-events-none absolute right-4 top-4 z-40 flex w-[330px] flex-col gap-2">
          {toasts.map((t) => (
            <Toast key={t.id} {...t} />
          ))}
        </div>

        {/* 设置与关于 */}
        <SettingsModal
          open={showSettings}
          gateway={gateway}
          online={online}
          onClose={() => setShowSettings(false)}
          onSaved={(cfg) => {
            toast('连接设置已保存', 'success')
            getGatewayInfo()
              .then((info) => {
                setGateway(info)
                setOnline(true)
              })
              .catch(() => setOnline(false))
            return cfg
          }}
        />

        <UserGuide
          open={showGuide}
          onClose={() => setShowGuide(false)}
          onNavigate={() => setTab('setup')}
        />
      </div>
    </div>
  )
}

function Toast({ message, tone }) {
  const map = {
    info: { cls: 'border-brand/10 bg-white/95 text-ink-2', iconCls: 'bg-brand-soft text-brand-ink', Icon: InfoIcon },
    success: {
      cls: 'border-func-emerald/15 bg-white/95 text-ink-2',
      iconCls: 'bg-func-emerald-soft text-func-emerald',
      Icon: CheckIcon,
    },
    error: {
      cls: 'border-func-rose/15 bg-white/95 text-ink-2',
      iconCls: 'bg-func-rose-soft text-func-rose',
      Icon: AlertIcon,
    },
  }
  const { cls, iconCls, Icon } = map[tone] || map.info
  return (
    <div
      className={`toast-in pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-[12px] shadow-[0_18px_40px_-22px_rgba(18,54,105,0.35)] backdrop-blur-xl ${cls}`}
    >
      <span className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg ${iconCls}`}>
        <Icon size={14} />
      </span>
      <span className="flex-1 break-words leading-relaxed">{message}</span>
    </div>
  )
}

function SettingsModal({ open, gateway, online, onClose, onSaved }) {
  const [form, setForm] = useState(getClientConfig())
  const [showAdvanced, setShowAdvanced] = useState(false)
  const desktop = isTauriRuntime()

  useEffect(() => {
    if (open) {
      setForm(getClientConfig())
      setShowAdvanced(false)
    }
  }, [open])

  function save() {
    saveClientConfig(form)
    onSaved?.(form)
    onClose()
  }

  return (
    <Modal
      open={open}
      title="设置与关于"
      onClose={onClose}
      width="560px"
      footer={
        desktop && !showAdvanced ? (
          <Button variant="primary" icon={CheckIcon} onClick={onClose}>
            完成
          </Button>
        ) : (
          <>
            <Button onClick={onClose}>{desktop ? '关闭' : '取消'}</Button>
            <Button variant="primary" icon={CheckIcon} onClick={save}>
              保存
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-3">
        <div className="relative flex items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-br from-[#eef7ff] via-white to-[#f1fbf7] p-3.5 ring-1 ring-white/80">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-white shadow-sm ring-1 ring-line/70">
            <img src="./juyuan-logo.png" alt="" className="size-10 object-contain" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold text-ink">
              聚元 {gateway?.version ? `v${gateway.version}` : ''}
            </div>
            <div className="mt-0.5 text-[11px] text-ink-3">
              本机运行 · 配置、账号和登录状态只保存在这台电脑
            </div>
          </div>
          <Pill tone={online ? 'emerald' : 'rose'} dot>
            {online ? '运行正常' : '未连接'}
          </Pill>
        </div>

        {desktop ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              {[
                ['界面', '独立桌面窗口'],
                ['模型', 'DeepSeek 专用通道'],
                ['服务', '本机自动管理'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-line/70 bg-surface-2/60 px-3 py-2.5">
                  <div className="text-[10px] text-ink-3">{label}</div>
                  <div className="mt-0.5 text-[11px] font-medium text-ink-2">{value}</div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowAdvanced((value) => !value)}
              className="flex items-center justify-between rounded-xl border border-line/70 bg-white/60 px-3 py-2 text-left text-[12px] text-ink-2 hover:bg-white"
            >
              <span>
                <span className="font-medium">高级连接设置</span>
                <span className="ml-2 text-[10px] text-ink-3">仅开发或故障排查使用</span>
              </span>
              <span className="text-[11px] text-brand">{showAdvanced ? '收起' : '展开'}</span>
            </button>

            {showAdvanced ? (
              <div className="flex flex-col gap-3 rounded-xl border border-brand/10 bg-brand-soft/35 p-3">
                <p className="text-[11px] leading-relaxed text-ink-3">
                  桌面版会自动填写这些值。除非你在排查连接或参与开发，否则不要修改。
                </p>
                <ConnectionFields form={form} setForm={setForm} />
              </div>
            ) : null}
          </>
        ) : (
          <>
            <p className="text-[11px] leading-relaxed text-ink-3">
              当前是浏览器开发模式。桌面安装版会自动管理下面的连接信息。
            </p>
            <ConnectionFields form={form} setForm={setForm} />
          </>
        )}

        <UpdaterPanel />
      </div>
    </Modal>
  )
}

function ConnectionFields({ form, setForm }) {
  return (
    <div className="flex flex-col gap-3">
      <Field label="本地服务地址" hint="桌面版会自动填写；浏览器开发模式可留空使用代理">
        <Input
          value={form.baseUrl}
          placeholder="http://127.0.0.1:8300"
          onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
        />
      </Field>
      <Field label="开发访问密钥" hint="对应 GATEWAY_API_KEY，普通用户无需设置">
        <Input
          type="password"
          value={form.apiKey}
          placeholder="留空表示未启用"
          onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
        />
      </Field>
      <Field label="开发管理令牌" hint="对应 GATEWAY_ADMIN_TOKEN，仅开发调试使用">
        <Input
          type="password"
          value={form.adminToken}
          placeholder="留空表示未启用"
          onChange={(e) => setForm({ ...form, adminToken: e.target.value })}
        />
      </Field>
    </div>
  )
}
