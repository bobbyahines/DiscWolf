import { describe, expect, it } from 'vitest'
import { createPendingHoles, type Hole, type Player, type RoundRules } from './round'
import { recalculateHoles, scoreHole, validateHoleDraft } from './scoring'

const players: Player[] = ['A', 'B', 'C', 'D'].map((name, index) => ({
  id: name,
  name,
  startingTeeOrder: index + 1,
}))
const rules: RoundRules = {
  wolfTeePosition: 'first',
  scoringMode: 'gross',
  partnerWinPoints: 2,
  partnerLossPoints: 3,
  soloWinPoints: 4,
  soloLossPoints: 5,
  blindWinPoints: 6,
  blindLossPoints: 7,
  tieRule: 'carry',
  pointCashValue: null,
  maxCarryover: null,
}

function hole(choice: 'partner' | 'solo' | 'blind', scores: number[]): Hole {
  return {
    ...createPendingHoles(players)[0]!,
    choice,
    partnerPlayerId: choice === 'partner' ? 'B' : null,
    grossScores: Object.fromEntries(players.map((player, index) => [player.id, scores[index]!])),
    status: 'complete',
  }
}

describe('hole scoring', () => {
  it.each([
    ['partner', [2, 3, 4, 4], 'wolf-team', [2, 2, 0, 0]],
    ['partner', [5, 5, 3, 4], 'opponents', [0, 0, 3, 3]],
    ['solo', [2, 3, 4, 5], 'wolf', [4, 0, 0, 0]],
    ['solo', [4, 3, 4, 5], 'opponents', [0, 5, 5, 5]],
    ['blind', [2, 3, 4, 5], 'wolf', [6, 0, 0, 0]],
    ['blind', [4, 3, 4, 5], 'opponents', [0, 7, 7, 7]],
  ] as const)('scores %s correctly for %s', (choice, scores, winner, points) => {
    const outcome = scoreHole(hole(choice, [...scores]), players, rules, 0)
    expect(outcome.winningSide).toBe(winner)
    expect(players.map((player) => outcome.pointsAwarded[player.id])).toEqual(points)
  })

  it('handles ties, caps, and applies carried points to each winner separately from base points', () => {
    const tied = hole('partner', [3, 4, 3, 4])
    expect(scoreHole(tied, players, { ...rules, tieRule: 'no-points' }, 0).carryoverPoints).toBe(0)
    expect(scoreHole(tied, players, { ...rules, maxCarryover: 3 }, 2).carryoverPoints).toBe(3)
    const result = scoreHole(hole('solo', [5, 3, 4, 5]), players, rules, 3)
    expect(result.pointsAwarded).toEqual({ A: 0, B: 8, C: 8, D: 8 })
    expect(result.basePointsAwarded).toEqual({ A: 0, B: 5, C: 5, D: 5 })
    expect(result.carryoverPoints).toBe(3)
    expect(result.isCarryoverApplied).toBe(true)
  })

  it('recalculates downstream carry after an earlier score edit', () => {
    const first = hole('solo', [3, 3, 4, 5])
    const second = { ...hole('blind', [2, 3, 4, 5]), holeNumber: 2 }
    const third = { ...hole('partner', [2, 3, 4, 5]), holeNumber: 3 }
    const before = recalculateHoles([first, second, third], players, rules)
    expect(before[1]?.outcome?.pointsAwarded.A).toBe(10)
    const after = recalculateHoles([{ ...first, grossScores: { A: 2, B: 3, C: 4, D: 5 } }, second, third], players, rules)
    expect(after[1]?.outcome?.pointsAwarded.A).toBe(6)
    expect(after[2]?.outcome?.pointsAwarded.A).toBe(2)
  })

  it('rejects invalid scores and self-partnership', () => {
    const errors = validateHoleDraft({
      choice: 'partner',
      partnerPlayerId: 'A',
      grossScores: { A: '0', B: '1.5', C: '101', D: '' },
    }, players, 'A')
    expect(errors).toHaveLength(5)
  })

  it('rejects overflowing awards instead of silently losing precision', () => {
    expect(() => scoreHole(hole('solo', [2, 3, 4, 5]), players,
      { ...rules, soloWinPoints: Number.MAX_SAFE_INTEGER }, 1)).toThrow('supported limit')
  })
})
