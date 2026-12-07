import { questionCategories } from './data/categories'
import { randomLayoutSeed } from './data/board'
import { createMatch, maxTeams, missLimit, type Match, type Team } from './match'
import type {
  CategoryId,
  Difficulty,
  DifficultyFilter,
  Language,
  LiveSnapshot,
  PendingMove,
  Question,
  QuestionType,
  Settings,
} from './types'

const SEEN_KEY = 'mindrunner.seen'
const SETTINGS_KEY = 'mindrunner.settings'
const LIVE_KEY = 'mindrunner.live'
const MATCH_KEY = 'mindrunner.match'

export const timerChoices = [30, 45, 60, 90, 120] as const

const difficulties: DifficultyFilter[] = ['mixed', 'easy', 'medium', 'hard']
const languages: Language[] = ['en', 'hr']

export const defaultSettings: Settings = {
  difficulty: 'mixed',
  seconds: 90,
  answersToWin: 10,
  language: 'hr',
}

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

export function loadSeen(): string[] {
  const parsed = readJson(SEEN_KEY)
  if (!Array.isArray(parsed)) return []
  return parsed.filter((id): id is string => typeof id === 'string')
}

export function saveSeen(ids: readonly string[]): void {
  localStorage.setItem(SEEN_KEY, JSON.stringify(ids))
}

export function loadSettings(): Settings {
  const parsed = readJson(SETTINGS_KEY)
  if (!parsed || typeof parsed !== 'object') return defaultSettings
  const record = parsed as Partial<Settings>
  const difficulty = difficulties.includes(record.difficulty as DifficultyFilter)
    ? (record.difficulty as DifficultyFilter)
    : defaultSettings.difficulty
  const seconds = timerChoices.includes(record.seconds as (typeof timerChoices)[number])
    ? (record.seconds as number)
    : defaultSettings.seconds
  const answersToWin =
    typeof record.answersToWin === 'number' && Number.isFinite(record.answersToWin)
      ? Math.min(30, Math.max(4, Math.round(record.answersToWin)))
      : defaultSettings.answersToWin
  const language = languages.includes(record.language as Language)
    ? (record.language as Language)
    : defaultSettings.language
  return { difficulty, seconds, answersToWin, language }
}

export function saveSettings(settings: Settings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}

