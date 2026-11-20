// LED-Effekt-Vorschau im Browser.
//
// Quelle: src/firmware/FluidNC/src/Leds.cpp (Wirkung der Effekte)
//         docs/firmware/COMMANDS.md (Tabelle "Effect | Speed | Intensity")
//         src/firmware/FluidNC/src/Leds.h (Paletten-Tabellen)
// Uebernommen: die Paletten-Farbtabellen der Firmware und die Bedeutung der
// Regler je Effekt (z. B. nutzt `scan` die Intensitaet fuer die Balkenbreite).
// Angepasst: Die Vorschau ist eine *Naeherung* - sie rechnet im Browser, damit
// der Effekt sofort sichtbar wird, ohne den Tisch zu fragen. Sie soll zeigen,
// "wie sieht das aus", nicht pixelgenau die Firmware nachbilden.
//
// Eigenentwicklung (keine Portierung).

import { findPalette, type LedEffect } from './ledOptions'

export type Rgb = [number, number, number]

const BLACK: Rgb = [0, 0, 0]
const WHITE: Rgb = [255, 255, 255]
const TWO_PI = Math.PI * 2

export interface LedFrame {
  effect: string
  palette: string
  /** Primaerfarbe (#RRGGBB). */
  color: string
  /** Sekundaerfarbe (#RRGGBB). */
  color2: string
  /** Master-Helligkeit 0..255. */
  brightness: number
  /** Tempo 1..255. */
  speed: number
  /** Zweiter Regler 0..255 (Bedeutung je Effekt). */
  intensity: number
  /** Anzahl LEDs im Ring. */
  count: number
  /** Zeit in Sekunden. */
  time: number
}

export function hexToRgb(hex: string): Rgb {
  const raw = hex.replace('#', '')
  const value = raw.length === 3 ? raw.split('').map((part) => part + part).join('') : raw
  const number = Number.parseInt(value, 16)
  if (!Number.isFinite(number)) return [255, 215, 73]
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255]
}

function mix(a: Rgb, b: Rgb, factor: number): Rgb {
  return [
    a[0] + (b[0] - a[0]) * factor,
    a[1] + (b[1] - a[1]) * factor,
    a[2] + (b[2] - a[2]) * factor,
  ]
}

function scale(color: Rgb, factor: number): Rgb {
  // Der Faktor darf nie ueber 1 hinausgehen (z. B. beim Flackern), sonst
  // entstehen Farbwerte ausserhalb 0..255.
  const f = Math.max(0, Math.min(1, factor))
  return [color[0] * f, color[1] * f, color[2] * f]
}

export function rgbToCss(color: Rgb): string {
  const part = (value: number) => Math.max(0, Math.min(255, Math.round(value)))
  return `rgb(${part(color[0])}, ${part(color[1])}, ${part(color[2])})`
}

/** Klassisches Farbrad (die Firmware nutzt es fuer die Palette "rainbow"). */
function wheel(u: number): Rgb {
  const h = ((u % 1) + 1) % 1
  const sector = h * 6
  const index = Math.floor(sector)
  const f = sector - index
  const q = 1 - f
  switch (index % 6) {
    case 0:
      return [255, 255 * f, 0]
    case 1:
      return [255 * q, 255, 0]
    case 2:
      return [0, 255, 255 * f]
    case 3:
      return [0, 255 * q, 255]
    case 4:
      return [255 * f, 0, 255]
    default:
      return [255, 0, 255 * q]
  }
}

/** Farbe aus der aktiven Palette (0..1 -> Farbe). */
export function paletteSample(paletteId: string, u: number): Rgb {
  if (paletteId === 'rainbow') return wheel(u)
  const colors = findPalette(paletteId).colors
  const position = (((u % 1) + 1) % 1) * colors.length
  const index = Math.floor(position) % colors.length
  const factor = position - Math.floor(position)
  return mix(hexToRgb(colors[index]), hexToRgb(colors[(index + 1) % colors.length]), factor)
}

/** Deterministischer Zufall (damit die Vorschau nicht flackert). */
function hash(value: number): number {
  const x = Math.sin(value * 127.1) * 43758.5453
  return x - Math.floor(x)
}

/** Weicher Verlauf 0..1. */
function smooth(value: number): number {
  const x = Math.max(0, Math.min(1, value))
  return x * x * (3 - 2 * x)
}

/** Abstand auf dem Ring (0..0.5). */
function ringDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 1
  return diff > 0.5 ? 1 - diff : diff
}

