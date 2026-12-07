import { useEffect, useState } from 'react'
import type { Language } from './types'

const KEY = 'mindrunner.hr'

function readCache(): Record<string, string> {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    const cache: Record<string, string> = {}
    for (const [id, value] of Object.entries(parsed)) {
      if (typeof value === 'string' && value.length > 0) cache[id] = value
    }
    return cache
  } catch {
    return {}
  }
}

export function cachedCroatian(id: string): string | null {
  return readCache()[id] ?? null
}

function remember(id: string, text: string) {
  const cache = readCache()
  cache[id] = text
  localStorage.setItem(KEY, JSON.stringify(cache))
}

type MemoryMatch = { translation?: string; quality?: string | number; match?: number }
type MemoryPayload = { responseData?: { translatedText?: string }; matches?: MemoryMatch[] }

function rankedTranslations(data: MemoryPayload): string[] {
  const ranked: { text: string; score: number }[] = []
  const top = data.responseData?.translatedText?.trim()
  if (top && !top.includes('MYMEMORY WARNING')) ranked.push({ text: top, score: 101 })
  for (const match of data.matches ?? []) {
    const line = match.translation?.trim()
    if (!line || line.includes('MYMEMORY WARNING')) continue
    const quality = Number(match.quality)
    const score = Number.isFinite(quality) ? quality : Math.round((match.match ?? 0) * 100)
    ranked.push({ text: line, score })
  }
  ranked.sort((a, b) => b.score - a.score)
  const seen = new Set<string>()
  const options: string[] = []
  for (const item of ranked) {
    const key = item.text.toLocaleLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    options.push(item.text)
  }
  return options
}

const NAME_WORD = /^[A-Z][a-z]+(?:-[A-Z][a-z]+)?(?:'[a-z]+)?$/
const NAME_STOP = new Set([
  'United',
  'States',
  'Kingdom',
  'Republic',
  'Islands',
  'Island',
  'New',
  'North',
  'South',
  'East',
  'West',
  'City',
  'Saint',
  'Mount',
  'River',
  'Sea',
  'Ocean',
])

/** Lines that stay as written. Names on a choice list are not sent at all. */
function leaveUntranslated(id: string, text: string): boolean {
  if (/^[\d\s.,:+\-/%]+$/.test(text)) return true
  if (/^[IVXLCDM]+$/i.test(text) && text.length <= 8) return true
  if (/^[A-Z]{2,6}$/.test(text)) return true
  if (!id.includes(':choice:')) return false
  const words = text.split(/\s+/)
  if (words.length < 2 || words.length > 3) return false
  if (words.some((word) => NAME_STOP.has(word))) return false
  return words.every((word) => NAME_WORD.test(word))
}

function contactEmail(): string | null {
  const email = import.meta.env.VITE_TRANSLATE_EMAIL?.trim()
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null
  return email
}

function byteLength(text: string): number {
  return new TextEncoder().encode(text).length
}

/** MyMemory rejects a single line over 500 bytes. */
function piecesOf(text: string): string[] {
  if (byteLength(text) <= 450) return [text]
  const sentences = text.split(/(?<=[.!?])\s+/)
  const groups: string[] = []
  let current = ''
  for (const sentence of sentences) {
    const next = current ? `${current} ${sentence}` : sentence
    if (current && byteLength(next) > 450) {
      groups.push(current)
      current = sentence
    } else {
      current = next
    }
  }
  if (current) groups.push(current)
  return groups.flatMap((group) => {
    if (byteLength(group) <= 450) return [group]
    const words = group.split(/\s+/)
    const lines: string[] = []
    let line = ''
    for (const word of words) {
      const next = line ? `${line} ${word}` : word
      if (line && byteLength(next) > 450) {
        lines.push(line)
        line = word
      } else {
        line = next
      }
    }
    if (line) lines.push(line)
    return lines
  })
}

async function fetchPiece(text: string, signal?: AbortSignal): Promise<string[]> {
  const url = new URL('https://api.mymemory.translated.net/get')
  url.searchParams.set('q', text)
  url.searchParams.set('langpair', 'en|hr')
  const email = contactEmail()
  if (email) url.searchParams.set('de', email)
  const response = await fetch(url, { signal })
  if (!response.ok) return []
  const data = (await response.json()) as MemoryPayload
  return rankedTranslations(data)
}

async function fetchCroatian(text: string, signal?: AbortSignal): Promise<string[]> {
  const pieces = piecesOf(text)
  if (pieces.length === 1) return fetchPiece(pieces[0] ?? text, signal)
  const translated: string[] = []
  for (const piece of pieces) {
    const line = (await fetchPiece(piece, signal))[0]
    if (!line) return []
    translated.push(line)
  }
  return [translated.join(' ')]
}

/** English stays English when the request fails. A successful line is remembered. */
export async function croatian(id: string, text: string, signal?: AbortSignal): Promise<string> {
  const hit = cachedCroatian(id)
  if (hit) return hit
  const trimmed = text.trim()
  if (leaveUntranslated(id, trimmed)) {
    remember(id, trimmed)
    return trimmed
  }
  try {
    const options = await fetchCroatian(trimmed, signal)
    const translated = options[0]
    if (!translated) return text
    remember(id, translated)
    return translated
  } catch {
    return text
  }
}

export function useCroatian(language: Language, id: string, text: string): string {
  const ready = language === 'hr' ? cachedCroatian(id) : null
  const [value, setValue] = useState(ready ?? text)

  useEffect(() => {
    if (language !== 'hr') {
      setValue(text)
      return
    }
    const hit = cachedCroatian(id)
    if (hit) {
      setValue(hit)
      return
    }
    let cancel = false
    void croatian(id, text).then((next) => {
      if (!cancel) setValue(next)
    })
    return () => {
      cancel = true
    }
  }, [language, id, text])

  return value
}
