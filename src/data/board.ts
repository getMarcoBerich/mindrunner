import { categories } from './categories'
import type { CategoryId } from '../types'

export type Space = {
  id: string
  x: number
  y: number
  kind: 'start' | 'finish' | 'category'
  category?: CategoryId
  next: readonly string[]
}

const topics: CategoryId[] = categories.map((category) => category.id)

type Row = {
  y: number
  xs: number[]
  kind: 'start' | 'category'
}

type MutableSpace = {
  id: string
  x: number
  y: number
  kind: 'start' | 'finish' | 'category'
  category?: CategoryId
  next: string[]
}

export function randomLayoutSeed(): number {
  return Math.floor(Math.random() * 0x1_0000_0000)
}

/** One row per correct answer. The last step is the move onto Finish. */
export function buildBoard(answersToWin: number, layoutSeed = 1): Space[] {
  const steps = Math.min(30, Math.max(4, Math.round(answersToWin)))
  const rows: Row[] = Array.from({ length: steps }, (_, index) => ({
    kind: index === 0 ? 'start' : 'category',
    y: rowY(index, steps),
    xs: xsFor(index, steps - 1),
  }))
  const built: MutableSpace[][] = rows.map((row, rowIndex) =>
    row.xs.map((x, index) => ({
      id: `r${rowIndex}-${index}`,
      x,
      y: row.y,
      kind: row.kind,
      next: [],
    })),
  )

  for (let rowIndex = 0; rowIndex < built.length - 1; rowIndex += 1) {
    const row = built[rowIndex]
    const nextRow = built[rowIndex + 1]
    if (!row || !nextRow) continue
    for (const space of row) {
      const ranked = [...nextRow].sort(
        (a, b) => Math.abs(a.x - space.x) - Math.abs(b.x - space.x) || a.x - b.x,
      )
      const close = ranked.filter((candidate) => Math.abs(candidate.x - space.x) <= 24)
      const picks = (close.length > 0 ? close : ranked).slice(0, 2)
      space.next = picks.map((candidate) => candidate.id)
    }
    for (const target of nextRow) {
      const reached = row.some((space) => space.next.includes(target.id))
      if (reached) continue
      const source = [...row].sort(
        (a, b) => Math.abs(a.x - target.x) - Math.abs(b.x - target.x) || a.x - b.x,
      )[0]
      if (source && !source.next.includes(target.id)) source.next.push(target.id)
    }
  }

  const gate = built[built.length - 1]
  const finish: MutableSpace = { id: 'finish', x: 50, y: finishY(steps), kind: 'finish', next: [] }
  for (const space of gate ?? []) space.next = ['finish']

  for (let rowIndex = 1; rowIndex < built.length; rowIndex += 1) {
    const row = [...(built[rowIndex] ?? [])].sort((a, b) => a.x - b.x)
    for (let index = 0; index < row.length - 1; index += 1) {
      const left = row[index]
      const right = row[index + 1]
      if (!left || !right) continue
      if (!left.next.includes(right.id)) left.next.push(right.id)
      if (!right.next.includes(left.id)) right.next.push(left.id)
    }
  }

  const spaces = [...built.flat(), finish]
  assignCategories(spaces, randomFrom(layoutSeed))
  return spaces
}

/** Circle diameter is 5.5rem on a map that is `steps * 8rem` tall. */
function nodePct(steps: number): number {
  return (5.5 / (steps * 8)) * 100
}

function finishY(steps: number): number {
  return nodePct(steps) / 2 + 1.5
}

function rowY(index: number, steps: number): number {
  const size = nodePct(steps)
  const top = finishY(steps) + size + 2.5
  const bottom = 100 - size / 2 - 1.5
  if (steps <= 1) return bottom
  return bottom - (index * (bottom - top)) / (steps - 1)
}