/** Dreieckswelle 0..1 (hin und her). */
function triangle(phase: number): number {
  const x = ((phase % 1) + 1) % 1
  return x < 0.5 ? x * 2 : 2 - x * 2
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/**
 * Farbe eines LEDs zum Zeitpunkt `time`.
 *
 * `effect` steuert die Form, `intensity` die zweite Bedeutung der Firmware
 * (Balkenbreite, Anzahl Kugeln, ...), `speed` das Tempo.
 */
export function ledColor(frame: LedFrame, index: number): Rgb {
  const count = Math.max(1, frame.count)
  const u = index / count
  // Tempo: 128 entspricht dem Original-Tempo.
  const tempo = frame.time * (0.25 + (frame.speed / 255) * 1.6)
  const intensity = frame.intensity
  const color = hexToRgb(frame.color)
  const color2 = hexToRgb(frame.color2)
  const palette = frame.palette
  // Der zweite Regler zaehlt je nach Effekt (1..5 bei "theater", 1..4 bei
  // "drip", 1..5 bei "bouncing" ...). 128 = ein Element.
  const amount = clamp(Math.round(intensity / 64), 1, 5)

  switch (frame.effect) {
    case 'off':
      return BLACK

    case 'static':
      return color

    case 'rainbow': {
      const repeats = clamp(Math.round(intensity / 128), 1, 4)
      return paletteSample(palette, u * repeats + tempo * 0.12)
    }

    case 'breathe':
      return scale(color, 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(tempo * 1.6)))

    case 'colorloop': {
      const saturation = clamp(intensity / 128, 0, 1)
      const base = wheel(tempo * 0.12)
      return mix(WHITE, base, saturation)
    }

    case 'theater': {
      const gap = clamp(Math.round(intensity / 64), 1, 4)
      const chase = (tempo * 2.2) % 1
      const distance = ringDistance(u, chase)
      return distance < 0.12 ? color : distance < 0.12 + gap * 0.03 ? BLACK : scale(color, 0.08)
    }

    case 'scan': {
      const width = clamp(Math.round(intensity / 64), 1, 5)
      const position = triangle(tempo * 0.35)
      const distance = Math.abs(u - position)
      const trail = Math.max(0, 1 - distance * 6)
      return scale(color, trail * (distance < 0.04 * width ? 1 : 0.25))
    }

    case 'dualscan': {
      const width = clamp(Math.round(intensity / 64), 1, 5)
      const first = triangle(tempo * 0.3)
      const second = triangle(tempo * 0.3 + 0.5)
      const near = (position: number) => Math.max(0, 1 - Math.abs(u - position) * (8 - width))
      const a = near(first)
      const b = near(second)
      if (a > b) return scale(color, a)
      return scale(color2, b)
    }

    case 'running': {
      const wave = Math.max(0, Math.sin(u * TWO_PI * 2 - tempo * 2))
      return scale(color, wave)
    }

    case 'sine': {
      const bands = clamp(Math.round(intensity / 64), 1, 5)
      const value = 0.5 + 0.5 * Math.sin(u * TWO_PI * bands + tempo * 1.4)
      return scale(color, value)
    }

    case 'gradient': {
      const spread = 0.2 + (intensity / 255) * 1.2
      const position = (u + tempo * 0.1) % 1
      const value = smooth((position - 0.5) * spread + 0.5)
      return mix(color, color2, value)
    }

    case 'sinelon': {
      const trail = 0.05 + (1 - intensity / 255) * 0.35
      const position = (tempo * 0.25) % 1
      let behind = position - u
      if (behind < 0) behind += 1
      if (behind > trail) return BLACK
      return scale(wheel(u * 0.6 + tempo * 0.1), (1 - behind / trail) ** 2)
    }

    case 'twinkle': {
      const phase = hash(index * 7.3)
      const rate = 0.6 + (1 - (frame.speed / 255) * 0.5) * 2
      const value = Math.max(0, Math.sin(tempo * rate + phase * TWO_PI))
      const density = clamp(Math.round(intensity / 64), 1, 5)
      const threshold = 1 - density * 0.12
      if (value < threshold) return BLACK
      return scale(paletteSample(palette, u + tempo * 0.05), (value - threshold) / Math.max(0.01, 1 - threshold))
    }

    case 'sparkle': {
      const step = Math.floor(tempo * 4)
      const position = hash(step * 3.7)
      const distance = ringDistance(u, position)
      if (distance < 0.04) return WHITE
      return scale(color, 0.12)
    }

    case 'fire': {
      const column = Math.floor(u * 12)
      const row = Math.floor(tempo * 8 + hash(column) * 10)
      const noise = hash(column * 13.1 + row * 3.3)
      const heat = clamp(noise * 0.7 + (1 - u) * 0.4, 0, 1)
      return paletteSample('heat', heat)
    }

    case 'candle': {
      const flicker = hash(Math.floor(tempo * 12)) * 0.35 + Math.sin(tempo * 9) * 0.12
      return scale(color, 0.7 + flicker * (0.4 + intensity / 255))
    }

    case 'meteor': {
      const trail = 0.08 + (intensity / 255) * 0.35
      const position = (tempo * 0.3) % 1
      let behind = position - u
      if (behind < 0) behind += 1
      if (behind > trail) return BLACK
      return scale(color, (1 - behind / trail) ** 2)
    }

    case 'bouncing': {
      let best = 0
      for (let ball = 0; ball < amount; ball++) {
        const phase = hash(ball * 5.1)
        const y = Math.abs(((tempo * (0.6 + phase * 0.5) + phase) % 1) - 0.5) * 2
        const x = (tempo * (0.4 + phase * 0.3) + phase * 2) % 1
        const distance = Math.hypot(((u - x + 1.5) % 1) - 0.5, y - 0.35)
        best = Math.max(best, Math.max(0, 1 - distance * 6))
      }
      return scale(color, best)
    }

    case 'wipe': {
      const front = (tempo * 0.35) % 1
      const soft = 0.05 + (intensity / 255) * 0.35
      const value = smooth((front - u) / soft + 0.5)
      return mix(color2, color, value)
    }

    case 'juggle': {
      let best = BLACK
      for (let dot = 0; dot < 3; dot++) {
        const phase = hash(dot * 9.7)
        const position = (tempo * (0.5 + phase * 0.4) + phase) % 1
        const distance = ringDistance(u, position)
        if (distance < 0.08) {
          const shade = scale(paletteSample(palette, phase + tempo * 0.1), (1 - distance / 0.08) ** 2)
          best = mix(best, shade, 1)
        }
      }
      return best
    }

    case 'multicomet': {
      let best = BLACK
      for (let comet = 0; comet < 3; comet++) {
        const phase = hash(comet * 11.3)
        const position = (tempo * (0.3 + phase * 0.5) + phase) % 1
        let behind = position - u
        if (behind < 0) behind += 1
        const trail = 0.05 + (1 - intensity / 255) * 0.2
        if (behind <= trail) {
          const shade = scale(paletteSample(palette, phase), (1 - behind / trail) ** 2)
          best = mix(best, shade, 1)
        }
      }
      return best
    }

    case 'glitter': {
      const step = Math.floor(tempo * 6)
      const base = paletteSample(palette, u + tempo * 0.08)
      const spark = hash(index * 17.7 + step)
      if (spark > 0.92) return WHITE
      return scale(base, 0.65)
    }

    case 'dissolve': {
      const step = Math.floor(tempo * (1 + intensity / 128))
      const threshold = hash(index * 23.9 + step)
      const flip = threshold < 0.5
      const amount = smooth((threshold - 0.4) * 6)
      return mix(flip ? color : color2, flip ? color2 : color, amount)
    }

    case 'ripple': {
      let best = 0
      for (let ring = 0; ring < amount; ring++) {
        const phase = hash(ring * 13.3)
        const center = phase
        const radius = ((tempo * 0.5 + phase) % 1)
        const distance = Math.abs(ringDistance(u, center) - radius)
        best = Math.max(best, Math.max(0, 1 - distance * 12))
      }
      return scale(paletteSample(palette, u + tempo * 0.1), best)
    }

    case 'drip': {
      let best = 0
      for (let drop = 0; drop < amount; drop++) {
        const phase = hash(drop * 7.7)
        const x = phase
        const y = ((tempo * (0.8 + phase * 0.4) + phase) % 1)
        const distance = Math.hypot(((u - x + 1.5) % 1) - 0.5, y - 0.5)
        best = Math.max(best, Math.max(0, 1 - distance * 8))
      }
      return scale(color, best)
    }

    case 'lightning': {
      const step = Math.floor(tempo * 1.5)
      const strike = hash(step * 4.4) > 0.75
      const flash = strike ? hash(index * 2.1 + step) : 0
      return flash > 0.5 ? WHITE : scale(WHITE, 0.05)
    }

    case 'fireworks': {
      const step = Math.floor(tempo * (1 + intensity / 128))
      const center = hash(step * 5.5)
      const radius = ((tempo * 0.6 + hash(step * 3.3)) % 1)
      const distance = ringDistance(u, center)
      const value = Math.max(0, 1 - Math.abs(distance - radius) * 10) * (1 - radius)
      return scale(paletteSample(palette, center + radius), value)
    }

    case 'plasma': {
      const a = Math.sin(u * TWO_PI * 2 + tempo)
      const b = Math.sin(u * TWO_PI * 3 - tempo * 0.7)
      const hue = (a + b + 2) / 4
      const depth = 0.35 + (intensity / 255) * 0.65
      return scale(paletteSample(palette, hue + tempo * 0.05), depth)
    }

    case 'heartbeat': {
      const beat = tempo * 1.4
      const first = Math.max(0, Math.sin(beat * TWO_PI))
      const second = Math.max(0, Math.sin((beat - 0.22) * TWO_PI))
      return scale(color, 0.15 + 0.85 * (first ** 3 + second ** 5))
    }

    case 'strobe': {
      const on = (tempo % 0.7) < 0.08
      return on ? scale(color, 1) : scale(color, 0.05)
    }

    case 'police': {
      const red: Rgb = [255, 0, 0]
      const blue: Rgb = [0, 0, 255]
      const half = Math.floor(u * 2) % 2
      const flash = Math.floor(tempo * 3) % 2
      return half === flash ? red : blue
    }

    case 'chase': {
      const width = clamp(Math.round(intensity / 64), 1, 5) * 0.03
      const position = (tempo * 0.35) % 1
      const distance = ringDistance(u, position)
      if (distance < width) return color
      return scale(color2, 0.08)
    }

    case 'railway': {
      const swap = Math.floor(tempo * 0.8) % 2
      const soft = (intensity / 255) * 0.5
      const near = ringDistance(u, 0.5) < 0.06
      if (!near) return mix(color, color2, swap)
      return mix(color, color2, swap ? 1 - soft : soft)
    }

    case 'pacifica': {
      const angle = 0.3 + (intensity / 255) * 1.2
      const wave = 0.5 + 0.5 * Math.sin(u * TWO_PI * 2 + tempo * 1.1 * angle)
      const foam = Math.max(0, wave - 0.75) * 4
      return mix(mix([0, 90, 160], [0, 200, 190], wave), WHITE, foam * 0.7)
    }

    case 'aurora': {
      const curtains = clamp(Math.round(intensity / 64), 1, 5)
      const wave = 0.5 + 0.5 * Math.sin(u * TWO_PI * curtains + tempo * 0.7)
      const green = [0, 220, 130] as Rgb
      const violet = [140, 60, 220] as Rgb
      return scale(mix(violet, green, wave), 0.35 + wave * 0.65)
    }

    case 'pride': {
      const hue = u * 2 + tempo * 0.1
      const brightness = 0.6 + 0.4 * Math.sin(u * TWO_PI * 3 + tempo * 1.4)
      return scale(wheel(hue), brightness)
    }

    case 'colorwaves': {
      const hue = u * (1 + intensity / 255) + tempo * 0.1
      const brightness = 0.6 + 0.4 * Math.sin(u * TWO_PI * 3 + tempo * 1.4)
      return scale(paletteSample(palette, hue), brightness)
    }

    case 'bpm': {
      const beat = (tempo * 2) % 1
      const pulse = Math.max(0, 1 - beat * 3)
      return scale(paletteSample(palette, u + tempo * 0.2), 0.3 + pulse * 0.7)
    }

    case 'ball': {
      // Der Fleck laeuft dem Sandball nach (Theta = 0 oben).
      const angle = (tempo * 0.35) % 1
      const x = 0.5 + Math.sin(angle * TWO_PI) * 0.42
      const y = 0.5 - Math.cos(angle * TWO_PI) * 0.42
      const distance = Math.hypot(u - x, (y - 0.5) * 1)
      const blob = Math.max(0, 1 - distance * 6)
      return mix(scale(color2, 0.12), color, blob)
    }

    default:
      return scale(color, 0.8)
  }
}

