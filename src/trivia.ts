import type { CategoryId, Difficulty, DifficultyFilter, Question } from './types'

const TOKEN_KEY = 'mindrunner.trivia'

/** Open Trivia DB category ids. */
const sources: Partial<Record<CategoryId, readonly number[]>> = {
  history: [23],
  geography: [22],
  science: [17],
  computers: [18],
  mathematics: [19],
  sport: [21],
  music: [12],
  film: [11],
  art: [25],
  nature: [27],
  books: [10],
  television: [14],
  games: [15, 16],
  showbiz: [26],
}

type TriviaItem = {
  difficulty?: string
  question?: string
  correct_answer?: string
  incorrect_answers?: unknown
}

type TriviaPayload = {
  response_code?: number
  token?: string
  results?: TriviaItem[]
}

function decodeHtml(value: string): string {
  const node = document.createElement('textarea')
  node.innerHTML = value
  return node.value
}

function questionId(prompt: string): string {
  let hash = 0
  for (const char of prompt) hash = Math.imul(hash, 31) + char.charCodeAt(0)
  return `otdb-${(hash >>> 0).toString(16)}`
}

function asDifficulty(value: string | undefined): Difficulty {
  if (value === 'easy' || value === 'medium' || value === 'hard') return value
  return 'medium'
}

async function sessionToken(refresh = false): Promise<string | null> {
  if (!refresh) {
    const saved = sessionStorage.getItem(TOKEN_KEY)
    if (saved) return saved
  } else {
    sessionStorage.removeItem(TOKEN_KEY)
  }
  const response = await fetch('https://opentdb.com/api_token.php?command=request')
  if (!response.ok) return null
  const data = (await response.json()) as TriviaPayload
  if (data.response_code !== 0 || typeof data.token !== 'string') return null
  sessionStorage.setItem(TOKEN_KEY, data.token)
  return data.token
}

async function resetToken(token: string): Promise<string | null> {
  const response = await fetch(`https://opentdb.com/api_token.php?command=reset&token=${token}`)
  if (!response.ok) return sessionToken(true)
  const data = (await response.json()) as TriviaPayload
  if (typeof data.token !== 'string') return sessionToken(true)
  sessionStorage.setItem(TOKEN_KEY, data.token)
  return data.token
}

/** Prompts that name options the player cannot see. */
function needsChoices(prompt: string): boolean {
  return /\bwhich of (these|the following|the below)\b|\bwhich one of (these|the following)\b|\ball of (these|the following)\b/i.test(
    prompt,
  )
}

function shuffledChoices(prompt: string, answer: string, incorrect: unknown): string[] | undefined {
  if (!needsChoices(prompt) || !Array.isArray(incorrect)) return undefined
  const extras = incorrect
    .filter((item): item is string => typeof item === 'string')
    .map((item) => decodeHtml(item).trim())
  const unique: string[] = []
  for (const option of [answer, ...extras]) {
    if (!option || unique.some((entry) => entry.toLocaleLowerCase() === option.toLocaleLowerCase())) continue
    unique.push(option)
  }
  if (unique.length < 2) return undefined
  for (let index = unique.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1))
    const current = unique[index] ?? ''
    unique[index] = unique[swap] ?? current
    unique[swap] = current
  }
  return unique
}

function toQuestion(category: CategoryId, item: TriviaItem): Question | null {
  const prompt = typeof item.question === 'string' ? decodeHtml(item.question).trim() : ''
  const answer = typeof item.correct_answer === 'string' ? decodeHtml(item.correct_answer).trim() : ''
  if (!prompt || !answer) return null
  const choices = shuffledChoices(prompt, answer, item.incorrect_answers)
  return {
    id: questionId(prompt),
    category,
    difficulty: asDifficulty(item.difficulty),
    type: 'straight',
    prompt,
    answer,
    ...(choices ? { choices } : {}),
  }
}

async function requestOne(
  category: CategoryId,
  source: number,
  difficulty: DifficultyFilter,
  token: string,
): Promise<{ question: Question | null; code: number }> {
  const url = new URL('https://opentdb.com/api.php')
  url.searchParams.set('amount', '1')
  url.searchParams.set('category', String(source))
  url.searchParams.set('type', 'multiple')
  url.searchParams.set('token', token)
  if (difficulty !== 'mixed') url.searchParams.set('difficulty', difficulty)
  const response = await fetch(url)
  if (!response.ok) return { question: null, code: 5 }
  const data = (await response.json()) as TriviaPayload
  const code = data.response_code ?? 5
  const question = toQuestion(category, data.results?.[0] ?? {})
  return { question: code === 0 ? question : null, code }
}

/** One trivia question for a board category. Null means use the local bank. */
export async function fetchTrivia(
  category: CategoryId,
  difficulty: DifficultyFilter,
  avoidPrompt?: string,
): Promise<Question | null> {
  const pool = sources[category]
  if (!pool || pool.length === 0) return null
  const source = pool[Math.floor(Math.random() * pool.length)] ?? pool[0]
  if (source === undefined) return null
  try {
    let token = await sessionToken()
    if (!token) return null
    let result = await requestOne(category, source, difficulty, token)
    if (result.code === 3 || result.code === 4) {
      token = result.code === 4 ? await resetToken(token) : await sessionToken(true)
      if (!token) return null
      result = await requestOne(category, source, difficulty, token)
    }
    const question = result.question
    if (!question) return null
    if (avoidPrompt && question.prompt.trim() === avoidPrompt.trim()) {
      const again = await requestOne(category, source, difficulty, token)
      return again.question
    }
    return question
  } catch {
    return null
  }
}
