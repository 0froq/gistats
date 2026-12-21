import { extractThemePalette } from '../../lib/color.mjs'
import type { ThemePalette } from '../../lib/color.mjs'

export type { ThemePalette }

export async function fetchAvatarPalette(
  owner: string,
  signal?: AbortSignal,
): Promise<ThemePalette | null> {
  const response = await fetch(`/v1/avatar/${encodeURIComponent(owner)}`, { signal })
  if (!response.ok) return null
  const blob = await response.blob()
  let bitmap: ImageBitmap | null = null
  try {
    bitmap = await createImageBitmap(blob)
    const size = 48
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return null
    context.drawImage(bitmap, 0, 0, size, size)
    const pixels = context.getImageData(0, 0, size, size).data
    return extractThemePalette(pixels, size, size)
  } catch {
    return null
  } finally {
    bitmap?.close?.()
  }
}
