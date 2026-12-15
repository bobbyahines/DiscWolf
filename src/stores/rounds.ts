import { ref } from 'vue'
import { defineStore } from 'pinia'
import {
  createPendingHoles,
  createSetupRound,
  validateSetup,
  type HoleDraft,
  type Player,
  type Round,
  type SetupDraft,
} from '@/domain/round'
import { draftForHole, recalculateHoles, validateHoleDraft } from '@/domain/scoring'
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

  function saveRound(updated: Round): boolean {
    const nextRounds = rounds.value.map((round) => round.id === updated.id ? updated : round)
    try {
      repository.saveRounds(nextRounds)
    } catch (caught) {
      error.value = caught instanceof Error
        ? caught.message
        : 'Could not save this round. Check browser storage and try again.'
      return false
    }
    rounds.value = nextRounds
    return true
  }

  function selectHole(id: string, holeNumber: number): boolean {
    error.value = null
    const current = getRound(id)
    const firstPending = current?.holes.find((hole) => hole.status === 'pending')?.holeNumber ?? 18
    if (
      !current || current.status === 'setup' ||
      !Number.isInteger(holeNumber) || holeNumber < 1 || holeNumber > firstPending
    ) {
      error.value = 'Complete earlier holes before opening this hole.'
      return false
    }
    return saveRound({ ...current, activeHoleNumber: holeNumber, updatedAt: new Date().toISOString() })
  }

  function updateHoleDraft(id: string, holeNumber: number, draft: HoleDraft): boolean {
    error.value = null
    const current = getRound(id)
    const hole = current?.holes[holeNumber - 1]
    if (!current || current.status === 'setup' || !hole || current.activeHoleNumber !== holeNumber) {
      error.value = 'This hole is not available for editing.'
      return false
    }
    const previous = draftForHole(hole)
    if (
      draft.choice === 'blind' && previous.choice !== 'blind' &&
      [...Object.values(previous.grossScores), ...Object.values(draft.grossScores)]
        .some((score) => score.trim() !== '')
    ) {
      error.value = 'Blind must be selected before any gross scores are entered.'
      return false
    }
    const playerIds = new Set(current.players.map((player) => player.id))
    if (
      (draft.choice !== null && !['partner', 'solo', 'blind'].includes(draft.choice)) ||
      (draft.partnerPlayerId !== null &&
        (!playerIds.has(draft.partnerPlayerId) || draft.partnerPlayerId === hole.wolfPlayerId)) ||
      Object.entries(draft.grossScores).some(([playerId, score]) =>
        !playerIds.has(playerId) || typeof score !== 'string')
    ) {
      error.value = 'The hole draft contains an invalid player or choice.'
      return false
    }
    const updatedHole = {
      ...hole,
      status: 'pending' as const,
      outcome: null,
      draft: {
        choice: draft.choice,
        partnerPlayerId: draft.choice === 'partner' ? draft.partnerPlayerId : null,
        grossScores: { ...draft.grossScores },
      },
    }
    return saveRound({
      ...current,
      status: 'in-progress',
      holes: current.holes.map((item) => item.holeNumber === holeNumber ? updatedHole : item),
      updatedAt: new Date().toISOString(),
    })
  }

  function confirmHole(id: string, holeNumber: number): boolean {
    error.value = null
    const current = getRound(id)
    const hole = current?.holes[holeNumber - 1]
    if (!current || !current.rules || !hole || current.activeHoleNumber !== holeNumber ||
        current.holes.slice(0, holeNumber - 1).some((item) => item.status !== 'complete')) {
      error.value = 'Complete earlier holes before confirming this hole.'
      return false
    }
    const draft = draftForHole(hole)
    const errors = validateHoleDraft(draft, current.players, hole.wolfPlayerId)
    if (errors.length) {
      error.value = errors.join(' ')
      return false
    }
    const { draft: _draft, ...rest } = hole
    const completed = {
      ...rest,
      choice: draft.choice,
      partnerPlayerId: draft.choice === 'partner' ? draft.partnerPlayerId : null,
      grossScores: Object.fromEntries(current.players.map((player) => [
        player.id,
        Number(draft.grossScores[player.id]),
      ])),
      status: 'complete' as const,
    }
    try {
      const holes = recalculateHoles(
        current.holes.map((item) => item.holeNumber === holeNumber ? completed : item),
        current.players,
        current.rules,
      )
      return saveRound({
        ...current,
        holes,
        status: holes.every((item) => item.status === 'complete') ? 'complete' : 'in-progress',
        updatedAt: new Date().toISOString(),
      })
    } catch (caught) {
      error.value = caught instanceof Error ? caught.message : 'Could not calculate this hole.'
      return false
    }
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
    selectHole,
    updateHoleDraft,
    confirmHole,
    clearError,
  }
})
