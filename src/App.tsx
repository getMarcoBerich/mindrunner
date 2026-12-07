import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { I18nContext, categoryName, difficultyName, joinNames, questionKind, text, useI18n } from './i18n'
import { croatian, useCroatian } from './translate'
import { fetchTrivia } from './trivia'
import { buildBoard, canSkipSpace, categoryForMove, pathLinks, randomLayoutSeed, type Space } from './data/board'
import { categories, freshChoices, questionCategories } from './data/categories'
import { drawDifferentQuestion, drawEstimate, drawQuestion, estimateById, questionById } from './game'
import {
  addTeam,
  applyMove,
  currentTeam,
  legalMoves,
  maxTeams,
  missCount,
  missLimit,
  noteMiss,
  passTurn,
  placeOnBoard,
  removeTeam,
  renameTeam,
  resetRace,
  resolveContest,
  rosterLocked,
  scoreContest,
  startGame,
  type ContestScore,
  type Match,
  type Team,
} from './match'
import {
  loadLive,
  loadMatch,
  loadSeen,
  loadSettings,
  saveLive,
  saveMatch,
  saveSeen,
  saveSettings,
  timerChoices,
} from './storage'
import type { EstimateQuestion } from './data/estimates'
import type { CategoryId, DifficultyFilter, Language, PendingMove, Question, Settings } from './types'

type Screen =
  | { name: 'board' }
  | { name: 'choice'; pending: PendingMove }
  | {
      name: 'asking'
      question: Question
      deadline: number
      totalMs: number
      pending: PendingMove
    }
  | { name: 'reveal'; question: Question; timedOut: boolean; pending: PendingMove }
  | { name: 'preparing'; pending: PendingMove; categoryId: CategoryId | 'estimate' }
  | {
      name: 'estimate'
      question: EstimateQuestion
      deadline: number
      totalMs: number
      pending: PendingMove
      rivalIds: string[]
    }
  | {
      name: 'estimate-reveal'
      question: EstimateQuestion
      pending: PendingMove
      rivalIds: string[]
      guesses: Record<string, string>
      timedOut: boolean
    }

const difficultyOptions: DifficultyFilter[] = ['mixed', 'easy', 'medium', 'hard']

function initialScreen(): { screen: Screen; rememberId: string | null } {
  const live = loadLive()
  const ids = new Set(buildBoard(loadSettings().answersToWin).map((space) => space.id))
  if (!live || !ids.has(live.pending.toId)) return { screen: { name: 'board' }, rememberId: null }
  if (live.phase === 'choice') {
    return { screen: { name: 'choice', pending: live.pending }, rememberId: null }
  }
  if (live.phase === 'estimate' || live.phase === 'estimate-reveal') {
    const estimate = estimateById(live.questionId)
    if (!estimate) return { screen: { name: 'board' }, rememberId: null }
    const guesses = live.guesses ?? {}
    const rivalIds = live.rivalIds ?? []
    if (live.phase === 'estimate-reveal' || live.deadline <= Date.now()) {
      return {
        screen: {
          name: 'estimate-reveal',
          question: estimate,
          pending: live.pending,
          rivalIds,
          guesses,
          timedOut: live.phase === 'estimate' || live.timedOut,
        },
        rememberId: estimate.id,
      }
    }
    return {
      screen: {
        name: 'estimate',
        question: estimate,
        deadline: live.deadline,
        totalMs: live.totalMs,
        pending: live.pending,
        rivalIds,
      },
      rememberId: null,
    }
  }
  const question = live.question ?? questionById(live.questionId)
  if (!question) return { screen: { name: 'board' }, rememberId: null }
  if (live.phase === 'reveal') {
    return {
      screen: { name: 'reveal', question, timedOut: live.timedOut, pending: live.pending },
      rememberId: question.id,
    }
  }
  if (live.deadline <= Date.now()) {
    return {
      screen: { name: 'reveal', question, timedOut: true, pending: live.pending },
      rememberId: question.id,
    }
  }
  return {
    screen: {
      name: 'asking',
      question,
      deadline: live.deadline,
      totalMs: live.totalMs,
      pending: live.pending,
    },
    rememberId: null,
  }
}