/** Even counts, and no line joins two spaces of the same category. */
function assignCategories(spaces: MutableSpace[], random: () => number): void {
  const nodes = spaces.filter((space) => space.kind === 'category')
  const byId = new Map(nodes.map((space) => [space.id, space]))
  const neighbors = new Map<string, string[]>()
  for (const space of nodes) neighbors.set(space.id, [])
  for (const space of nodes) {
    for (const nextId of space.next) {
      if (!byId.has(nextId) || nextId === space.id) continue
      const forward = neighbors.get(space.id)
      const backward = neighbors.get(nextId)
      if (forward && !forward.includes(nextId)) forward.push(nextId)
      if (backward && !backward.includes(space.id)) backward.push(space.id)
    }
  }

  const base = Math.floor(nodes.length / topics.length)
  const extraIndexes = new Set(
    shuffle(
      topics.map((_, index) => index),
      random,
    ).slice(0, nodes.length % topics.length),
  )
  const balanced = topics.flatMap((topic, index) =>
    Array.from({ length: base + (extraIndexes.has(index) ? 1 : 0) }, () => topic),
  )

  function conflicts(space: MutableSpace, category: CategoryId, ignoreId?: string): number {
    let count = 0
    for (const id of neighbors.get(space.id) ?? []) {
      if (id === ignoreId) continue
      if (byId.get(id)?.category === category) count += 1
    }
    return count
  }

  function swapDelta(left: MutableSpace, right: MutableSpace): number {
    const leftCategory = left.category
    const rightCategory = right.category
    if (!leftCategory || !rightCategory || leftCategory === rightCategory) return 0
    const before = conflicts(left, leftCategory, right.id) + conflicts(right, rightCategory, left.id)
    const after = conflicts(left, rightCategory, right.id) + conflicts(right, leftCategory, left.id)
    return after - before
  }

  function swap(left: MutableSpace, right: MutableSpace): void {
    const leftCategory = left.category
    left.category = right.category
    right.category = leftCategory
  }

  function resolved(): boolean {
    return nodes.every((space) => space.category && conflicts(space, space.category) === 0)
  }

  for (let attempt = 0; attempt < 24; attempt += 1) {
    const bag = shuffle(balanced, random)
    nodes.forEach((space, index) => {
      space.category = bag[index]
    })
    let idle = 0
    for (let step = 0; step < nodes.length * 40 && !resolved(); step += 1) {
      const crowded = nodes.filter((space) => space.category && conflicts(space, space.category) > 0)
      const space = crowded[Math.floor(random() * crowded.length)]
      if (!space) break
      let best: MutableSpace | undefined
      let bestDelta = 0
      for (const other of nodes) {
        if (other.id === space.id || other.category === space.category) continue
        const delta = swapDelta(space, other)
        if (delta < bestDelta) {
          bestDelta = delta
          best = other
        }
      }
      if (best && bestDelta < 0) {
        swap(space, best)
        idle = 0
        continue
      }
      idle += 1
      if (idle > nodes.length) break
      const other = nodes[Math.floor(random() * nodes.length)]
      if (!other || other.id === space.id || other.category === space.category) continue
      swap(space, other)
    }
    if (resolved()) return
  }
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const next = [...items]
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1))
    const current = next[index]
    const other = next[swap]
    if (current === undefined || other === undefined) continue
    next[index] = other
    next[swap] = current
  }
  return next
}

function randomFrom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function xsFor(index: number, last: number): number[] {
  if (index === 0) return [10, 30, 50, 70, 90]
  if (index === last) return [28, 50, 72]
  if (index % 2 === 1) return [8, 28, 50, 72, 92]
  return [16, 38, 62, 84]
}

export function pathLinks(spaces: readonly Space[]): { from: Space; to: Space }[] {
  const byId = new Map(spaces.map((space) => [space.id, space]))
  const result: { from: Space; to: Space }[] = []
  const seen = new Set<string>()
  for (const from of spaces) {
    for (const id of from.next) {
      const to = byId.get(id)
      if (!to) continue
      const key = from.id < to.id ? `${from.id}|${to.id}` : `${to.id}|${from.id}`
      if (seen.has(key)) continue
      seen.add(key)
      result.push({ from, to })
    }
  }
  return result
}

export function canSkipSpace(space: Space | undefined): space is Space {
  if (!space || space.kind !== 'category') return false
  return !space.next.includes('finish')
}

export function categoryForMove(
  spaces: readonly Space[],
  _fromId: string,
  toId: string,
): CategoryId | null {
  if (toId === 'finish') return null
  const byId = new Map(spaces.map((space) => [space.id, space]))
  return byId.get(toId)?.category ?? null
}
