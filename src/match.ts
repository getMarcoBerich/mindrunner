import { randomLayoutSeed, type Space } from './data/board'
import type { CategoryId } from './types'

export type Team = {
  id: string
  name: string
  color: string
  ink: string
  spaceId: string
  misses: Record<string, number>
  chosenCategories: CategoryId[]
  previousSpaceId: string | null
}

export type Match = {
  teams: Team[]
  turn: number
  winnerId: string | null
  nextSerial: number
  started: boolean
  layoutSeed: number
  lastFinishCategory: CategoryId | null
  lastRandomCategory: CategoryId | null
}

export const missLimit = 3

const pawns = [
  { color: '#e24b4b', ink: '#ffffff' },
  { color: '#3b82f6', ink: '#ffffff' },
  { color: '#3dbe6e', ink: '#102016' },
  { color: '#f0a202', ink: '#1a1408' },
  { color: '#c084fc', ink: '#1a1020' },
  { color: '#f4efe6', ink: '#1a1612' },
] as const

export const maxTeams = pawns.length

export function createMatch(): Match {
  return {
    teams: [makeTeam(1), makeTeam(2)],
    turn: 0,
    winnerId: null,
    nextSerial: 3,
    started: false,
    layoutSeed: randomLayoutSeed(),
    lastFinishCategory: null,
    lastRandomCategory: null,
  }
}

function makeTeam(serial: number): Team {
  const pawn = pawns[(serial - 1) % pawns.length]
  return {
    id: `t${serial}`,
    name: `Team ${serial}`,
    color: pawn.color,
    ink: pawn.ink,
    spaceId: 'unplaced',
    misses: {},
    chosenCategories: [],
    previousSpaceId: null,
  }
}

export function addTeam(match: Match, limit: number = maxTeams): Match {
  if (match.teams.length >= Math.min(maxTeams, limit)) return match
  return {
    ...match,
    nextSerial: match.nextSerial + 1,
    teams: [...match.teams, makeTeam(match.nextSerial)],
  }
}

export function removeTeam(match: Match, id: string): Match {
  if (match.teams.length <= 2) return match
  const teams = match.teams.filter((team) => team.id !== id)
  return { ...match, teams, turn: 0, winnerId: null }
}

export function renameTeam(match: Match, id: string, name: string): Match {
  return {
    ...match,
    teams: match.teams.map((team) => (team.id === id ? { ...team, name } : team)),
  }
}

export function resetRace(match: Match): Match {
  return {
    ...match,
    layoutSeed: randomLayoutSeed(),
    lastFinishCategory: null,
    lastRandomCategory: null,
    turn: 0,
    winnerId: null,
    started: false,
    teams: match.teams.map((team) => ({
      ...team,
      spaceId: 'unplaced',
      misses: {},
      chosenCategories: [],
      previousSpaceId: null,
    })),
  }
}

export function startGame(match: Match): Match {
  if (match.started || match.winnerId) return match
  return { ...match, started: true, turn: 0 }
}

export function rosterLocked(match: Match): boolean {
  return (
    match.started ||
    match.winnerId !== null ||
    match.teams.some((team) => team.spaceId !== 'unplaced')
  )
}

export function currentTeam(match: Match): Team {
  return match.teams[match.turn] ?? match.teams[0]
}

export function placeOnBoard(match: Match, spaces: readonly Space[]): Match {
  const ids = new Set(spaces.map((space) => space.id))
  const missing = match.teams.some(
    (team) => team.spaceId !== 'unplaced' && !ids.has(team.spaceId),
  )
  if (missing) return resetRace(match)
  return {
    ...match,
    teams: match.teams.map((team) => ({
      ...team,
      previousSpaceId:
        team.previousSpaceId && ids.has(team.previousSpaceId) ? team.previousSpaceId : null,
    })),
  }
}

export function legalMoves(match: Match, spaces: readonly Space[]): readonly string[] {
  if (!match.started || match.winnerId) return []
  const team = currentTeam(match)
  if (team.spaceId === 'unplaced') {
    const taken = new Set(match.teams.map((entry) => entry.spaceId))
    return spaces
      .filter((space) => space.kind === 'start' && !taken.has(space.id))
      .map((space) => space.id)
  }
  return spaces.find((space) => space.id === team.spaceId)?.next ?? []
}

export function applyMove(match: Match, teamId: string, toId: string): Match {
  const moving = match.teams.find((team) => team.id === teamId)
  if (!moving || !match.started) return match
  if (moving.spaceId === 'unplaced' && match.teams.some((team) => team.spaceId === toId)) {
    return match
  }
  const teams = match.teams.map((team) =>
    team.id === teamId
      ? {
          ...team,
          spaceId: toId,
          previousSpaceId: team.spaceId === 'unplaced' ? null : team.spaceId,
        }
      : team,
  )
  if (toId === 'finish') {
    return { ...match, teams, winnerId: teamId }
  }
  return { ...match, teams, turn: (match.turn + 1) % teams.length }
}

export function backtrack(match: Match, teamId: string): Match {
  const team = match.teams.find((entry) => entry.id === teamId)
  if (!team?.previousSpaceId) return match
  const teams = match.teams.map((entry) =>
    entry.id === teamId ? { ...entry, spaceId: team.previousSpaceId ?? entry.spaceId, previousSpaceId: null } : entry,
  )
  return { ...match, teams }
}

export type ContestScore = {
  teamId: string
  guess: number | null
  distance: number
}

export function scoreContest(
  teamIds: readonly string[],
  guesses: Readonly<Record<string, number | null>>,
  answer: number,
): ContestScore[] {
  return teamIds.map((teamId) => {
    const guess = guesses[teamId]
    const numeric = typeof guess === 'number' && Number.isFinite(guess) ? guess : null
    return {
      teamId,
      guess: numeric,
      distance: numeric === null ? Number.POSITIVE_INFINITY : Math.abs(numeric - answer),
    }
  })
}

/** Closest guess stays. Everyone else returns to the space they came from. A tie stays put. */
export function resolveContest(
  match: Match,
  arriverId: string,
  toId: string,
  scores: readonly ContestScore[],
): Match {
  const best = Math.min(...scores.map((score) => score.distance))
  const losers = scores.filter((score) => score.distance !== best).map((score) => score.teamId)
  let next = losers.includes(arriverId) ? passTurn(match) : applyMove(match, arriverId, toId)
  for (const id of losers) {
    if (id === arriverId) continue
    next = backtrack(next, id)
  }
  return next
}

export function passTurn(match: Match): Match {
  return { ...match, turn: (match.turn + 1) % match.teams.length }
}

export function missCount(team: Team, spaceId: string): number {
  return team.misses?.[spaceId] ?? 0
}

export function noteMiss(match: Match, teamId: string, spaceId: string): Match {
  const teams = match.teams.map((team) => {
    if (team.id !== teamId) return team
    const count = Math.min(missLimit, (team.misses?.[spaceId] ?? 0) + 1)
    return { ...team, misses: { ...team.misses, [spaceId]: count } }
  })
  return passTurn({ ...match, teams })
}