function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings)
  const [start] = useState(initialScreen)
  const [seen, setSeen] = useState<Set<string>>(() => {
    const ids = new Set(loadSeen())
    if (start.rememberId) ids.add(start.rememberId)
    return ids
  })
  const [screen, setScreen] = useState<Screen>(start.screen)
  const [match, setMatch] = useState<Match>(() =>
    placeOnBoard(loadMatch(), buildBoard(loadSettings().answersToWin)),
  )
  const board = useMemo(
    () => buildBoard(settings.answersToWin, match.layoutSeed),
    [settings.answersToWin, match.layoutSeed],
  )
  const [now, setNow] = useState(() => Date.now())
  const [notice, setNotice] = useState<string | null>(null)
  const [confirmForget, setConfirmForget] = useState(false)
  const [skipSpaceId, setSkipSpaceId] = useState<string | null>(null)
  const focusSpaceId = useRef<string | null>(null)
  const presentToken = useRef(0)

  useEffect(() => {
    if (screen.name !== 'board') return
    const spaceId = focusSpaceId.current
    if (!spaceId) return
    const frame = requestAnimationFrame(() => {
      focusSpaceId.current = null
      const player =
        spaceId === 'unplaced'
          ? document.getElementById('space-r0-2')
          : document.getElementById(`space-${spaceId}`)
      const choices = [...document.querySelectorAll<HTMLElement>('.space--open')]
      const nodes = choices.length > 0 ? choices : player ? [player] : []
      if (nodes.length === 0) return
      const legendHeight = document.querySelector('.legend')?.getBoundingClientRect().height ?? 0
      const margin = 16
      const top = Math.min(...nodes.map((node) => node.getBoundingClientRect().top)) + window.scrollY
      const bottom =
        Math.max(
          ...nodes.map((node) => node.getBoundingClientRect().bottom),
          player?.getBoundingClientRect().bottom ?? 0,
        ) + window.scrollY
      const available = window.innerHeight - legendHeight - margin * 2
      const height = bottom - top
      const scrollTop =
        height <= available
          ? top - legendHeight - margin - (available - height) / 2
          : top - legendHeight - margin
      window.scrollTo({ top: Math.max(0, scrollTop) })
    })
    return () => cancelAnimationFrame(frame)
  }, [screen, match.started, match.turn, match.winnerId])

  useEffect(() => {
    saveSeen([...seen])
  }, [seen])

  useEffect(() => {
    saveMatch(match)
  }, [match])

  useEffect(() => {
    if (screen.name === 'board' || screen.name === 'preparing') {
      saveLive(null)
      return
    }
    if (screen.name === 'choice') {
      saveLive({
        questionId: '',
        deadline: 0,
        phase: 'choice',
        timedOut: false,
        totalMs: 0,
        pending: screen.pending,
      })
      return
    }
    if (screen.name === 'estimate' || screen.name === 'estimate-reveal') {
      saveLive({
        questionId: screen.question.id,
        deadline: screen.name === 'estimate' ? screen.deadline : 0,
        phase: screen.name,
        timedOut: screen.name === 'estimate-reveal' ? screen.timedOut : false,
        totalMs: screen.name === 'estimate' ? screen.totalMs : 0,
        pending: screen.pending,
        guesses: screen.name === 'estimate-reveal' ? screen.guesses : {},
        rivalIds: screen.rivalIds,
      })
      return
    }
    saveLive({
      questionId: screen.question.id,
      deadline: screen.name === 'asking' ? screen.deadline : 0,
      phase: screen.name,
      timedOut: screen.name === 'reveal' ? screen.timedOut : false,
      totalMs: screen.name === 'asking' ? screen.totalMs : 0,
      pending: screen.pending,
      question: screen.question,
    })
  }, [screen])

  useEffect(() => {
    if (screen.name !== 'asking' && screen.name !== 'estimate') return
    const asking = screen.name === 'asking' ? screen : null
    const id = window.setInterval(() => {
      if (asking && asking.deadline - Date.now() <= 0) {
        setSeen((current) => addId(current, asking.question.id))
        setScreen({ name: 'reveal', question: asking.question, timedOut: true, pending: asking.pending })
        return
      }
      setNow(Date.now())
    }, 200)
    return () => window.clearInterval(id)
  }, [screen])

  useEffect(() => {
    let released = false
    let lock: WakeLockSentinel | null = null
    const request = () => {
      if (!('wakeLock' in navigator) || released) return
      void navigator.wakeLock
        .request('screen')
        .then((next) => {
          if (released) {
            void next.release()
            return
          }
          lock = next
        })
        .catch(() => undefined)
    }
    request()
    const onVisible = () => {
      if (document.visibilityState === 'visible') request()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      released = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release()
    }
  }, [])

  function updateSettings(next: Settings) {
    if (rosterLocked(match)) return
    setSettings(next)
    saveSettings(next)
    setNotice(null)
  }

  function setLanguage(language: Language) {
    const next = { ...settings, language }
    setSettings(next)
    saveSettings(next)
  }

  useEffect(() => {
    document.documentElement.lang = settings.language
  }, [settings.language])

  function setAnswers(answersToWin: number) {
    if (rosterLocked(match)) return
    const next = Math.min(30, Math.max(4, Math.round(answersToWin)))
    if (next === settings.answersToWin) return
    updateSettings({ ...settings, answersToWin: next })
    setSkipSpaceId(null)
    setMatch((current) => freshRace(current))
    setScreen({ name: 'board' })
  }

  function beginGame() {
    if (rosterLocked(match)) return
    focusSpaceId.current = 'unplaced'
    setMatch((current) => startGame(current))
  }

  function openMove(toId: string) {
    if (!match.started) return
    const team = currentTeam(match)
    if (team.spaceId === 'unplaced') {
      setNotice(null)
      setSkipSpaceId(null)
      setMatch((current) => applyMove(current, team.id, toId))
      return
    }
    const destination = board.find((space) => space.id === toId)
    const rivals = match.teams.filter((entry) => entry.id !== team.id && entry.spaceId === toId)
    if (toId !== 'finish' && destination?.kind !== 'start' && rivals.length > 0) {
      openEstimate(team.id, toId, rivals.map((entry) => entry.id))
      return
    }
    if (canSkipSpace(destination) && missCount(team, toId) >= missLimit) {
      setNotice(null)
      setSkipSpaceId(toId)
      return
    }
    const onFinish = toId === 'finish'
    const spaceCategory = onFinish ? null : categoryForMove(board, team.spaceId, toId)
    const categoryId =
      onFinish || spaceCategory === 'random'
        ? rollFinishCategory(
            onFinish ? match.lastFinishCategory : (match.lastRandomCategory ?? null),
            freshChoices(team.chosenCategories),
          )
        : spaceCategory
    const category = categories.find((item) => item.id === categoryId)
    if (!category) return
    if (onFinish) setMatch((current) => ({ ...current, lastFinishCategory: category.id }))
    if (spaceCategory === 'random') setMatch((current) => ({ ...current, lastRandomCategory: category.id }))
    const pending = { teamId: team.id, toId }
    if (category.id === 'choice') {
      setNotice(null)
      setSkipSpaceId(null)
      setConfirmForget(false)
      window.scrollTo(0, 0)
      setScreen({ name: 'choice', pending })
      return
    }
    ask(category.id, pending)
  }

  function openEstimate(teamId: string, toId: string, rivalIds: string[]) {
    const question = drawEstimate(seen)
    if (!question) {
      setNotice(text.noEstimates(settings.language))
      return
    }
    const pending = { teamId, toId }
    void presentEstimate(question, pending, rivalIds)
  }

  async function presentEstimate(
    question: EstimateQuestion,
    pending: PendingMove,
    rivalIds: string[],
  ) {
    const token = ++presentToken.current
    if (settings.language === 'hr') {
      setNotice(null)
      setSkipSpaceId(null)
      setConfirmForget(false)
      window.scrollTo(0, 0)
      setScreen({ name: 'preparing', pending, categoryId: 'estimate' })
      await croatian(`${question.id}:prompt`, question.prompt)
      if (token !== presentToken.current) return
    }
    const started = Date.now()
    const totalMs = settings.seconds * 1000
    setNotice(null)
    setSkipSpaceId(null)
    setConfirmForget(false)
    setNow(started)
    window.scrollTo(0, 0)
    setScreen({
      name: 'estimate',
      question,
      deadline: started + totalMs,
      totalMs,
      pending,
      rivalIds,
    })
  }

  function lockEstimate(guesses: Record<string, string>, timedOut: boolean) {
    if (screen.name !== 'estimate') return
    setSeen((current) => addId(current, screen.question.id))
    setScreen({
      name: 'estimate-reveal',
      question: screen.question,
      pending: screen.pending,
      rivalIds: screen.rivalIds,
      guesses,
      timedOut,
    })
  }

  function settleEstimate() {
    if (screen.name !== 'estimate-reveal') return
    const ids = [screen.pending.teamId, ...screen.rivalIds]
    const scores = scoreContest(ids, numericGuesses(screen.guesses), screen.question.answer)
    const next = resolveContest(match, screen.pending.teamId, screen.pending.toId, scores)
    focusSpaceId.current = next.winnerId ? 'finish' : currentTeam(next).spaceId
    setSkipSpaceId(null)
    setMatch(next)
    setScreen({ name: 'board' })
  }

  function ask(
    categoryId: CategoryId,
    pending: PendingMove,
    fromChoice = false,
    avoid?: { id: string; prompt: string; seen: ReadonlySet<string> },
  ) {
    const category = categories.find((item) => item.id === categoryId)
    if (!category || category.id === 'choice' || category.id === 'random') return
    const answering = match.teams.find((entry) => entry.id === pending.teamId)
    const alreadyChosen = freshChoices(answering?.chosenCategories)
    if (fromChoice && alreadyChosen.includes(category.id)) return
    const token = ++presentToken.current
    setNotice(null)
    setSkipSpaceId(null)
    setConfirmForget(false)
    window.scrollTo(0, 0)
    setScreen({ name: 'preparing', pending, categoryId: category.id })
    if (fromChoice) {
      const picked = category.id
      const teamId = pending.teamId
      setMatch((current) => ({
        ...current,
        teams: current.teams.map((entry) => {
          if (entry.id !== teamId) return entry
          const chosen = freshChoices(entry.chosenCategories)
          if (chosen.includes(picked)) return entry
          const next = [...chosen, picked]
          const exhausted = questionCategories.every((item) => next.includes(item.id))
          return { ...entry, chosenCategories: exhausted ? [] : next }
        }),
      }))
    }
    void loadAndPresent(category.id, pending, token, avoid)
  }

  async function loadAndPresent(
    categoryId: CategoryId,
    pending: PendingMove,
    token: number,
    avoid?: { id: string; prompt: string; seen: ReadonlySet<string> },
  ) {
    const remote = await fetchTrivia(categoryId, settings.difficulty, avoid?.prompt)
    if (token !== presentToken.current) return
    const question =
      remote ??
      (avoid
        ? drawDifferentQuestion(categoryId, settings.difficulty, avoid.seen, avoid.id)
        : drawQuestion(categoryId, settings.difficulty, seen))
    if (!question) {
      setNotice(text.noQuestions(settings.language, categoryName(settings.language, categoryId)))
      setScreen({ name: 'board' })
      return
    }
    await presentQuestion(question, pending, token)
  }

  async function presentQuestion(question: Question, pending: PendingMove, token: number) {
    if (settings.language === 'hr') {
      await Promise.all([
        croatian(`${question.id}:prompt`, question.prompt),
        croatian(`${question.id}:answer`, question.answer),
        ...(question.choices ?? []).map((choice, index) =>
          croatian(`${question.id}:choice:${index}`, choice),
        ),
      ])
      if (token !== presentToken.current) return
    }
    const started = Date.now()
    const totalMs = settings.seconds * 1000
    setNotice(null)
    setSkipSpaceId(null)
    setConfirmForget(false)
    setNow(started)
    window.scrollTo(0, 0)
    setScreen({
      name: 'asking',
      question,
      deadline: started + totalMs,
      totalMs,
      pending,
    })
  }

  function cancelPresent() {
    presentToken.current += 1
    setScreen({ name: 'board' })
  }

  function replaceQuestion() {
    if (screen.name !== 'asking' && screen.name !== 'reveal') return
    const current = screen.question
    const pending = screen.pending
    const blocked = addId(seen, current.id)
    setSeen(blocked)
    ask(current.category, pending, false, { id: current.id, prompt: current.prompt, seen: blocked })
  }

  function showAnswer() {
    if (screen.name !== 'asking') return
    setSeen((current) => addId(current, screen.question.id))
    setScreen({
      name: 'reveal',
      question: screen.question,
      timedOut: false,
      pending: screen.pending,
    })
  }

  function finish(correct: boolean) {
    if (screen.name !== 'reveal') return
    const pending = screen.pending
    const next = correct
      ? applyMove(match, pending.teamId, pending.toId)
      : pending.toId === 'finish'
        ? passTurn(match)
        : noteMiss(match, pending.teamId, pending.toId)
    focusSpaceId.current = next.winnerId ? 'finish' : currentTeam(next).spaceId
    setSkipSpaceId(null)
    setMatch(next)
    setScreen({ name: 'board' })
  }

  function skipNode() {
    const skipping = board.find((space) => space.id === skipSpaceId)
    if (!canSkipSpace(skipping)) return
    const team = currentTeam(match)
    const allowed =
      legalMoves(match, board).includes(skipping.id) && missCount(team, skipping.id) >= missLimit
    if (!allowed) {
      setSkipSpaceId(null)
      return
    }
    const rivals = match.teams.filter((entry) => entry.id !== team.id && entry.spaceId === skipping.id)
    if (rivals.length > 0) {
      setSkipSpaceId(null)
      openEstimate(team.id, skipping.id, rivals.map((entry) => entry.id))
      return
    }
    const next = applyMove(match, team.id, skipping.id)
    focusSpaceId.current = next.winnerId ? 'finish' : currentTeam(next).spaceId
    setSkipSpaceId(null)
    setNotice(null)
    setMatch(next)
  }

  function reroute() {
    setSkipSpaceId(null)
    setNotice(text.pickPath(settings.language))
  }

  function forgetShown() {
    if (!confirmForget) {
      setConfirmForget(true)
      return
    }
    setSeen(new Set())
    setNotice(null)
    setConfirmForget(false)
    setScreen({ name: 'board' })
  }

  const askingTeam = screen.name === 'board' ? null : teamById(match, screen.pending.teamId)

  const language = settings.language

  return (
    <I18nContext.Provider value={{ language, setLanguage }}>
    <div className="app">
      {screen.name === 'board' ? (
        <Race
          match={match}
          board={board}
          settings={settings}
          notice={notice}
          confirmForget={confirmForget}
          onDifficulty={(difficulty) => updateSettings({ ...settings, difficulty })}
          onSeconds={(seconds) => updateSettings({ ...settings, seconds })}
          onAnswers={setAnswers}
          onRename={(id, name) => setMatch((current) => renameTeam(current, id, name))}
          onAdd={() => {
            if (rosterLocked(match)) return
            const starts = board.filter((space) => space.kind === 'start').length
            setMatch((current) => addTeam(current, starts))
          }}
          onRemove={(id) => {
            if (rosterLocked(match)) return
            setMatch((current) => removeTeam(current, id))
          }}
          onChoose={openMove}
          onStart={beginGame}
          onReset={() => {
            setSkipSpaceId(null)
            setMatch((current) => freshRace(current))
          }}
          onForget={forgetShown}
          skipSpaceId={skipSpaceId}
          onSkip={skipNode}
          onReroute={reroute}
        />
      ) : null}
      {screen.name === 'choice' ? (
        <Choice
          teamName={askingTeam?.name ?? text.team(language)}
          opponents={opponentNames(match, screen.pending.teamId, language)}
          destination={destinationLabel(board, screen.pending.toId, language)}
          taken={freshChoices(match.teams.find((entry) => entry.id === screen.pending.teamId)?.chosenCategories)}
          onBack={() => setScreen({ name: 'board' })}
          onPick={(categoryId) => ask(categoryId, screen.pending, true)}
        />
      ) : null}
      {screen.name === 'estimate' ? (
        <Estimate
          question={screen.question}
          teams={[screen.pending.teamId, ...screen.rivalIds]
            .map((id) => teamById(match, id))
            .filter((entry): entry is Team => entry !== undefined)}
          destination={destinationLabel(board, screen.pending.toId, language)}
          secondsLeft={secondsLeft(screen.deadline, now, screen.totalMs)}
          deadline={screen.deadline}
          totalMs={screen.totalMs}
          onBack={() => setScreen({ name: 'board' })}
          onLock={lockEstimate}
        />
      ) : null}
      {screen.name === 'estimate-reveal' ? (
        <EstimateReveal
          question={screen.question}
          scores={scoreContest(
            [screen.pending.teamId, ...screen.rivalIds],
            numericGuesses(screen.guesses),
            screen.question.answer,
          )}
          teams={match.teams}
          timedOut={screen.timedOut}
          onContinue={settleEstimate}
        />
      ) : null}
      {screen.name === 'asking' ? (
        <Asking
          question={screen.question}
          teamName={askingTeam?.name ?? text.team(language)}
          destination={destinationLabel(board, screen.pending.toId, language)}
          secondsLeft={secondsLeft(screen.deadline, now, screen.totalMs)}
          deadline={screen.deadline}
          totalMs={screen.totalMs}
          onBack={() => setScreen({ name: 'board' })}
          onShow={showAnswer}
          onReplace={replaceQuestion}
        />
      ) : null}
      {screen.name === 'reveal' ? (
        <Reveal
          question={screen.question}
          teamName={askingTeam?.name ?? text.team(language)}
          destination={destinationLabel(board, screen.pending.toId, language)}
          timedOut={screen.timedOut}
          onFinish={finish}
          onReplace={replaceQuestion}
        />
      ) : null}
      {screen.name === 'preparing' ? (
        <Preparing
          categoryId={screen.categoryId}
          onBack={cancelPresent}
        />
      ) : null}
    </div>
    </I18nContext.Provider>
  )
}

