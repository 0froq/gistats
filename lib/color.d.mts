export interface ThemePalette {
  light: string
  dark: string
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number]

export function hslToHex(h: number, s: number, l: number): string

export function extractThemePalette(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
): ThemePalette | null

export function hexToHsl(hex: string): [number, number, number] | null

export function paletteFromBase(hex: string, count: number): string[]
