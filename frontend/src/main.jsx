/**
 * main.jsx - 前端入口。
 */

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { initializeApiRuntime } from './desktop.js'

async function bootstrap() {
  let startupError = null
  try {
    await initializeApiRuntime()
  } catch (error) {
    startupError = error
    console.error('聚元桌面运行时初始化失败', error)
  }

  if (startupError) {
    const root = document.getElementById('root')
    root.innerHTML = `
      <main style="font-family:'Microsoft YaHei',sans-serif;padding:48px;color:#17304d">
        <h1 style="font-size:24px;margin:0 0 12px">聚元服务启动失败</h1>
        <p style="line-height:1.8;margin:0 0 16px">${String(startupError.message || startupError)}</p>
        <p style="color:#66788c;line-height:1.8;margin:0">请从托盘退出后重新打开聚元；若持续失败，请查看本地日志目录。</p>
      </main>`
    return
  }

  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

bootstrap()