function Race({
  match,
  board,
  settings,
  notice,
  confirmForget,
  skipSpaceId,
  onDifficulty,
  onSeconds,
  onAnswers,
  onRename,
  onAdd,
  onRemove,
  onChoose,
  onStart,
  onReset,
  onForget,
  onSkip,
  onReroute,
}: {
  match: Match
  board: readonly Space[]
  settings: Settings
  notice: string | null
  confirmForget: boolean
  onDifficulty: (difficulty: DifficultyFilter) => void
  onSeconds: (seconds: number) => void
  onAnswers: (answers: number) => void
  onRename: (id: string, name: string) => void
  onAdd: () => void
  onRemove: (id: string) => void
  onChoose: (spaceId: string) => void
  onStart: () => void
  onReset: () => void
  onForget: () => void
  skipSpaceId: string | null
  onSkip: () => void
  onReroute: () => void
}) {
  const { language, setLanguage } = useI18n()
  const team = currentTeam(match)
  const moves = new Set(legalMoves(match, board))
  const locked = rosterLocked(match)
  const [confirmRound, setConfirmRound] = useState(false)
  const [roundSeed, setRoundSeed] = useState(match.layoutSeed)
  if (roundSeed !== match.layoutSeed) {
    setRoundSeed(match.layoutSeed)
    setConfirmRound(false)
  }
  const startCount = board.filter((space) => space.kind === 'start').length
  const winner = match.winnerId ? teamById(match, match.winnerId) : null
  const skipSpace = skipSpaceId ? board.find((space) => space.id === skipSpaceId) : undefined
  const skipOffer =
    canSkipSpace(skipSpace) && moves.has(skipSpace.id)
      ? (skipSpace.category ? categoryName(language, skipSpace.category) : text.ahead(language))
      : null

  return (
    <main>
      <div className="legend">
        <header className="mast">
          <div className="legend-top">
            <h1>Mindrunner</h1>
            {winner ? (
            <p className="turn" style={{ color: winner.color }}>
              {text.reachesFinish(language, displayName(winner, language))}
            </p>
          ) : match.started ? (
            <p className="turn" style={{ color: team.color }}>
              {team.spaceId === 'unplaced'
                ? text.chooseStart(language, displayName(team, language))
                : text.followPath(language, displayName(team, language))}
            </p>
          ) : (
            <p className="turn">{text.setupHint(language)}</p>
          )}
            {confirmRound ? (
              <div className="round-confirm" role="group" aria-label={text.confirmRound(language)}>
                <span>{text.newRoundAsk(language)}</span>
                <button
                  type="button"
                  className="round-button round-button--yes"
                  onClick={() => {
                    setConfirmRound(false)
                    onReset()
                  }}
                >
                  {text.yes(language)}
                </button>
                <button type="button" className="round-button" onClick={() => setConfirmRound(false)}>
                  {text.cancel(language)}
                </button>
              </div>
            ) : (
              <button type="button" className="round-button" onClick={() => setConfirmRound(true)}>
                {text.newRound(language)}
              </button>
            )}
          </div>
        </header>

        <div className="legend-bar">
        <div className="roster">
          {match.teams.map((entry) => {
            const playing = match.started && entry.id === team.id && !winner
            return (
              <div
                key={entry.id}
                className={`team-chip${playing ? ' is-turn' : ''}`}
                style={{ borderColor: playing ? entry.color : 'transparent' }}
              >
                <span className="pawn" style={{ background: entry.color, color: entry.ink }}>
                  {mark(entry.name)}
                </span>
                <input
                  aria-label={text.teamName(language, entry.name)}
                  value={entry.name}
                  onChange={(event) => onRename(entry.id, event.target.value)}
                />
                {playing ? <span className="now">{text.now(language)}</span> : null}
                {!locked && match.teams.length > 2 ? (
                  <button type="button" className="icon-button" onClick={() => onRemove(entry.id)}>
                    ×
                  </button>
                ) : null}
              </div>
            )
          })}
          {!locked && match.teams.length < Math.min(maxTeams, startCount) ? (
            <button type="button" className="add-team" onClick={onAdd}>
              {text.addTeam(language)}
            </button>
          ) : null}
        </div>

        <div className="lang-switch" role="group" aria-label={text.language(language)}>
          <button type="button" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>
            EN
          </button>
          <button type="button" aria-pressed={language === 'hr'} onClick={() => setLanguage('hr')}>
            HR
          </button>
        </div>
        {locked ? (
          <p className="round-rules">
            {text.roundRules(
              language,
              settings.answersToWin,
              settings.seconds,
              difficultyName(language, settings.difficulty),
            )}
          </p>
        ) : (
          <fieldset className="choices legend-answers">
            <legend>{text.answersToWin(language)}</legend>
            <div className="stepper">
              <button
                type="button"
                onClick={() => onAnswers(settings.answersToWin - 1)}
                disabled={settings.answersToWin <= 4}
              >
                −
              </button>
              <strong>{settings.answersToWin}</strong>
              <button
                type="button"
                onClick={() => onAnswers(settings.answersToWin + 1)}
                disabled={settings.answersToWin >= 30}
              >
                +
              </button>
            </div>
          </fieldset>
        )}
        </div>
        {notice ? <p className="banner warn">{notice}</p> : null}
        {skipOffer ? (
          <div className="skip-offer">
            <p>{text.skipOffer(language, skipOffer)}</p>
            <button type="button" className="round-button round-button--yes" onClick={onSkip}>
              {text.skip(language)}
            </button>
            <button type="button" className="round-button" onClick={onReroute}>
              {text.reroute(language)}
            </button>
          </div>
        ) : null}
      </div>


      {locked ? null : (
        <div className="setup">
          <fieldset className="choices">
            <legend>{text.difficulty(language)}</legend>
            <div className="segment">
              {difficultyOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={settings.difficulty === option}
                  onClick={() => onDifficulty(option)}
                >
                  {difficultyName(language, option)}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="choices">
            <legend>{text.seconds(language)}</legend>
            <div className="segment">
              {timerChoices.map((seconds) => (
                <button
                  key={seconds}
                  type="button"
                  aria-pressed={settings.seconds === seconds}
                  onClick={() => onSeconds(seconds)}
                >
                  {seconds}
                </button>
              ))}
            </div>
          </fieldset>
          <button type="button" className="start-button" onClick={onStart}>
            {text.startGame(language)}
          </button>
          <p className="fine">{text.lockNote(language)}</p>
        </div>
      )}

      <div className="map" style={{ height: `${settings.answersToWin * 8}rem` }} aria-label={text.board(language)}>
        <svg className="map-lines" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ color: team.color }}>
          {pathLinks(board).map((link) => {
            const hot =
              (team.spaceId === link.from.id && moves.has(link.to.id)) ||
              (team.spaceId === link.to.id && moves.has(link.from.id))
            return (
              <line
                key={`${link.from.id}-${link.to.id}`}
                x1={link.from.x}
                y1={link.from.y}
                x2={link.to.x}
                y2={link.to.y}
                className={hot ? 'hot' : undefined}
                vectorEffect="non-scaling-stroke"
              />
            )
          })}
        </svg>
        {board.map((space) => {
          const here = match.teams.filter((entry) => entry.spaceId === space.id)
          const open = moves.has(space.id)
          const category = space.kind === 'category' ? categories.find((item) => item.id === space.category) : undefined
          const label =
            space.kind === 'finish'
              ? text.finishSpace(language)
              : space.kind === 'start'
                ? text.startSpace(language)
                : category
                  ? categoryName(language, category.id)
                  : ''
          const background = category?.color ?? '#2a261f'
          const color = category ? '#1a1612' : '#f4efe6'
          const body = (
            <>
              {space.kind === 'finish' ? (
                <>
                  <BrainMark />
                  <span className="sr-only">{label}</span>
                </>
              ) : (
                <span>{label}</span>
              )}
              <MissMarks teams={match.teams} spaceId={space.id} />
              {here.length > 0 ? (
                <span className="pawns">
                  {here.map((entry) => (
                    <span
                      key={entry.id}
                      className="pawn"
                      style={{ background: entry.color, color: entry.ink }}
                    >
                      {mark(entry.name)}
                    </span>
                  ))}
                </span>
              ) : null}
            </>
          )
          const place = {
            left: `${space.x}%`,
            top: `${space.y}%`,
            background,
            color,
            '--mark': team.color,
          } as CSSProperties
          const className = `node space${open ? ' space--open' : ''}${here.length > 0 ? ' space--occupied' : ''}`
          if (!open) {
            return (
              <div key={space.id} id={`space-${space.id}`} className={className} style={place}>
                {body}
              </div>
            )
          }
          return (
            <button
              key={space.id}
              id={`space-${space.id}`}
              type="button"
              className={className}
              style={place}
              onClick={() => onChoose(space.id)}
            >
              {body}
            </button>
          )
        })}
      </div>

      <footer className="foot">
        <button type="button" className="text-button" onClick={onForget}>
          {confirmForget ? text.forgetAgain(language) : text.forget(language)}
        </button>
      </footer>
    </main>
  )
}