/**
 * Alle LED-Farben eines Frames.
 *
 * Die Master-Helligkeit wird hier angewandt (wie in der Firmware: sie
 * skaliert jedes Effektergebnis).
 */
export function ledColors(frame: LedFrame): string[] {
  const master = frame.brightness / 255
  const colors: string[] = []
  for (let index = 0; index < frame.count; index++) {
    colors.push(rgbToCss(scale(ledColor(frame, index), master)))
  }
  return colors
}

/**
 * Standbild eines Effekts fuer die Liste (kein Bildschirm, keine Animation).
 * Fuer jede Position wird der hellste Moment des Effekts genutzt, damit
 * z. B. ein wandernder Balken als solcher erkennbar bleibt.
 */
export function effectSnapshot(
  effect: LedEffect,
  palette: string,
  count = 24,
  color = '#FFD749',
  color2 = '#FF5B42',
): string[] {
  const base: LedFrame = {
    effect: effect.id,
    palette,
    color,
    color2,
    // Standbilder sind Vorschauen: immer 100 %, damit der Effekt erkennbar bleibt.
    brightness: 255,
    speed: 128,
    intensity: 128,
    count,
    time: 0,
  }
  const result: string[] = []
  for (let index = 0; index < count; index++) {
    let best: Rgb = BLACK
    for (let step = 0; step < 24; step++) {
      const color = ledColor({ ...base, time: (step / 24) * 4 }, index)
      const sum = color[0] + color[1] + color[2]
      const bestSum = best[0] + best[1] + best[2]
      if (sum > bestSum) best = color
    }
    result.push(rgbToCss(best))
  }
  return result
}
