import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useRoundsStore } from '@/stores/rounds'

function validDraft() {
  return {
    wolfTeePosition: 'last',
    partnerWinPoints: '3',
    partnerLossPoints: '1',
    soloWinPoints: '5',
    soloLossPoints: '2',
    blindWinPoints: '7',
    blindLossPoints: '4',
    tieRule: 'no-points',
    pointCashValue: '',
    maxCarryover: '',
  }
}

describe('rounds store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('creates, starts, and restores a session without losing its round state', () => {
    const store = useRoundsStore()
    const round = store.openSession('  __proto__  ')
    expect(round?.id).toBe('__proto__')
    expect(store.rounds).toHaveLength(1)

    const players = round!.players.map((player, index) => ({
      ...player,
      name: `Player ${index + 1}`,
    }))
    expect(store.updateSetupDraft(round!.id, players, validDraft())).toBe(true)
    expect(store.startRound(round!.id)).toBe(true)

    const started = store.getRound('__proto__')
    expect(started?.status).toBe('in-progress')
    expect(started?.holes).toHaveLength(18)
    expect(started?.activeHoleNumber).toBe(1)
    expect(started?.rules?.wolfTeePosition).toBe('last')

    setActivePinia(createPinia())
    const restoredStore = useRoundsStore()
    const restored = restoredStore.openSession('__proto__')
    expect(restored?.status).toBe('in-progress')
    expect(restored?.holes[0]?.wolfPlayerId).toBe(restored?.players[0]?.id)
  })

  it('does not overwrite an existing setup when its session ID is reopened', () => {
    const store = useRoundsStore()
    const first = store.openSession('same-id')
    const players = first!.players.map((player, index) => ({
      ...player,
      name: `Player ${index + 1}`,
    }))
    store.updateSetupDraft(first!.id, players, validDraft())

    const reopened = store.openSession('same-id')

    expect(reopened?.players[0]?.name).toBe('Player 1')
    expect(reopened?.setupDraft.wolfTeePosition).toBe('last')
    expect(store.rounds).toHaveLength(1)
  })

  it('restores incomplete drafts with stable player IDs and keeps IDs case-sensitive', () => {
    const store = useRoundsStore()
    const draftRound = store.openSession('Draft')
    const savedIds = draftRound!.players.map((player) => player.id)
    const players = draftRound!.players.map((player, index) => ({
      ...player,
      name: index === 0 ? 'Alice' : '',
    }))
    const draft = { ...validDraft(), wolfTeePosition: '', soloWinPoints: 'not-set-yet' }
    expect(store.updateSetupDraft(draftRound!.id, players, draft)).toBe(true)
    expect(store.openSession('draft')?.id).toBe('draft')

    setActivePinia(createPinia())
    const restoredStore = useRoundsStore()
    const restored = restoredStore.openSession('Draft')

    expect(restored?.players.map((player) => player.id)).toEqual(savedIds)
    expect(restored?.players[0]?.name).toBe('Alice')
    expect(restored?.setupDraft.soloWinPoints).toBe('not-set-yet')
    expect(restoredStore.rounds.map((round) => round.id)).toEqual(['Draft', 'draft'])
  })
})