export function loadLive(): LiveSnapshot | null {
  try {
    const raw = sessionStorage.getItem(LIVE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<LiveSnapshot>
    const pending = readPending(parsed.pending)
    if (!pending) return null
    if (parsed.phase === 'choice') {
      return {
        questionId: '',
        deadline: 0,
        phase: 'choice',
        timedOut: false,
        totalMs: 0,
        pending,
      }
    }
    if (parsed.phase === 'estimate' || parsed.phase === 'estimate-reveal') {
      if (typeof parsed.questionId !== 'string' || parsed.questionId.length === 0) return null
      return {
        questionId: parsed.questionId,
        deadline: typeof parsed.deadline === 'number' ? parsed.deadline : 0,
        phase: parsed.phase,
        timedOut: Boolean(parsed.timedOut),
        totalMs: typeof parsed.totalMs === 'number' ? parsed.totalMs : 0,
        pending,
        guesses: readGuesses(parsed.guesses),
        rivalIds: readIds(parsed.rivalIds),
      }
    }
    if (typeof parsed.questionId !== 'string' || parsed.questionId.length === 0) return null
    if (parsed.phase !== 'asking' && parsed.phase !== 'reveal') return null
    if (typeof parsed.deadline !== 'number' || typeof parsed.totalMs !== 'number') return null
    return {
      questionId: parsed.questionId,
      deadline: parsed.deadline,
      phase: parsed.phase,
      timedOut: Boolean(parsed.timedOut),
      totalMs: parsed.totalMs,
      pending,
      question: readQuestion(parsed.question) ?? undefined,
    }
  } catch {
    return null
  }
}

export function saveLive(snapshot: LiveSnapshot | null): void {
  if (!snapshot) {
    sessionStorage.removeItem(LIVE_KEY)
    return
  }
  sessionStorage.setItem(LIVE_KEY, JSON.stringify(snapshot))
}

export function loadMatch(): Match {
  try {
    const raw = sessionStorage.getItem(MATCH_KEY)
    if (!raw) return createMatch()
    return parseMatch(JSON.parse(raw) as unknown) ?? createMatch()
  } catch {
    return createMatch()
  }
}

export function saveMatch(match: Match): void {
  sessionStorage.setItem(MATCH_KEY, JSON.stringify(match))
}

function readPending(value: unknown): PendingMove | null {
  if (!value || typeof value !== 'object') return null
  const pending = value as Partial<PendingMove>
  if (typeof pending.teamId !== 'string' || typeof pending.toId !== 'string') return null
  return { teamId: pending.teamId, toId: pending.toId }
}

function parseMatch(value: unknown): Match | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Partial<Match>
  if (!Array.isArray(record.teams) || record.teams.length < 2 || record.teams.length > maxTeams) {
    return null
  }
  const teams: Team[] = []
  for (const item of record.teams) {
    if (!item || typeof item !== 'object') return null
    const team = item as Partial<Team>
    if (typeof team.id !== 'string' || typeof team.name !== 'string') return null
    if (typeof team.color !== 'string' || typeof team.ink !== 'string') return null
    if (typeof team.spaceId !== 'string') return null
    teams.push({
      id: team.id,
      name: team.name,
      color: team.color,
      ink: team.ink,
      spaceId: team.spaceId,
      misses: readMisses(team.misses),
      chosenCategories: readChosen(team.chosenCategories),
      previousSpaceId: typeof team.previousSpaceId === 'string' ? team.previousSpaceId : null,
    })
  }
  const turn = typeof record.turn === 'number' ? Math.floor(record.turn) : 0
  const winnerId = typeof record.winnerId === 'string' ? record.winnerId : null
  const nextSerial = typeof record.nextSerial === 'number' ? record.nextSerial : teams.length + 1
  const placed = teams.some((team) => team.spaceId !== 'unplaced')
  const started = typeof record.started === 'boolean' ? record.started : placed || winnerId !== null
  const layoutSeed =
    typeof record.layoutSeed === 'number' && Number.isFinite(record.layoutSeed)
      ? Math.floor(record.layoutSeed)
      : randomLayoutSeed()
  const lastFinishCategory = isRolledCategory(record.lastFinishCategory) ? record.lastFinishCategory : null
  const lastRandomCategory = isRolledCategory(record.lastRandomCategory) ? record.lastRandomCategory : null
  return {
    teams,
    turn: ((turn % teams.length) + teams.length) % teams.length,
    winnerId: teams.some((team) => team.id === winnerId) ? winnerId : null,
    nextSerial,
    started,
    layoutSeed,
    lastFinishCategory,
    lastRandomCategory,
  }
}

function isAskedCategory(value: unknown): value is CategoryId {
  return typeof value === 'string' && questionCategories.some((category) => category.id === value)
}

function isRolledCategory(value: unknown): value is CategoryId {
  return value === 'choice' || isAskedCategory(value)
}

function readChosen(value: unknown): CategoryId[] {
  if (!Array.isArray(value)) return []
  const chosen: CategoryId[] = []
  for (const item of value) {
    if (!isAskedCategory(item) || chosen.includes(item)) continue
    chosen.push(item)
  }
  return chosen
}

function readQuestion(value: unknown): Question | null {
  if (!value || typeof value !== 'object') return null
  const question = value as Partial<Question>
  if (typeof question.id !== 'string' || question.id.length === 0) return null
  if (typeof question.prompt !== 'string' || question.prompt.length === 0) return null
  if (typeof question.answer !== 'string' || question.answer.length === 0) return null
  if (!isAskedCategory(question.category) || !isDifficulty(question.difficulty)) return null
  const choices = Array.isArray(question.choices)
    ? question.choices.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : []
  return {
    id: question.id,
    category: question.category,
    difficulty: question.difficulty,
    type: isQuestionType(question.type) ? question.type : 'straight',
    prompt: question.prompt,
    answer: question.answer,
    ...(choices.length > 1 ? { choices } : {}),
  }
}

function isDifficulty(value: unknown): value is Difficulty {
  return value === 'easy' || value === 'medium' || value === 'hard'
}

function isQuestionType(value: unknown): value is QuestionType {
  return value === 'straight' || value === 'hint' || value === 'story'
}

function readGuesses(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object') return {}
  const guesses: Record<string, string> = {}
  for (const [teamId, guess] of Object.entries(value)) {
    if (typeof guess === 'string') guesses[teamId] = guess
  }
  return guesses
}

function readIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((id): id is string => typeof id === 'string')
}

function readMisses(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object') return {}
  const misses: Record<string, number> = {}
  for (const [spaceId, count] of Object.entries(value)) {
    if (typeof count !== 'number' || !Number.isFinite(count)) continue
    misses[spaceId] = Math.min(missLimit, Math.max(0, Math.floor(count)))
  }
  return misses
}
