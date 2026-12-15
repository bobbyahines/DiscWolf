import { ref } from 'vue'
import { defineStore } from 'pinia'
import {
  createPendingHoles,
  createSetupRound,
  validateSetup,
  type Player,
  type Round,
  type SetupDraft,
} from '@/domain/round'
import { RoundRepository } from '@/stores/roundRepository'

export const useRoundsStore = defineStore('rounds', () => {
  const rounds = ref<Round[]>([])
  const activeRoundId = ref<string | null>(null)
  const error = ref<string | null>(null)
  const repository = new RoundRepository()
  let hydrated = false

  function getRound(id: string | null): Round | undefined {
    if (id === null) return undefined
    return rounds.value.find((round) => round.id === id)
  }

  function hydrate(): boolean {
    if (hydrated) return true
    try {
      rounds.value = repository.loadRounds()
      hydrated = true
      return true
    } catch (caught) {
      error.value =
        caught instanceof Error
          ? caught.message
          : 'Could not restore saved rounds. Check browser storage and try again.'
      return false
    }
  }

  function openSession(rawId: string): Round | null {
    error.value = null
    const id = rawId.trim()
    if (!id) {
      error.value = 'Enter a session ID to continue.'
      return null
    }
    if (!hydrate()) return null

    const existing = rounds.value.find((round) => round.id === id)
    if (existing) {
      activeRoundId.value = existing.id
      return existing
    }

    const created = createSetupRound(id)
    const nextRounds = [...rounds.value, created]
    try {
      repository.saveRounds(nextRounds)
    } catch (caught) {
      error.value =
        caught instanceof Error
          ? caught.message
          : 'Could not save this round. Check browser storage and try again.'
      return null
    }
    rounds.value = nextRounds
    activeRoundId.value = id
    return created
  }

  function updateSetupDraft(id: string, players: Player[], setupDraft: SetupDraft): boolean {
    error.value = null
    const current = getRound(id)
    if (!current || current.status !== 'setup') {
      error.value = 'This setup is no longer available for editing.'
      return false
    }

    const updated: Round = {
      ...current,
      players: players.map((player) => ({ ...player })),
      setupDraft: { ...setupDraft },
      updatedAt: new Date().toISOString(),
    }
    const nextRounds = rounds.value.map((round) => (round.id === id ? updated : round))
    try {
      repository.saveRounds(nextRounds)
    } catch (caught) {
      error.value =
        caught instanceof Error
          ? caught.message
          : 'Could not save this round. Check browser storage and try again.'
      return false
    }
    rounds.value = nextRounds
    return true
  }

  function startRound(id: string): boolean {
    error.value = null
    const current = getRound(id)
    if (!current || current.status !== 'setup') {
      error.value = 'This round cannot be started from its current state.'
      return false
    }

    const validation = validateSetup(current)
    if (!validation.value) return false
    const now = new Date().toISOString()
    const started: Round = {
      ...current,
      players: validation.value.players,
      rules: validation.value.rules,
      holes: createPendingHoles(validation.value.players),
      status: 'in-progress',
      activeHoleNumber: 1,
      updatedAt: now,
    }
    const nextRounds = rounds.value.map((round) => (round.id === id ? started : round))
    try {
      repository.saveRounds(nextRounds)
    } catch (caught) {
      error.value =
        caught instanceof Error
          ? caught.message
          : 'Could not save this round. Check browser storage and try again.'
      return false
    }
    rounds.value = nextRounds
    return true
  }

  function clearError(): void {
    error.value = null
  }

  return {
    rounds,
    activeRoundId,
    error,
    getRound,
    openSession,
    updateSetupDraft,
    startRound,
    clearError,
  }
})