function Choice({
  teamName,
  opponents,
  destination,
  taken,
  onBack,
  onPick,
}: {
  teamName: string
  opponents: string
  destination: string
  taken: readonly CategoryId[]
  onBack: () => void
  onPick: (categoryId: CategoryId) => void
}) {
  const { language } = useI18n()
  const spent = questionCategories.every((category) => taken.includes(category.id))
  const choice = categories.find((item) => item.id === 'choice')
  const team = displayName({ name: teamName }, language)
  return (
    <main className="play">
      <div className="play-top">
        <button type="button" className="text-button" onClick={onBack}>
          {text.back(language)}
        </button>
        <span className="pill" style={{ background: choice?.color }}>
          {choice ? categoryName(language, choice.id) : text.team(language)}
        </span>
      </div>
      <p className="meta">
        {team} · {destination}
      </p>
      <h2 className="prompt">
        {spent ? text.choiceSpent(language) : text.choicePrompt(language, opponents, team)}
      </h2>
      <p className="fine">{text.choiceFine(language, team)}</p>
      <div className="grid grid--categories">
        {questionCategories.map((category) => {
          const used = taken.includes(category.id)
          return (
            <button
              key={category.id}
              type="button"
              className="tile"
              style={{ background: category.color }}
              disabled={used}
              onClick={() => onPick(category.id)}
            >
              <span>{categoryName(language, category.id)}</span>
              {used ? <small>{text.used(language)}</small> : null}
            </button>
          )
        })}
      </div>
    </main>
  )
}

