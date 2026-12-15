import { describe, expect, it } from 'vitest'
import {
  createPendingHoles,
  createSetupRound,
  getWolfPlayerId,
  validateSetup,
} from '@/domain/round'

function validSetup() {
  const round = createSetupRound('test-round', '2026-01-01T00:00:00.000Z', () => 'player')
  round.players = round.players.map((player, index) => ({
    ...player,
    id: `player-${index + 1}`,
    name: `Player ${index + 1}`,
  }))
  round.setupDraft = {
    wolfTeePosition: 'first',
    partnerWinPoints: '3',
    partnerLossPoints: '1',
    soloWinPoints: '5',
    soloLossPoints: '2',
    blindWinPoints: '7',
    blindLossPoints: '4',
    tieRule: 'carry',
    pointCashValue: '0.5',
    maxCarryover: '10',
  }
  return round
}

describe('setup validation', () => {
  it('trims names and accepts the configured nonnegative integer rules', () => {
    const round = validSetup()
    round.players[0]!.name = '  Player 1  '

    const result = validateSetup(round)

    expect(result.errors).toEqual({})
    expect(result.value?.players[0]?.name).toBe('Player 1')
    expect(result.value?.rules).toMatchObject({
      scoringMode: 'gross',
      partnerWinPoints: 3,
      pointCashValue: 0.5,
      maxCarryover: 10,
    })
  })

  it('rejects blank and case-insensitive duplicate names', () => {
    const round = validSetup()
    round.players[0]!.name = ' same '
    round.players[1]!.name = 'SAME'
    round.players[2]!.name = ' '

    const result = validateSetup(round)

    expect(result.errors['player-1']).toBe('Player names must be unique.')
    expect(result.errors['player-2']).toBe('Player names must be unique.')
    expect(result.errors['player-3']).toBe('Enter a name for this player.')
    expect(result.value).toBeNull()
  })

  it('rejects invalid required points, cash values, and fractional carryover caps', () => {
    const round = validSetup()
    round.setupDraft.partnerWinPoints = '-1'
    round.setupDraft.pointCashValue = '-0.25'
    round.setupDraft.maxCarryover = '1.5'

    const result = validateSetup(round)

    expect(result.errors.partnerWinPoints).toBeDefined()
    expect(result.errors.pointCashValue).toBeDefined()
    expect(result.errors.maxCarryover).toBeDefined()
    expect(result.value).toBeNull()
  })
})

describe('Wolf rotation', () => {
  it('repeats the four-player order on all 18 holes', () => {
    const round = validSetup()
    const holes = createPendingHoles(round.players)

    expect(holes).toHaveLength(18)
    expect(holes[0]?.wolfPlayerId).toBe('player-1')
    expect(holes[4]?.wolfPlayerId).toBe('player-1')
    expect(holes[17]?.wolfPlayerId).toBe('player-2')
    expect(holes.map((hole) => hole.wolfPlayerId)).toEqual(
      Array.from({ length: 18 }, (_, index) => `player-${(index % 4) + 1}`),
    )
    expect(holes.every((hole) => hole.status === 'pending' && hole.outcome === null)).toBe(true)
    expect(getWolfPlayerId(round.players, 18)).toBe('player-2')
  })
})
