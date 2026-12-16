/**
 * KeysPage.jsx - API 密钥管理页（核心功能）。
 *
 * 把网关当前支持的 DeepSeek 四个模型签发为 OpenAI / Anthropic
 * 兼容的 API Key，供第三方应用（如 Trae、各类 SDK 客户端）直接调用。
 */

import { useEffect, useMemo, useState } from 'react'
import {
  createApiKey,
  deleteApiKey,
  getApiKeys,
  getKeyMeta,
  revealApiKey,
  updateApiKey,
} from '../api.js'
import {
  KeyIcon,
  CopyIcon,
  TrashIcon,
  PlusIcon,
  CheckIcon,
  RefreshIcon,
  ShieldIcon,
  AlertIcon,
  InfoIcon,
  ChevronDownIcon,
} from '../components/icons.jsx'
import { Button, Card, Empty, Field, Input, Modal, PageHeader, Pill, Spinner, Toggle } from '../components/ui.jsx'

const CODE_CLS =
  'rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink-2'

export default function KeysPage({ onToast }) {
  const [keys, setKeys] = useState([])
  const [meta, setMeta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [newSecret, setNewSecret] = useState(null)
  const [busy, setBusy] = useState({})

  async function load() {
    setLoading(true)
    try {
      const [k, m] = await Promise.all([getApiKeys(), getKeyMeta()])
      setKeys(k?.keys || [])
      setMeta(m)
    } catch (err) {
      onToast?.(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function copyText(text, okMsg = '已复制到剪贴板') {
    try {
      await navigator.clipboard.writeText(text)
      onToast?.(okMsg, 'success')
    } catch {
      onToast?.('复制失败，请手动选择文本', 'error')
    }
  }

  async function handleCreate({ name, models }) {
    setCreating(true)
    try {
      const res = await createApiKey({ name, models })
      setShowCreate(false)
      setNewSecret({ secret: res.secret, name: res.key?.name })
      await load()
    } catch (err) {
      onToast?.(err.message, 'error')
    } finally {
      setCreating(false)
    }
  }

  async function reveal(keyId) {
    setBusy((s) => ({ ...s, [keyId]: true }))
    try {
      const res = await revealApiKey(keyId)
      if (!res?.secret) {
        onToast?.('无法取回明文（可能已损坏）', 'error')
        return
      }
      await copyText(res.secret, '密钥已复制到剪贴板')
    } catch (err) {
      onToast?.(err.message, 'error')
    } finally {
      setBusy((s) => ({ ...s, [keyId]: false }))
    }
  }

  async function toggleEnabled(item) {
    setBusy((s) => ({ ...s, [item.id]: true }))
    try {
      await updateApiKey(item.id, { enabled: !item.enabled })
      setKeys((prev) => prev.map((k) => (k.id === item.id ? { ...k, enabled: !k.enabled } : k)))
    } catch (err) {
      onToast?.(err.message, 'error')
    } finally {
      setBusy((s) => ({ ...s, [item.id]: false }))
    }
  }

  async function remove(item) {
    setBusy((s) => ({ ...s, [item.id]: true }))
    try {
      await deleteApiKey(item.id)
      setKeys((prev) => prev.filter((k) => k.id !== item.id))
      onToast?.('密钥已删除', 'success')
    } catch (err) {
      onToast?.(err.message, 'error')
    } finally {
      setBusy((s) => ({ ...s, [item.id]: false }))
    }
  }

  return (
    <div className="flex h-full flex-col px-5 py-4">
      <PageHeader
        title="API 接入"
        desc="创建一把密钥，再把接口地址填进 Trae、Cursor 或其他兼容 OpenAI 的应用。"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={() => setShowCreate(true)}>
            新建密钥
          </Button>
        }
      />

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <Spinner size={22} />
          </div>
        ) : (
          <div className="flex flex-col gap-4 pb-2">
            {/* 接入信息：先告诉用户接口填在哪里，再管理密钥 */}
            <IntegrationCard meta={meta} onCopy={copyText} />

            {/* 密钥列表 */}
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <SectionTitle icon={ShieldIcon} className="mb-0">
                  我的 API 密钥（{keys.length}）
                </SectionTitle>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={RefreshIcon}
                  onClick={load}
                  loading={loading}
                >
                  刷新
                </Button>
              </div>
              <Card className="divide-y divide-line">
                {keys.length === 0 ? (
                  <Empty
                    icon={KeyIcon}
                    title="还没有 API 密钥"
                    desc="点击右上角「新建密钥」。默认允许使用全部 4 个 DeepSeek 模型。"
                  />
                ) : (
                  keys.map((item) => (
                    <KeyRow
                      key={item.id}
                      item={item}
                      busy={!!busy[item.id]}
                      onCopy={copyText}
                      onReveal={reveal}
                      onToggle={toggleEnabled}
                      onDelete={remove}
                    />
                  ))
                )}
              </Card>
            </div>
          </div>
        )}
      </div>

      <CreateKeyModal
        open={showCreate}
        meta={meta}
        loading={creating}
        onClose={() => setShowCreate(false)}
        onSubmit={handleCreate}
      />

      <SecretModal
        open={!!newSecret}
        name={newSecret?.name}
        secret={newSecret?.secret || ''}
        onClose={() => setNewSecret(null)}
        onCopy={copyText}
      />
    </div>
  )
}

function KeyRow({ item, busy, onCopy, onReveal, onToggle, onDelete }) {
  const models = item.models || []
  return (
    <div className="group flex flex-col gap-2.5 px-4 py-3 transition-colors hover:bg-brand-mist/60">
      <div className="flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-ink ring-1 ring-brand/10">
          <KeyIcon size={15} />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-[13px] font-medium text-ink">{item.name || '未命名密钥'}</span>
            <Pill tone={item.enabled ? 'emerald' : 'neutral'} dot>
              {item.enabled ? '启用中' : '已禁用'}
            </Pill>
          </div>
          <span className="mt-0.5 block font-mono text-[10px] text-ink-3">{item.key_prefix}…</span>
        </div>
        <div className="flex-1" />
        <Toggle checked={item.enabled} onChange={() => onToggle(item)} disabled={busy} />
      </div>

      <div className="flex flex-wrap items-center gap-2 pl-[42px]">
        <span className={CODE_CLS}>{models.length ? `${models.length} 个模型` : '全部模型（4 个）'}</span>
        {item.usage_count > 0 ? (
          <span className="text-[11px] text-ink-3">已调用 {item.usage_count} 次</span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pl-[42px]">
        <Button size="sm" variant="ghost" icon={CopyIcon} onClick={() => onReveal(item.id)} loading={busy}>
          复制密钥
        </Button>
        <div className="flex-1" />
        <Button size="sm" variant="danger" icon={TrashIcon} onClick={() => onDelete(item)} disabled={busy}>
          删除
        </Button>
      </div>
    </div>
  )
}

function IntegrationCard({ meta, onCopy }) {
  const [expanded, setExpanded] = useState(false)
  const base = meta?.base_url || 'http://127.0.0.1:8300'
  const openaiBase = meta?.openai_base_url || `${base}/v1`
  const anthropicBase = meta?.anthropic_base_url || base

  const curl = `curl ${openaiBase}/chat/completions \\
  -H "Authorization: Bearer <你的密钥>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "deepseek-chat",
    "messages": [{"role": "user", "content": "你好"}],
    "stream": true
  }'`

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3 rounded-xl bg-gradient-to-r from-[#f1f8ff] via-white to-white p-3 ring-1 ring-line/60">
        <img src="./juyuan-logo.png" alt="" className="size-10 rounded-xl border border-white bg-white object-contain p-0.5 shadow-sm" />
        <div className="min-w-0">
          <div className="text-[12px] font-semibold text-ink">1. 复制接口地址　2. 填入你的应用　3. 使用刚创建的密钥</div>
          <p className="mt-0.5 text-[11px] leading-relaxed text-ink-3">
            Trae、Cursor、Cherry Studio 及兼容 OpenAI / Anthropic 的 SDK 都可以使用。聚元和目标应用需要在同一台电脑运行。
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="OpenAI 兼容 Base URL">
          <CopyableRow value={openaiBase} onCopy={onCopy} />
        </Field>
        <Field label="Anthropic 兼容 Base URL">
          <CopyableRow value={anthropicBase} onCopy={onCopy} />
        </Field>
      </div>
      <button
        onClick={() => setExpanded((v) => !v)}
        className="flex items-center gap-1 self-start rounded-md bg-brand-soft/50 px-2 py-1 text-[12px] font-medium text-brand transition-colors hover:bg-brand-soft"
      >
        <span>{expanded ? '收起' : '查看'}调用示例与第三方应用配置</span>
        <span className={`transition-transform ${expanded ? 'rotate-180' : ''}`}>
          <ChevronDownIcon size={14} />
        </span>
      </button>

      {expanded && (
        <div className="flex flex-col gap-3 rounded-md bg-surface-2/60 p-3 text-[12px] leading-relaxed text-ink-2">
          <div>
            <span className="font-semibold text-ink">在 Trae / Cursor 等 OpenAI 兼容客户端中</span>
            <p className="mt-0.5">
              选择“OpenAI 兼容”，Base URL 填 <code className="rounded bg-surface px-1 py-0.5 font-mono text-[11px]">{openaiBase}</code>，API Key 填聚元生成的密钥。
            </p>
          </div>
          <div>
            <span className="font-semibold text-ink">模型名称</span>
            <p className="mt-0.5">
              推荐先填写 <code className="rounded bg-surface px-1 py-0.5 font-mono text-[11px]">deepseek-chat</code>。也可以使用
              <code className="mx-1 rounded bg-surface px-1 py-0.5 font-mono text-[11px]">deepseek-reasoner</code>、
              <code className="mx-1 rounded bg-surface px-1 py-0.5 font-mono text-[11px]">deepseek-chat-online</code>、
              <code className="mx-1 rounded bg-surface px-1 py-0.5 font-mono text-[11px]">deepseek-reasoner-online</code>。
            </p>
          </div>
          <div>
            <span className="font-semibold text-ink">命令行示例</span>
            <pre className="mt-1 overflow-x-auto rounded-xl border border-line/80 bg-white px-3 py-2.5 font-mono text-[11px] leading-relaxed text-ink-2">
              {curl}
            </pre>
          </div>
        </div>
      )}
    </Card>
  )
}

function CopyableRow({ value, onCopy }) {
  return (
    <div className="flex items-center gap-2">
      <code className="min-w-0 flex-1 truncate rounded-md border border-line bg-surface-2 px-2 py-1.5 font-mono text-[12px] text-ink-2">
        {value}
      </code>
      <Button size="sm" variant="ghost" icon={CopyIcon} onClick={() => onCopy(value, '已复制地址')} />
    </div>
  )
}

function CreateKeyModal({ open, meta, loading, onClose, onSubmit }) {
  const [name, setName] = useState('')
  const [selected, setSelected] = useState([])
  const [showModels, setShowModels] = useState(false)

  useEffect(() => {
    if (open) {
      setName('')
      setSelected([])
      setShowModels(false)
    }
  }, [open])

  // AUTO 已下线：只展示当前正式支持的四个模型
  const models = (meta?.models || []).filter((m) => m.id !== 'auto')
  const grouped = useMemo(() => {
    const map = {}
    for (const m of models) {
      const key = m.owned_by || 'juyuan'
      ;(map[key] = map[key] || []).push(m.id)
    }
    return map
  }, [models])

  function toggleModel(id) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]))
  }

  return (
    <Modal
      open={open}
      title="新建 API 密钥"
      width="520px"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>取消</Button>
          <Button variant="primary" icon={CheckIcon} loading={loading} onClick={() => onSubmit({ name, models: selected })}>
            生成密钥
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="名称" hint="用于区分不同应用或环境，例如 Trae 桌面端">
          <Input value={name} placeholder="未命名密钥" onChange={(e) => setName(e.target.value)} />
        </Field>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-line/80 bg-surface-2/60 px-3 py-2.5">
          <div>
            <div className="text-[12px] font-medium text-ink-2">可用模型</div>
            <div className="mt-0.5 text-[11px] text-ink-3">
              {selected.length ? `仅允许已选的 ${selected.length} 个模型` : '默认允许全部 4 个 DeepSeek 模型'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowModels((value) => !value)}
            className="text-[11px] font-medium text-brand hover:underline"
          >
            {showModels ? '收起高级选项' : '限制可用模型'}
          </button>
        </div>

        {showModels ? (
          <>
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium text-ink-2">
                选择这个密钥允许调用的模型
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="text-[11px] text-brand hover:underline"
                  onClick={() => setSelected(models.map((m) => m.id))}
                >
                  全选
                </button>
                <button
                  type="button"
                  className="text-[11px] text-ink-3 hover:underline"
                  onClick={() => setSelected([])}
                >
                  全部允许
                </button>
              </div>
            </div>

            <div className="max-h-[220px] overflow-y-auto rounded-xl border border-line/80 bg-white/70">
              {Object.entries(grouped).map(([owner, ids]) => (
                <div key={owner} className="border-b border-line/60 px-3 py-2.5 last:border-b-0">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-3">
                    <span className="size-1.5 rounded-full bg-brand/70" />
                    {owner}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ids.map((id) => {
                      const active = selected.includes(id)
                      return (
                        <button
                          type="button"
                          key={id}
                          onClick={() => toggleModel(id)}
                          className={`ui-press flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[10px] transition-all ${
                            active
                              ? 'border-brand/30 bg-brand-soft text-brand-ink shadow-[inset_0_0_0_1px_rgba(47,134,246,0.08)]'
                              : 'border-line/80 bg-surface-2/70 text-ink-2 hover:border-line-strong hover:bg-white'
                          }`}
                        >
                          {active ? <CheckIcon size={11} /> : null}
                          {id}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : null}

        <div className="flex items-start gap-1.5 text-[11px] text-ink-3">
          <InfoIcon size={13} className="mt-0.5 shrink-0" />
          不限制模型最省心。限制后，这个密钥只能调用你勾选的模型。
        </div>
      </div>
    </Modal>
  )
}

function SecretModal({ open, name, secret, onClose, onCopy }) {
  return (
    <Modal
      open={open}
      title="密钥已生成"
      width="520px"
      onClose={onClose}
      footer={
        <>
          <Button icon={CopyIcon} onClick={() => onCopy(secret, '密钥已复制')}>
            复制密钥
          </Button>
          <Button variant="primary" icon={CheckIcon} onClick={onClose}>
            我已保存
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-start gap-2 rounded-md bg-func-orange-soft px-3 py-2 text-[12px] text-func-orange">
          <AlertIcon size={15} className="mt-0.5 shrink-0" />
          <span>请现在复制并保存。之后仍可在密钥列表中点击“复制密钥”重新取回。</span>
        </div>
        {name ? <div className="text-[12px] text-ink-3">名称：{name}</div> : null}
        <code className="break-all rounded-md border border-line bg-surface-2 px-3 py-2 font-mono text-[12px] text-ink">
          {secret}
        </code>
      </div>
    </Modal>
  )
}

function SectionTitle({ icon: Icon, children, className = '' }) {
  return (
    <div className={`mb-2.5 flex items-center gap-2 text-[13px] font-semibold text-ink-2 ${className}`}>
      <span className="flex size-6 items-center justify-center rounded-lg bg-brand-soft/80 text-brand-ink">
        <Icon size={13} />
      </span>
      {children}
    </div>
  )
}
