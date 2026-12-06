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

async function fetchCroatian(text: string, signal?: AbortSignal): Promise<string[]> {
  const url = new URL('https://api.mymemory.translated.net/get')
  url.searchParams.set('q', text)
  url.searchParams.set('langpair', 'en|hr')
  const response = await fetch(url, { signal })
  if (!response.ok) return []
  const data = (await response.json()) as MemoryPayload
  return rankedTranslations(data)
}

/** English stays English when the request fails. A successful line is remembered. */
export async function croatian(id: string, text: string, signal?: AbortSignal): Promise<string> {
  const hit = cachedCroatian(id)
  if (hit) return hit
  const trimmed = text.trim()
  if (/^\d+$/.test(trimmed)) {
    remember(id, trimmed)
    return trimmed
  }
  try {
    const options = await fetchCroatian(text, signal)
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
