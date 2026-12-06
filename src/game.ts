import { estimates, type EstimateQuestion } from './data/estimates'
import { questions } from './data/questions'
import type { CategoryId, DifficultyFilter, Question } from './types'

export function questionsFor(
  category: CategoryId,
  difficulty: DifficultyFilter,
  seen: ReadonlySet<string>,
): Question[] {
  return questions.filter((question) => {
    if (question.category !== category || seen.has(question.id)) return false
    return difficulty === 'mixed' || question.difficulty === difficulty
  })
}

export function drawQuestion(
  category: CategoryId,
  difficulty: DifficultyFilter,
  seen: ReadonlySet<string>,
): Question | null {
  if (category === 'choice' || category === 'random') return null
  const unseen = questionsFor(category, difficulty, seen)
  const pool = unseen.length > 0 ? unseen : questionsFor(category, difficulty, new Set())
  if (pool.length === 0) return null
  const index = Math.floor(Math.random() * pool.length)
  return pool[index] ?? null
}

/** Another question in the same category, never the one already on screen. */
export function drawDifferentQuestion(
  category: CategoryId,
  difficulty: DifficultyFilter,
  seen: ReadonlySet<string>,
  currentId: string,
): Question | null {
  const blocked = new Set(seen)
  blocked.add(currentId)
  const unseen = questionsFor(category, difficulty, blocked)
  const pool =
    unseen.length > 0
      ? unseen
      : questions.filter(
          (question) =>
            question.id !== currentId &&
            question.category === category &&
            (difficulty === 'mixed' || question.difficulty === difficulty),
        )
  if (pool.length === 0) return null
  return pool[Math.floor(Math.random() * pool.length)] ?? null
}

export function questionById(id: string): Question | undefined {
  return questions.find((question) => question.id === id)
}

export function drawEstimate(seen: ReadonlySet<string>): EstimateQuestion | null {
  const unseen = estimates.filter((question) => !seen.has(question.id))
  const pool = unseen.length > 0 ? unseen : estimates
  if (pool.length === 0) return null
  const index = Math.floor(Math.random() * pool.length)
  return pool[index] ?? null
}

export function estimateById(id: string): EstimateQuestion | undefined {
  return estimates.find((question) => question.id === id)
}
