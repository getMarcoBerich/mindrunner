import { createContext, useContext } from 'react'
import type { CategoryId, Difficulty, DifficultyFilter, Language } from './types'

export type I18n = {
  language: Language
  setLanguage: (language: Language) => void
}

export const I18nContext = createContext<I18n>({
  language: 'hr',
  setLanguage: () => {},
})

export function useI18n(): I18n {
  return useContext(I18nContext)
}

const categories: Record<Language, Record<CategoryId, string>> = {
  en: {
    history: 'History',
    geography: 'Geography',
    science: 'Science',
    computers: 'Computers',
    mathematics: 'Math',
    sport: 'Sport',
    music: 'Music',
    film: 'Film',
    art: 'Art',
    nature: 'Animals',
    books: 'Books',
    television: 'Television',
    games: 'Games',
    showbiz: 'Showbiz',
    choice: 'Choice',
    random: 'Random',
  },
  hr: {
    history: 'Povijest',
    geography: 'Geografija',
    science: 'Znanost',
    computers: 'Računala',
    mathematics: 'Matematika',
    sport: 'Sport',
    music: 'Glazba',
    film: 'Film',
    art: 'Umjetnost',
    nature: 'Životinje',
    books: 'Knjige',
    television: 'Televizija',
    games: 'Igre',
    showbiz: 'Showbiz',
    choice: 'Izbor',
    random: 'Razno',
  },
}

export function categoryName(language: Language, id: CategoryId): string {
  return categories[language][id]
}

export function difficultyName(language: Language, difficulty: Difficulty | DifficultyFilter): string {
  const names: Record<Language, Record<DifficultyFilter, string>> = {
    en: { mixed: 'Mixed', easy: 'Easy', medium: 'Medium', hard: 'Hard' },
    hr: { mixed: 'Mješovito', easy: 'Lako', medium: 'Srednje', hard: 'Teško' },
  }
  return names[language][difficulty]
}

export function questionKind(language: Language, type: 'straight' | 'hint' | 'story'): string {
  if (language === 'hr') {
    if (type === 'hint') return 'Trag'
    if (type === 'story') return 'Priča'
    return 'Pitanje'
  }
  if (type === 'hint') return 'Hint'
  if (type === 'story') return 'Story'
  return 'Question'
}

export function joinNames(language: Language, names: readonly string[]): string {
  const fallback = language === 'hr' ? 'Ekipa' : 'Team'
  if (names.length === 0) return fallback
  if (names.length === 1) return names[0] ?? fallback
  const and = language === 'hr' ? 'i' : 'and'
  if (names.length === 2) return `${names[0]} ${and} ${names[1]}`
  return `${names.slice(0, -1).join(', ')} ${and} ${names[names.length - 1]}`
}

function pick(language: Language, en: string, hr: string): string {
  return language === 'hr' ? hr : en
}