function Estimate({
  question,
  teams,
  destination,
  secondsLeft: left,
  deadline,
  totalMs,
  onBack,
  onLock,
}: {
  question: EstimateQuestion
  teams: readonly Team[]
  destination: string
  secondsLeft: number
  deadline: number
  totalMs: number
  onBack: () => void
  onLock: (guesses: Record<string, string>, timedOut: boolean) => void
}) {
  const [guesses, setGuesses] = useState<Record<string, string>>({})
  const guessesRef = useRef(guesses)
  const locked = useRef(false)
  guessesRef.current = guesses
  const { language } = useI18n()
  const prompt = useCroatian(language, `${question.id}:prompt`, question.prompt)
  const fillRef = useRef<HTMLSpanElement>(null)
  const urgent = left <= 10

  useEffect(() => {
    if (left > 0 || locked.current) return
    locked.current = true
    onLock(guessesRef.current, true)
  }, [left, onLock])

  useEffect(() => {
    const fill = fillRef.current
    if (!fill) return
    let frame = 0
    const draw = () => {
      const ratio = totalMs <= 0 ? 0 : Math.min(1, Math.max(0, (deadline - Date.now()) / totalMs))
      fill.style.transform = `scaleX(${ratio})`
      frame = window.requestAnimationFrame(draw)
    }
    draw()
    return () => window.cancelAnimationFrame(frame)
  }, [deadline, totalMs])

  function lock() {
    if (locked.current) return
    locked.current = true
    onLock(guesses, false)
  }

  return (
    <main className="play">
      <div className="play-top">
        <button type="button" className="text-button" onClick={onBack}>
          {text.back(language)}
        </button>
        <span className="pill" style={{ background: '#f4efe6' }}>
          {text.estimate(language)}
        </span>
      </div>
      <p className="meta">{text.bothTeams(language, destination)}</p>
      <p className={`timer${urgent ? ' urgent' : ''}`} aria-label={text.secondsLeft(language, left)}>
        {left}
      </p>
      <div className={`track${urgent ? ' urgent' : ''}`} aria-hidden="true">
        <span ref={fillRef} />
      </div>
      <h2 className="prompt">{prompt}</h2>
      <p className="fine">{text.closerWins(language)}</p>
      <div className="guesses">
        {teams.map((team) => (
          <label key={team.id} className="guess">
            <span style={{ color: team.color }}>{displayName(team, language)}</span>
            <input
              inputMode="numeric"
              autoComplete="off"
              value={guesses[team.id] ?? ''}
              onChange={(event) => {
                const digits = event.target.value.replace(/[^\d]/g, '')
                setGuesses((current) => ({ ...current, [team.id]: digits }))
              }}
            />
          </label>
        ))}
      </div>
      <button type="button" className="action" onClick={lock}>
        {text.lockAnswers(language)}
      </button>
    </main>
  )
}

