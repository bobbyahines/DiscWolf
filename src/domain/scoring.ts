import type { Hole, HoleDraft, HoleOutcome, Player, RoundRules } from './round'

export const MAX_GROSS_SCORE = 100

export function draftForHole(hole: Hole): HoleDraft {
  return hole.draft
    ? { ...hole.draft, grossScores: { ...hole.draft.grossScores } }
    : {
        choice: hole.choice,
        partnerPlayerId: hole.partnerPlayerId,
        grossScores: Object.fromEntries(
          Object.entries(hole.grossScores).map(([id, score]) => [id, String(score)]),
        ),
      }
}

export function validateHoleDraft(
  draft: HoleDraft,
  players: Player[],
  wolfPlayerId: string,
): string[] {
  const errors: string[] = []
  if (!draft.choice) errors.push('Choose a partner, Solo, or Blind.')
  if (
    draft.choice === 'partner' &&
    !players.some((player) => player.id === draft.partnerPlayerId && player.id !== wolfPlayerId)
  ) {
    errors.push('Choose a partner other than the Wolf.')
  }
  for (const player of players) {
    const raw = draft.grossScores[player.id] ?? ''
    const score = Number(raw)
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(score) || score < 1 || score > MAX_GROSS_SCORE) {
      errors.push(`${player.name}: enter a gross score from 1 to ${MAX_GROSS_SCORE}.`)
    }
  }
  return errors
}

function safeAdd(a: number, b: number): number {
  const sum = a + b
  if (!Number.isSafeInteger(sum)) {
    throw new Error('Points exceed the supported limit; this round cannot be calculated safely.')
  }
  return sum
}

export function scoreHole(
  hole: Hole,
  players: Player[],
  rules: RoundRules,
  incomingCarry: number,
): HoleOutcome {
  const errors = validateHoleDraft(draftForHole(hole), players, hole.wolfPlayerId)
  if (errors.length) throw new Error(errors.join(' '))
  const wolfScore = hole.grossScores[hole.wolfPlayerId]
  if (wolfScore === undefined) throw new Error('The Wolf has no gross score.')
  const opponents = players.filter((player) => player.id !== hole.wolfPlayerId)
  let comparison: number
  if (hole.choice === 'partner') {
    const partnerScore = hole.partnerPlayerId ? hole.grossScores[hole.partnerPlayerId] : undefined
    if (partnerScore === undefined) throw new Error('The partner has no gross score.')
    const opposingScores = opponents
      .filter((player) => player.id !== hole.partnerPlayerId)
      .map((player) => hole.grossScores[player.id])
    if (opposingScores.length !== 2 || opposingScores.some((score) => score === undefined)) {
      throw new Error('The opposing team has incomplete gross scores.')
    }
    comparison = wolfScore + partnerScore - ((opposingScores[0] ?? 0) + (opposingScores[1] ?? 0))
  } else {
    const scores = opponents.map((player) => hole.grossScores[player.id])
    if (scores.some((score) => score === undefined)) throw new Error('Opponent scores are incomplete.')
    comparison = wolfScore - Math.min(...scores.filter((score): score is number => score !== undefined))
  }

  const winningSide =
    comparison === 0
      ? 'tie'
      : comparison < 0
        ? hole.choice === 'partner' ? 'wolf-team' : 'wolf'
        : 'opponents'
  const pointsAwarded: Record<string, number> = Object.fromEntries(players.map((p) => [p.id, 0]))
  const basePointsAwarded: Record<string, number> = { ...pointsAwarded }
  const winPoints = hole.choice === 'partner'
    ? rules.partnerWinPoints
    : hole.choice === 'solo' ? rules.soloWinPoints : rules.blindWinPoints
  const lossPoints = hole.choice === 'partner'
    ? rules.partnerLossPoints
    : hole.choice === 'solo' ? rules.soloLossPoints : rules.blindLossPoints

  if (winningSide === 'tie') {
    const carry = rules.tieRule === 'carry'
      ? rules.maxCarryover === null
        ? safeAdd(incomingCarry, winPoints)
        : incomingCarry >= rules.maxCarryover - winPoints
          ? rules.maxCarryover
          : safeAdd(incomingCarry, winPoints)
      : 0
    return { winningSide, carryoverPoints: carry, pointsAwarded, basePointsAwarded, isCarryoverApplied: false }
  }

  const winningPlayers = players.filter((player) => {
    const onWolfSide = player.id === hole.wolfPlayerId ||
      (hole.choice === 'partner' && player.id === hole.partnerPlayerId)
    return winningSide === 'opponents' ? !onWolfSide : onWolfSide
  })
  const base = winningSide === 'opponents' ? lossPoints : winPoints
  for (const player of winningPlayers) {
    basePointsAwarded[player.id] = base
    pointsAwarded[player.id] = safeAdd(base, incomingCarry)
  }
  return {
    winningSide,
    carryoverPoints: incomingCarry,
    pointsAwarded,
    basePointsAwarded,
    isCarryoverApplied: incomingCarry > 0,
  }
}

export function recalculateHoles(holes: Hole[], players: Player[], rules: RoundRules): Hole[] {
  let carry = 0
  let blocked = false
  const totals: Record<string, number> = Object.fromEntries(players.map((p) => [p.id, 0]))
  return holes.map((hole) => {
    if (hole.status !== 'complete') {
      blocked = true
      return hole
    }
    if (blocked) return hole
    const outcome = scoreHole(hole, players, rules, carry)
    for (const player of players) {
      totals[player.id] = safeAdd(totals[player.id] ?? 0, outcome.pointsAwarded[player.id] ?? 0)
    }
    carry = outcome.winningSide === 'tie' ? outcome.carryoverPoints : 0
    return { ...hole, outcome }
  })
}