export const text = {
  newRound: (language: Language) => pick(language, 'New round', 'Nova runda'),
  newRoundAsk: (language: Language) => pick(language, 'New round?', 'Nova runda?'),
  yes: (language: Language) => pick(language, 'Yes', 'Da'),
  cancel: (language: Language) => pick(language, 'Cancel', 'Odustani'),
  setupHint: (language: Language) =>
    pick(language, 'Set the teams and the board, then start the game.', 'Postavi ekipe i ploču, pa kreni.'),
  chooseStart: (language: Language, name: string) =>
    pick(language, `${name}, choose a start along the bottom.`, `${name}, odaberi start na dnu.`),
  followPath: (language: Language, name: string) =>
    pick(language, `${name}, follow a highlighted path.`, `${name}, prati označenu stazu.`),
  reachesFinish: (language: Language, name: string) =>
    pick(language, `${name} reaches Brain.`, `${name} stiže na Mozak.`),
  addTeam: (language: Language) => pick(language, 'Add team', 'Dodaj ekipu'),
  answersToWin: (language: Language) => pick(language, 'Answers to win', 'Točnih za pobjedu'),
  skipOffer: (language: Language, space: string) =>
    pick(
      language,
      `Three misses on ${space}. Skip it, or take another path.`,
      `Tri promašaja na polju ${space}. Preskoči ili odaberi drugi put.`,
    ),
  skip: (language: Language) => pick(language, 'Skip', 'Preskoči'),
  reroute: (language: Language) => pick(language, 'Re-route', 'Drugi put'),
  difficulty: (language: Language) => pick(language, 'Difficulty', 'Težina'),
  seconds: (language: Language) => pick(language, 'Seconds', 'Sekunde'),
  startGame: (language: Language) => pick(language, 'Start game', 'Kreni'),
  lockNote: (language: Language) =>
    pick(
      language,
      'Team count, board size, difficulty, and the timer lock when the game starts.',
      'Broj ekipa, veličina ploče, težina i vrijeme zaključavaju se kad igra krene.',
    ),
  forget: (language: Language) => pick(language, 'Forget shown questions', 'Zaboravi postavljena pitanja'),
  forgetAgain: (language: Language) => pick(language, 'Tap again to forget', 'Dodirni još jednom za brisanje'),
  back: (language: Language) => pick(language, 'Back', 'Natrag'),
  choiceSpent: (language: Language) =>
    pick(language, 'Every category has been chosen this round.', 'Sve su kategorije već odabrane u ovoj rundi.'),
  choicePrompt: (language: Language, opponents: string, team: string) =>
    pick(
      language,
      `${opponents}, choose a category for ${team}.`,
      `${opponents}, odaberite kategoriju za ${team}.`,
    ),
  choiceFine: (language: Language, team: string) =>
    pick(
      language,
      `Each category can be chosen once for ${team}. When all of them have been used, every category is available again.`,
      `Svaka se kategorija za ${team} može odabrati jednom. Kad se sve iscrpe, opet su sve slobodne.`,
    ),
  used: (language: Language) => pick(language, 'Used', 'Iskorišteno'),
  estimate: (language: Language) => pick(language, 'Estimate', 'Procjena'),
  bothTeams: (language: Language, destination: string) =>
    pick(language, `Both teams · ${destination}`, `Obje ekipe · ${destination}`),
  closerWins: (language: Language) =>
    pick(language, 'The closer number wins. The other team goes back.', 'Bliži broj pobjeđuje. Druga ekipa se vraća.'),
  lockAnswers: (language: Language) => pick(language, 'Lock answers', 'Zaključaj odgovore'),
  timeUp: (language: Language) => pick(language, 'Time is up', 'Vrijeme je isteklo'),
  noAnswer: (language: Language) => pick(language, 'No answer', 'Nema odgovora'),
  offBy: (language: Language, amount: string) =>
    pick(language, `Off by ${amount}`, `Promašeno za ${amount}`),
  sameDistance: (language: Language) =>
    pick(language, 'Same distance. Nobody goes back.', 'Isti razmak. Nitko se ne vraća.'),
  closerLine: (language: Language, winners: string, winnerCount: number, losers: string, loserCount: number) =>
    language === 'hr'
      ? `${winners} ${winnerCount === 1 ? 'je bliže' : 'su bliže'}. ${losers} ${loserCount === 1 ? 'se vraća' : 'se vraćaju'}.`
      : `${winners} ${winnerCount === 1 ? 'is' : 'are'} closer. ${losers} ${loserCount === 1 ? 'goes' : 'go'} back.`,
  continue: (language: Language) => pick(language, 'Continue', 'Nastavi'),
  showAnswer: (language: Language) => pick(language, 'Show answer', 'Pokaži odgovor'),
  redo: (language: Language) => pick(language, 'New question', 'Novo pitanje'),
  correct: (language: Language) => pick(language, 'Correct', 'Točno'),
  wrong: (language: Language) => pick(language, 'Wrong', 'Netočno'),
  toFinish: (language: Language) => pick(language, 'to Brain', 'Mozak'),
  toward: (language: Language, label: string) => pick(language, `toward ${label}`, label),
  ahead: (language: Language) => pick(language, 'ahead', 'naprijed'),
  team: (language: Language) => pick(language, 'Team', 'Ekipa'),
  secondsLeft: (language: Language, seconds: number) =>
    pick(language, `${seconds} seconds left`, `${seconds} sekundi preostalo`),
  teamName: (language: Language, name: string) => pick(language, `${name} name`, `Ime ekipe ${name}`),
  board: (language: Language) => pick(language, 'Board', 'Ploča'),
  confirmRound: (language: Language) => pick(language, 'Confirm new round', 'Potvrdi novu rundu'),
  misses: (language: Language, name: string, count: number, limit: number) =>
    pick(language, `${name}, ${count} of ${limit} misses`, `${name}, ${count} od ${limit} promašaja`),
  noEstimates: (language: Language) => pick(language, 'No estimate questions are left.', 'Nema više procjena.'),
  noQuestions: (language: Language, label: string) =>
    pick(
      language,
      `No unseen ${label} questions at this difficulty.`,
      `Nema neviđenih pitanja iz kategorije ${label} za ovu težinu.`,
    ),
  pickPath: (language: Language) => pick(language, 'Pick another path.', 'Odaberi drugi put.'),
  startSpace: (language: Language) => pick(language, 'Start', 'Start'),
  finishSpace: (language: Language) => pick(language, 'Brain', 'Mozak'),
  roundRules: (language: Language, answers: number, seconds: number, difficulty: string) =>
    pick(
      language,
      `${answers} answers · ${seconds}s · ${difficulty}`,
      `${answers} točnih · ${seconds} s · ${difficulty}`,
    ),
  now: (language: Language) => pick(language, 'Now', 'Sad'),
  translating: (language: Language) => pick(language, 'Translating…', 'Prevodim…'),
  loading: (language: Language) => pick(language, 'Loading…', 'Učitavam…'),
  language: (language: Language) => pick(language, 'Language', 'Jezik'),
  opponents: (language: Language) => pick(language, 'Opponents', 'Protivnici'),
}
