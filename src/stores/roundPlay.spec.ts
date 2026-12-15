import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { draftForHole } from '@/domain/scoring'
import { useRoundsStore } from './rounds'

function startRound() {
  const store = useRoundsStore()
  const round = store.openSession('play')!
  const players = round.players.map((player, index) => ({ ...player, name: `Player ${index + 1}` }))
  store.updateSetupDraft('play', players, {
    wolfTeePosition: 'first',
    partnerWinPoints: '2', partnerLossPoints: '1',
    soloWinPoints: '4', soloLossPoints: '2',
    blindWinPoints: '6', blindLossPoints: '3',
    tieRule: 'carry', pointCashValue: '', maxCarryover: '',
  })
  expect(store.startRound('play')).toBe(true)
  return store
}

function fillHole(store: ReturnType<typeof useRoundsStore>, holeNumber: number, tie = false) {
  const round = store.getRound('play')!
  const hole = round.holes[holeNumber - 1]!
  const grossScores = Object.fromEntries(round.players.map((player) => [
    player.id, player.id === hole.wolfPlayerId ? '3' : tie ? '3' : '4',
  ]))
  expect(store.updateHoleDraft('play', holeNumber, {
    choice: 'solo', partnerPlayerId: null, grossScores,
  })).toBe(true)
  expect(store.confirmHole('play', holeNumber)).toBe(true)
}

describe('recording rounds', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('restores partial drafts without awarding points and requires valid confirmation', () => {
    let store = startRound()
    const round = store.getRound('play')!
    const id = round.players[0]!.id
    expect(store.updateHoleDraft('play', 1, {
      choice: 'solo', partnerPlayerId: null, grossScores: { [id]: '0' },
    })).toBe(true)
    expect(store.confirmHole('play', 1)).toBe(false)
    expect(store.getRound('play')?.holes[0]?.outcome).toBeNull()
    setActivePinia(createPinia())
    store = useRoundsStore()
    const restored = store.openSession('play')!
    expect(restored.activeHoleNumber).toBe(1)
    expect(restored.holes[0]?.draft?.grossScores[id]).toBe('0')
    expect(restored.holes[0]?.draft?.choice).toBe('solo')
  })

  it('completes 18 holes and recalculates later outcomes when an earlier hole is edited', () => {
    let store = startRound()
    for (let number = 1; number <= 18; number += 1) {
      expect(store.selectHole('play', number)).toBe(true)
      fillHole(store, number, number === 3)
      expect(store.getRound('play')?.status).toBe(number === 18 ? 'complete' : 'in-progress')
    }
    let round = store.getRound('play')!
    const hole4Wolf = round.holes[3]!.wolfPlayerId
    expect(round.holes[3]?.outcome?.pointsAwarded[hole4Wolf]).toBe(8)
    expect(store.selectHole('play', 3)).toBe(true)
    const edit = draftForHole(store.getRound('play')!.holes[2]!)
    edit.grossScores[round.holes[2]!.wolfPlayerId] = '2'
    expect(store.updateHoleDraft('play', 3, edit)).toBe(true)
    expect(store.getRound('play')?.status).toBe('in-progress')
    setActivePinia(createPinia())
    store = useRoundsStore()
    round = store.openSession('play')!
    expect(round.activeHoleNumber).toBe(3)
    expect(round.holes[2]?.status).toBe('pending')
    expect(store.confirmHole('play', 3)).toBe(true)
    round = store.getRound('play')!
    expect(round.status).toBe('complete')
    expect(round.holes[3]?.outcome?.pointsAwarded[hole4Wolf]).toBe(4)
    setActivePinia(createPinia())
    expect(useRoundsStore().openSession('play')?.status).toBe('complete')
  })

  it('prevents Blind after score entry and refuses to skip unfinished holes', () => {
    const store = startRound()
    const first = store.getRound('play')!.holes[0]!
    expect(store.selectHole('play', 2)).toBe(false)
    expect(store.updateHoleDraft('play', 1, {
      choice: null, partnerPlayerId: null, grossScores: { [first.wolfPlayerId]: '3' },
    })).toBe(true)
    expect(store.updateHoleDraft('play', 1, {
      choice: 'blind', partnerPlayerId: null, grossScores: { [first.wolfPlayerId]: '3' },
    })).toBe(false)
    expect(store.error).toContain('Blind must be selected')
  })

  it('does not allow choosing Blind and entering a score in the same update', () => {
    const store = startRound()
    const wolf = store.getRound('play')!.holes[0]!.wolfPlayerId
    expect(store.updateHoleDraft('play', 1, {
      choice: 'blind', partnerPlayerId: null, grossScores: { [wolf]: '3' },
    })).toBe(false)
  })

  it('does not apply a draft if browser storage fails', () => {
    const store = startRound()
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage full')
    })
    expect(store.updateHoleDraft('play', 1, {
      choice: 'solo', partnerPlayerId: null, grossScores: {},
    })).toBe(false)
    expect(store.getRound('play')?.holes[0]?.draft).toBeUndefined()
    expect(store.error).toContain('Could not save')
    spy.mockRestore()
  })
})
