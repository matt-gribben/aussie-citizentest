import type { DisplaySettings } from '../types'

/** Sets root.dataset.contrast = 'high' | 'normal' and root.dataset.fontStep = '0' | '1' | '2'. */
export function applyDisplaySettings(
  settings: DisplaySettings,
  root: HTMLElement = document.documentElement,
): void {
  root.dataset.contrast = settings.highContrast ? 'high' : 'normal'
  root.dataset.fontStep = String(settings.fontStep)
}