function EstimateReveal({
  question,
  scores,
  teams,
  timedOut,
  onContinue,
}: {
  question: EstimateQuestion
  scores: readonly ContestScore[]
  teams: readonly Team[]
  timedOut: boolean
  onContinue: () => void
}) {
  const best = Math.min(...scores.map((score) => score.distance))
  const winners = scores.filter((score) => score.distance === best)
  const losers = scores.filter((score) => score.distance !== best)
  const tied = winners.length === scores.length
  const { language } = useI18n()
  const prompt = useCroatian(language, `${question.id}:prompt`, question.prompt)
  const locale = language === 'hr' ? 'hr-HR' : 'en-US'

  return (
    <main className="play">
      <div className="play-top">
        <span className="pill" style={{ background: '#f4efe6' }}>
          {text.estimate(language)}
        </span>
      </div>
      {timedOut ? <p className="banner warn">{text.timeUp(language)}</p> : null}
      <p className="asked">{prompt}</p>
      <h2 className="answer">{question.answer.toLocaleString(locale)}</h2>
      <ul className="scores">
        {scores.map((score) => {
          const team = teams.find((entry) => entry.id === score.teamId)
          const distance =
            score.guess === null
              ? text.noAnswer(language)
              : text.offBy(language, score.distance.toLocaleString(locale))
          return (
            <li key={score.teamId}>
              <span style={{ color: team?.color }}>{team ? displayName(team, language) : text.team(language)}</span>
              <span>{score.guess === null ? '—' : score.guess.toLocaleString(locale)}</span>
              <span>{distance}</span>
            </li>
          )
        })}
      </ul>
      <p className="prompt">
        {tied
          ? text.sameDistance(language)
          : text.closerLine(
              language,
              namesOf(winners, teams, language),
              winners.length,
              namesOf(losers, teams, language),
              losers.length,
            )}
      </p>
      <button type="button" className="action" onClick={onContinue}>
        {text.continue(language)}
      </button>
    </main>
  )
}

