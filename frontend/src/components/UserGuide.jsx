import {
  AccountsIcon,
  ChatIcon,
  CheckIcon,
  KeyIcon,
  LinkIcon,
  ModelsIcon,
  ShieldIcon,
} from './icons.jsx'
import { Button, Modal, Pill } from './ui.jsx'

const STEPS = [
  {
    number: '1',
    title: '连接 DeepSeek',
    description: '打开左侧「连接」，点击「连接 DeepSeek」，然后在新弹出的专用 Edge 窗口完成登录。',
    icon: LinkIcon,
  },
  {
    number: '2',
    title: '直接开始对话',
    description: '登录成功后回到聚元即可使用「对话」。不需要再手工复制 Cookie 或查找登录判断。',
    icon: ChatIcon,
  },
  {
    number: '3',
    title: '需要给其他应用用时，再创建 API',
    description: '打开左侧「API」，点击「新建密钥」。普通用户不调用 API 时可以跳过这一步。',
    icon: KeyIcon,
  },
]

const FAQS = [
  {
    question: '为什么会弹出一个单独的 Edge 窗口？',
    answer:
      '聚元的界面运行在自己的桌面窗口里；DeepSeek 网页自动化必须在一个独立的专用 Edge 窗口中完成。这个窗口只负责保存 DeepSeek 登录状态并执行网页任务。',
  },
  {
    question: '那个 DeepSeek 窗口可以关闭吗？',
    answer:
      '开始对话或使用 API 时，请保留 DeepSeek 窗口，可以最小化，但不要彻底关闭整个浏览器。关闭聚元主窗口只会隐藏到系统托盘，也不会停止服务。',
  },
  {
    question: '为什么只有 DeepSeek，没有其他模型？',
    answer:
      '当前版本只正式支持 DeepSeek。界面上不再展示 OpenAI、Claude、Gemini 等未完成适配的入口，避免误导。',
  },
  {
    question: '我的登录信息保存在哪里？',
    answer:
      '数据库、加密密钥、账号配置和浏览器登录状态默认保存在本机 %LOCALAPPDATA%\\Juyuan。聚元不会主动上传这些数据。',
  },
  {
    question: '如何彻底退出或升级聚元？',
    answer:
      '关闭主窗口只是隐藏到系统托盘。需要彻底退出时，右键托盘图标选择「退出聚元」。升级可以在“设置与关于 → 软件更新”中完成。',
  },
]

export default function UserGuide({ open, onClose, onNavigate }) {
  return (
    <Modal
      open={open}
      title="聚元使用指南"
      width="740px"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>知道了</Button>
          <Button
            variant="primary"
            icon={LinkIcon}
            onClick={() => {
              onClose?.()
              onNavigate?.()
            }}
          >
            去连接 DeepSeek
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#eaf4ff] via-white to-[#eefbf7] p-4 ring-1 ring-brand/10">
          <div className="flex items-start gap-3">
            <img src="./juyuan-logo.png" alt="" className="size-12 rounded-2xl bg-white object-contain shadow-sm" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[16px] font-semibold text-ink">第一次用聚元，照着下面做就行</h3>
                <Pill tone="brand">约 2 分钟</Pill>
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-ink-2">
                聚元把 DeepSeek 网页版变成聚元对话和本地 API。你只需要连接一次 DeepSeek。
              </p>
            </div>
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-[13px] font-semibold text-ink">三步开始</h3>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {STEPS.map((step) => {
              const Icon = step.icon
              return (
                <div key={step.number} className="rounded-xl border border-line/80 bg-white/75 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex size-8 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
                      <Icon size={16} />
                    </span>
                    <span className="flex size-5 items-center justify-center rounded-full bg-ink text-[10px] font-semibold text-white">
                      {step.number}
                    </span>
                  </div>
                  <div className="text-[12px] font-semibold text-ink">{step.title}</div>
                  <p className="mt-1 text-[11px] leading-relaxed text-ink-3">{step.description}</p>
                </div>
              )
            })}
          </div>
        </section>

        <section className="rounded-xl border border-brand/15 bg-brand-soft/55 p-3.5">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-brand-ink">
            <ShieldIcon size={15} />
            两个浏览器各自负责什么？
          </div>
          <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
            <div className="rounded-lg bg-white/80 px-3 py-2.5">
              <div className="flex items-center gap-2 text-[12px] font-medium text-ink">
                <AccountsIcon size={14} className="text-brand" />
                聚元主窗口
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-3">
                管理连接、对话和 API。由桌面应用内置窗口显示，不是日常浏览器。
              </p>
            </div>
            <div className="rounded-lg bg-white/80 px-3 py-2.5">
              <div className="flex items-center gap-2 text-[12px] font-medium text-ink">
                <ModelsIcon size={14} className="text-brand" />
                DeepSeek 专用 Edge 窗口
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-3">
                只用于登录 https://chat.deepseek.com 和执行网页任务；可以最小化，使用时不要关闭。
              </p>
            </div>
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-[13px] font-semibold text-ink">接入其他应用时</h3>
          <div className="rounded-xl border border-line/80 bg-white/75 p-3.5 text-[12px] leading-relaxed text-ink-2">
            <div className="flex items-start gap-2">
              <CheckIcon size={15} className="mt-0.5 shrink-0 text-func-emerald" />
              <span>
                在「API」页面创建密钥，再把页面上显示的 <strong>OpenAI 兼容 Base URL</strong> 填入
                Trae、Cursor、Cherry Studio 等应用。推荐模型名先填
                <code className="mx-1 rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px]">
                  deepseek-chat
                </code>
                。
              </span>
            </div>
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-[13px] font-semibold text-ink">常见问题</h3>
          <div className="divide-y divide-line/70 overflow-hidden rounded-xl border border-line/80 bg-white/70">
            {FAQS.map((item) => (
              <details key={item.question} className="group px-3.5 py-2.5">
                <summary className="cursor-pointer list-none text-[12px] font-medium text-ink-2 marker:hidden">
                  <span className="flex items-center justify-between gap-3">
                    {item.question}
                    <span className="text-ink-3 transition-transform group-open:rotate-45">＋</span>
                  </span>
                </summary>
                <p className="mt-2 text-[11px] leading-relaxed text-ink-3">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </Modal>
  )
}
