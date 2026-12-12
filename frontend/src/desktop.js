/**
 * Tauri runtime bootstrap.
 *
 * Browser development keeps using the Vite proxy / same-origin gateway.
 * The desktop app asks Rust for the dynamically selected gateway endpoint
 * and a per-run admin token before React starts rendering.
 */

import { invoke } from '@tauri-apps/api/core'
import { configureDesktopRuntime } from './api.js'

export function isTauriRuntime() {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export async function initializeApiRuntime() {
  if (!isTauriRuntime()) return null

  const config = await invoke('get_runtime_config')
  if (config?.error) {
    throw new Error(config.error)
  }
  configureDesktopRuntime({
    baseUrl: config.base_url,
    adminToken: config.admin_token,
  })
  return config
}
