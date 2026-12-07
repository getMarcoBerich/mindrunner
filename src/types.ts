export type Difficulty = 'easy' | 'medium' | 'hard'

export type QuestionType = 'straight' | 'hint' | 'story'

export type CategoryId =
  | 'history'
  | 'geography'
  | 'science'
  | 'computers'
  | 'mathematics'
  | 'sport'
  | 'music'
  | 'film'
  | 'art'
  | 'nature'
  | 'books'
  | 'television'
  | 'games'
  | 'showbiz'
  | 'choice'
  | 'random'

export type Category = {
  id: CategoryId
  label: string
  short: string
  color: string
}

export type PendingMove = {
  teamId: string
  toId: string
}

export type Question = {
  id: string
  category: CategoryId
  difficulty: Difficulty
  type: QuestionType
  prompt: string
  answer: string
  /** Shuffled options for a prompt that only makes sense with its answers. */
  choices?: readonly string[]
}

export type DifficultyFilter = Difficulty | 'mixed'

export type Language = 'en' | 'hr'

export type Settings = {
  difficulty: DifficultyFilter
  seconds: number
  answersToWin: number
  language: Language
}

export type LiveSnapshot = {
  questionId: string
  deadline: number
  phase: 'asking' | 'reveal' | 'choice' | 'estimate' | 'estimate-reveal'
  timedOut: boolean
  totalMs: number
  pending: PendingMove
  guesses?: Record<string, string>
  rivalIds?: string[]
  question?: Question
}