function namesOf(scores: readonly ContestScore[], teams: readonly Team[], language: Language): string {
  const names = scores.map((score) => {
    const team = teams.find((entry) => entry.id === score.teamId)
    return team ? displayName(team, language) : text.team(language)
  })
  return joinNames(language, names)
}

function numericGuesses(guesses: Readonly<Record<string, string>>): Record<string, number | null> {
  const parsed: Record<string, number | null> = {}
  for (const [teamId, value] of Object.entries(guesses)) {
    if (!/^\d+$/.test(value)) {
      parsed[teamId] = null
      continue
    }
    const number = Number(value)
    parsed[teamId] = Number.isFinite(number) ? number : null
  }
  return parsed
}

function Asking({
  question,
  teamName,
  destination,
  secondsLeft: left,
  deadline,
  totalMs,
  onBack,
  onShow,
  onReplace,
}: {
  question: Question
  teamName: string
  destination: string
  secondsLeft: number
  deadline: number
  totalMs: number
  onBack: () => void
  onShow: () => void
  onReplace: () => void
}) {
  const { language } = useI18n()
  const prompt = useCroatian(language, `${question.id}:prompt`, question.prompt)
  const category = categories.find((item) => item.id === question.category)
  const urgent = left <= 10
  const fillRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const fill = fillRef.current
    if (!fill) return
    let frame = 0
    const draw = () => {
      const ratio = totalMs <= 0 ? 0 : Math.min(1, Math.max(0, (deadline - Date.now()) / totalMs))
      fill.style.transform = `scaleX(${ratio})`
      frame = window.requestAnimationFrame(draw)
    }
    draw()
    return () => window.cancelAnimationFrame(frame)
  }, [deadline, totalMs])

  return (
    <main className="play">
      <div className="play-top">
        <button type="button" className="text-button" onClick={onBack}>
          {text.back(language)}
        </button>
        <span className="pill" style={{ background: category?.color }}>
          {category ? categoryName(language, category.id) : ''}
        </span>
      </div>
      <p className="meta">
        {displayName({ name: teamName }, language)} · {destination}
      </p>
      <p className={`timer${urgent ? ' urgent' : ''}`} aria-label={text.secondsLeft(language, left)}>
        {left}
      </p>
      <div className={`track${urgent ? ' urgent' : ''}`} aria-hidden="true">
        <span ref={fillRef} />
      </div>
      <p className="meta">
        {questionKind(language, question.type)} · {difficultyName(language, question.difficulty)}
      </p>
      <h2 className="prompt">{prompt}</h2>
      <ChoiceList question={question} />
      {language === 'hr' ? (
        <button type="button" className="redo" onClick={onReplace}>
          {text.redo(language)}
        </button>
      ) : null}
      <button type="button" className="action" onClick={onShow}>
        {text.showAnswer(language)}
      </button>
    </main>
  )
}

function Reveal({
  question,
  teamName,
  destination,
  timedOut,
  onFinish,
  onReplace,
}: {
  question: Question
  teamName: string
  destination: string
  timedOut: boolean
  onFinish: (correct: boolean) => void
  onReplace: () => void
}) {
  const { language } = useI18n()
  const prompt = useCroatian(language, `${question.id}:prompt`, question.prompt)
  const answer = useCroatian(language, `${question.id}:answer`, question.answer)
  const category = categories.find((item) => item.id === question.category)

  return (
    <main className="play">
      <div className="play-top">
        <span className="pill" style={{ background: category?.color }}>
          {category ? categoryName(language, category.id) : ''}
        </span>
      </div>
      <p className="meta">
        {displayName({ name: teamName }, language)} · {destination}
      </p>
      {timedOut ? <p className="banner warn">{text.timeUp(language)}</p> : null}
      <p className="asked">{prompt}</p>
      <ChoiceList question={question} marked />
      <h2 className="answer">{answer}</h2>
      {language === 'hr' ? (
        <button type="button" className="redo" onClick={onReplace}>
          {text.redo(language)}
        </button>
      ) : null}
      <div className="pair">
        <button type="button" className="action good" onClick={() => onFinish(true)}>
          {text.correct(language)}
        </button>
        <button type="button" className="action bad" onClick={() => onFinish(false)}>
          {text.wrong(language)}
        </button>
      </div>
    </main>
  )
}

function ChoiceList({ question, marked = false }: { question: Question; marked?: boolean }) {
  const choices = question.choices ?? []
  if (choices.length < 2) return null
  return (
    <ul className="choices">
      {choices.map((choice, index) => (
        <ChoiceLine
          key={`${question.id}:${index}`}
          id={`${question.id}:choice:${index}`}
          text={choice}
          marked={marked && choice === question.answer}
        />
      ))}
    </ul>
  )
}

function ChoiceLine({ id, text, marked }: { id: string; text: string; marked: boolean }) {
  const { language } = useI18n()
  const line = useCroatian(language, id, text)
  return <li className={marked ? 'choice choice--answer' : 'choice'}>{line}</li>
}

function Preparing({
  categoryId,
  onBack,
}: {
  categoryId: CategoryId | 'estimate'
  onBack: () => void
}) {
  const { language } = useI18n()
  const category = categoryId === 'estimate' ? undefined : categories.find((item) => item.id === categoryId)
  return (
    <main className="play">
      <div className="play-top">
        <button type="button" className="text-button" onClick={onBack}>
          {text.back(language)}
        </button>
        <span className="pill" style={{ background: category?.color ?? '#f4efe6' }}>
          {categoryId === 'estimate' ? text.estimate(language) : category ? categoryName(language, category.id) : ''}
        </span>
      </div>
      <div className="loading" role="status">
        <span className="spinner" aria-hidden="true" />
        <span className="sr-only">{text.loading(language)}</span>
      </div>
    </main>
  )
}

function BrainMark() {
  return (
    <svg className="brain" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 10c-6 0-10 4-11 9-5 1-9 5-9 10 0 4 3 8 7 9 0 6 5 12 13 12s13-6 13-12c4-1 7-5 7-9 0-5-4-9-9-10-1-5-5-9-11-9z" />
      <path d="M32 14v32" />
      <path d="M22 24c3 2 4 2 7 0" />
      <path d="M35 24c3 2 4 2 7 0" />
      <path d="M21 32c3 2 5 2 8 0" />
      <path d="M35 32c3 2 5 2 8 0" />
      <path d="M24 39c2.5 1.5 4 1.5 8 0" />
    </svg>
  )
}

function teamById(match: Match, id: string): Team | undefined {
  return match.teams.find((team) => team.id === id)
}

function destinationLabel(spaces: readonly Space[], toId: string, language: Language): string {
  if (toId === 'finish') return text.toFinish(language)
  const categoryId = spaces.find((space) => space.id === toId)?.category
  return categoryId ? text.toward(language, categoryName(language, categoryId)) : text.ahead(language)
}

function opponentNames(match: Match, teamId: string, language: Language): string {
  const names = match.teams.filter((team) => team.id !== teamId).map((team) => displayName(team, language))
  if (names.length === 0) return text.opponents(language)
  return joinNames(language, names)
}

function displayName(team: { name: string }, language: Language = 'hr'): string {
  const name = team.name.trim()
  return name.length > 0 ? name : text.team(language)
}

function mark(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
}

function addId(current: Set<string>, id: string): Set<string> {
  if (current.has(id)) return current
  const next = new Set(current)
  next.add(id)
  return next
}

/** Finish and Random. Choice can come up, and then the other teams pick the question. */
function rollFinishCategory(previous: CategoryId | null, chosen: readonly CategoryId[]): CategoryId {
  const choiceSpent = questionCategories.every((category) => chosen.includes(category.id))
  const pool = categories.filter(
    (item) => item.id !== 'random' && item.id !== previous && !(item.id === 'choice' && choiceSpent),
  )
  const pick = pool[Math.floor(Math.random() * pool.length)]
  return pick?.id ?? questionCategories[0]?.id ?? 'history'
}

function MissMarks({ teams, spaceId }: { teams: readonly Team[]; spaceId: string }) {
  const { language } = useI18n()
  const marked = teams.filter((entry) => missCount(entry, spaceId) > 0)
  if (marked.length === 0) return null
  return (
    <span className="misses">
      {marked.map((entry) => {
        const count = missCount(entry, spaceId)
        return (
          <span
            key={entry.id}
            className="miss-set"
            style={{ color: entry.color }}
            aria-label={text.misses(language, displayName(entry, language), count, missLimit)}
          >
            {[1, 2, 3].map((mark) => (
              <span key={mark} className={mark <= count ? 'on' : undefined} />
            ))}
          </span>
        )
      })}
    </span>
  )
}

function freshRace(match: Match): Match {
  return { ...resetRace(match), layoutSeed: randomLayoutSeed() }
}

function secondsLeft(deadline: number, now: number, totalMs: number): number {
  const left = Math.max(0, Math.ceil((deadline - now) / 1000))
  return Math.min(left, Math.round(totalMs / 1000))
}

export default App
