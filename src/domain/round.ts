export type WolfTeePosition = 'first' | 'last'
export type TieRule = 'no-points' | 'carry'

export interface Player {
  id: string
  name: string
  startingTeeOrder: number
}

export interface RoundRules {
  wolfTeePosition: WolfTeePosition
  scoringMode: 'gross'
  partnerWinPoints: number
  partnerLossPoints: number
  soloWinPoints: number
  soloLossPoints: number
  blindWinPoints: number
  blindLossPoints: number
  tieRule: TieRule
  pointCashValue: number | null
  maxCarryover: number | null
}

export interface SetupDraft {
  wolfTeePosition: string
  partnerWinPoints: string
  partnerLossPoints: string
  soloWinPoints: string
  soloLossPoints: string
  blindWinPoints: string
  blindLossPoints: string
  tieRule: string
  pointCashValue: string
  maxCarryover: string
}

export type HoleChoice = 'partner' | 'solo' | 'blind'
export type WinningSide = 'wolf-team' | 'opponents' | 'wolf' | 'tie'

export interface HoleOutcome {
  winningSide: WinningSide
  carryoverPoints: number
  pointsAwarded: Record<string, number>
  isCarryoverApplied: boolean
  basePointsAwarded?: Record<string, number>
}

export interface HoleDraft {
  choice: HoleChoice | null
  partnerPlayerId: string | null
  grossScores: Record<string, string>
}

export interface Hole {
  holeNumber: number
  wolfPlayerId: string
  choice: HoleChoice | null
  partnerPlayerId: string | null
  grossScores: Record<string, number>
  status: 'pending' | 'complete'
  outcome: HoleOutcome | null
  draft?: HoleDraft
}

export interface Round {
  id: string
  name: string
  players: Player[]
  setupDraft: SetupDraft
  rules: RoundRules | null
  holes: Hole[]
  status: 'setup' | 'in-progress' | 'complete'
  createdAt: string
  updatedAt: string
  activeHoleNumber: number
}

export type SetupFieldErrors = Record<string, string>

export interface ValidatedSetup {
  players: Player[]
  rules: RoundRules
}

export interface SetupValidation {
  errors: SetupFieldErrors
  value: ValidatedSetup | null
}

export function createEmptySetupDraft(): SetupDraft {
  return {
    wolfTeePosition: '',
    partnerWinPoints: '',
    partnerLossPoints: '',
    soloWinPoints: '',
    soloLossPoints: '',
    blindWinPoints: '',
    blindLossPoints: '',
    tieRule: '',
    pointCashValue: '',
    maxCarryover: '',
  }
}

export function createSetupRound(
  id: string,
  now = new Date().toISOString(),
  createPlayerId: () => string = () => crypto.randomUUID(),
): Round {
  return {
    id,
    name: id,
    players: Array.from({ length: 4 }, (_, index) => ({
      id: createPlayerId(),
      name: '',
      startingTeeOrder: index + 1,
    })),
    setupDraft: createEmptySetupDraft(),
    rules: null,
    holes: [],
    status: 'setup',
    createdAt: now,
    updatedAt: now,
    activeHoleNumber: 1,
  }
}

function parseRequiredInteger(
  raw: string,
  label: string,
  field: string,
  errors: SetupFieldErrors,
): number | null {
  if (!/^\d+$/.test(raw)) {
    errors[field] = `${label} must be a nonnegative whole number.`
    return null
  }
  const value = Number(raw)
  if (!Number.isSafeInteger(value)) {
    errors[field] = `${label} is too large.`
    return null
  }
  return value
}

function parseOptionalNonnegative(
  raw: string,
  label: string,
  field: string,
  errors: SetupFieldErrors,
  integer: boolean,
): number | null | undefined {
  if (raw.trim() === '') return null
  const value = Number(raw)
  if (
    !Number.isFinite(value) ||
    value < 0 ||
    (integer && !Number.isSafeInteger(value))
  ) {
    errors[field] = integer
      ? `${label} must be a nonnegative whole number.`
      : `${label} must be a nonnegative number.`
    return undefined
  }
  return value
}

export function validateSetup(round: Round): SetupValidation {
  const errors: SetupFieldErrors = {}
  const players = round.players.map((player, index) => ({
    ...player,
    name: player.name.trim(),
    startingTeeOrder: index + 1,
  }))

  players.forEach((player, index) => {
    if (!player.name) {
      errors[`player-${index + 1}`] = 'Enter a name for this player.'
    }
  })

  const normalizedNames = players.map((player) => player.name.toLowerCase())
  const nameCounts = new Map<string, number>()
  for (const name of normalizedNames) {
    if (name) nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1)
  }
  players.forEach((player, index) => {
    const name = normalizedNames[index]
    if (player.name && name && (nameCounts.get(name) ?? 0) > 1) {
      errors[`player-${index + 1}`] = 'Player names must be unique.'
    }
  })

  const draft = round.setupDraft
  const wolfTeePosition: WolfTeePosition | null =
    draft.wolfTeePosition === 'first' || draft.wolfTeePosition === 'last'
      ? draft.wolfTeePosition
      : null
  if (!wolfTeePosition) errors.wolfTeePosition = 'Choose when the Wolf tees.'

  const partnerWinPoints = parseRequiredInteger(
    draft.partnerWinPoints,
    'Partnered win points',
    'partnerWinPoints',
    errors,
  )
  const partnerLossPoints = parseRequiredInteger(
    draft.partnerLossPoints,
    'Partnered loss points',
    'partnerLossPoints',
    errors,
  )
  const soloWinPoints = parseRequiredInteger(
    draft.soloWinPoints,
    'Solo win points',
    'soloWinPoints',
    errors,
  )
  const soloLossPoints = parseRequiredInteger(
    draft.soloLossPoints,
    'Solo loss points',
    'soloLossPoints',
    errors,
  )
  const blindWinPoints = parseRequiredInteger(
    draft.blindWinPoints,
    'Blind win points',
    'blindWinPoints',
    errors,
  )
  const blindLossPoints = parseRequiredInteger(
    draft.blindLossPoints,
    'Blind loss points',
    'blindLossPoints',
    errors,
  )

  const tieRule: TieRule | null =
    draft.tieRule === 'no-points' || draft.tieRule === 'carry'
      ? draft.tieRule
      : null
  if (!tieRule) errors.tieRule = 'Choose how tied holes are handled.'

  const pointCashValue = parseOptionalNonnegative(
    draft.pointCashValue,
    'Cash value per point',
    'pointCashValue',
    errors,
    false,
  )
  const maxCarryover = parseOptionalNonnegative(
    draft.maxCarryover,
    'Carryover cap',
    'maxCarryover',
    errors,
    true,
  )

  if (
    Object.keys(errors).length > 0 ||
    !wolfTeePosition ||
    !tieRule ||
    partnerWinPoints === null ||
    partnerLossPoints === null ||
    soloWinPoints === null ||
    soloLossPoints === null ||
    blindWinPoints === null ||
    blindLossPoints === null ||
    pointCashValue === undefined ||
    maxCarryover === undefined
  ) {
    return { errors, value: null }
  }

  return {
    errors,
    value: {
      players,
      rules: {
        wolfTeePosition,
        scoringMode: 'gross',
        partnerWinPoints,
        partnerLossPoints,
        soloWinPoints,
        soloLossPoints,
        blindWinPoints,
        blindLossPoints,
        tieRule,
        pointCashValue,
        maxCarryover,
      },
    },
  }
}

export function getWolfPlayerId(players: Player[], holeNumber: number): string {
  if (players.length !== 4 || !Number.isInteger(holeNumber) || holeNumber < 1) {
    throw new Error('Wolf rotation requires four players and a positive hole number.')
  }
  const player = players[(holeNumber - 1) % players.length]
  if (!player) throw new Error('Wolf rotation could not find a player.')
  return player.id
}

export function createPendingHoles(players: Player[]): Hole[] {
  if (players.length !== 4) throw new Error('A round requires exactly four players.')
  return Array.from({ length: 18 }, (_, index) => ({
    holeNumber: index + 1,
    wolfPlayerId: getWolfPlayerId(players, index + 1),
    choice: null,
    partnerPlayerId: null,
    grossScores: {},
    status: 'pending',
    outcome: null,
  }))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonnegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isValidRules(value: unknown): value is RoundRules {
  if (!isRecord(value)) return false
  return (
    (value.wolfTeePosition === 'first' || value.wolfTeePosition === 'last') &&
    value.scoringMode === 'gross' &&
    isNonnegativeInteger(value.partnerWinPoints) &&
    isNonnegativeInteger(value.partnerLossPoints) &&
    isNonnegativeInteger(value.soloWinPoints) &&
    isNonnegativeInteger(value.soloLossPoints) &&
    isNonnegativeInteger(value.blindWinPoints) &&
    isNonnegativeInteger(value.blindLossPoints) &&
    (value.tieRule === 'no-points' || value.tieRule === 'carry') &&
    (value.pointCashValue === null ||
      (typeof value.pointCashValue === 'number' &&
        Number.isFinite(value.pointCashValue) &&
        value.pointCashValue >= 0)) &&
    (value.maxCarryover === null || isNonnegativeInteger(value.maxCarryover))
  )
}

function isValidDraft(value: unknown): value is SetupDraft {
  if (!isRecord(value)) return false
  return [
    'wolfTeePosition',
    'partnerWinPoints',
    'partnerLossPoints',
    'soloWinPoints',
    'soloLossPoints',
    'blindWinPoints',
    'blindLossPoints',
    'tieRule',
    'pointCashValue',
    'maxCarryover',
  ].every((key) => typeof value[key] === 'string')
}

function isValidPlayers(value: unknown): value is Player[] {
  if (!Array.isArray(value) || value.length !== 4) return false
  const validShape = value.every(
    (player, index) =>
      isRecord(player) &&
      typeof player.id === 'string' &&
      player.id.length > 0 &&
      typeof player.name === 'string' &&
      player.startingTeeOrder === index + 1,
  )
  return validShape && new Set(value.map((player) => player.id)).size === value.length
}

function isValidOutcome(value: unknown): value is HoleOutcome {
  if (!isRecord(value) || !isRecord(value.pointsAwarded)) return false
  return (
    (value.winningSide === 'wolf-team' ||
      value.winningSide === 'opponents' ||
      value.winningSide === 'wolf' ||
      value.winningSide === 'tie') &&
    isNonnegativeInteger(value.carryoverPoints) &&
    Object.values(value.pointsAwarded).every(isNonnegativeInteger) &&
    (value.basePointsAwarded === undefined ||
      (isRecord(value.basePointsAwarded) &&
        Object.values(value.basePointsAwarded).every(isNonnegativeInteger))) &&
    typeof value.isCarryoverApplied === 'boolean'
  )
}

function isValidHoleDraft(value: unknown, playerIds: Set<string>, wolfPlayerId: string): boolean {
  if (!isRecord(value) || !isRecord(value.grossScores)) return false
  return (
    (value.choice === null ||
      value.choice === 'partner' ||
      value.choice === 'solo' ||
      value.choice === 'blind') &&
    (value.partnerPlayerId === null ||
      (typeof value.partnerPlayerId === 'string' &&
        playerIds.has(value.partnerPlayerId) &&
        value.partnerPlayerId !== wolfPlayerId)) &&
    Object.entries(value.grossScores).every(
      ([id, score]) => playerIds.has(id) && typeof score === 'string',
    )
  )
}

function isValidHole(value: unknown, roundPlayers: Player[], index: number): value is Hole {
  if (!isRecord(value)) return false
  const playerIds = new Set(roundPlayers.map((player) => player.id))
  return (
    value.holeNumber === index + 1 &&
    value.wolfPlayerId === getWolfPlayerId(roundPlayers, index + 1) &&
    (value.draft === undefined ||
      (value.status === 'pending' &&
        isValidHoleDraft(value.draft, playerIds, getWolfPlayerId(roundPlayers, index + 1)))) &&
    (value.choice === null ||
      value.choice === 'partner' ||
      value.choice === 'solo' ||
      value.choice === 'blind') &&
    (value.partnerPlayerId === null ||
      (typeof value.partnerPlayerId === 'string' &&
        playerIds.has(value.partnerPlayerId) &&
        value.partnerPlayerId !== value.wolfPlayerId)) &&
    isRecord(value.grossScores) &&
    Object.entries(value.grossScores).every(
      ([playerId, score]) => playerIds.has(playerId) && isNonnegativeInteger(score),
    ) &&
    (value.status === 'pending' || value.status === 'complete') &&
    (value.outcome === null || isValidOutcome(value.outcome)) &&
    (value.status !== 'pending' || value.outcome === null) &&
    (value.status !== 'complete' ||
      (value.choice !== null &&
        value.outcome !== null &&
        Object.keys(value.grossScores).length === 4 &&
        Object.values(value.grossScores).every(
          (score) => typeof score === 'number' && Number.isSafeInteger(score) && score > 0,
        ) &&
        Object.keys(value.outcome.pointsAwarded).every((playerId) => playerIds.has(playerId)) &&
        (value.choice !== 'partner' || value.partnerPlayerId !== null) &&
        (value.choice === 'partner' || value.partnerPlayerId === null)))
  )
}

export function isValidRound(value: unknown): value is Round {
  if (!isRecord(value) || !isValidPlayers(value.players) || !isValidDraft(value.setupDraft)) {
    return false
  }
  const players = value.players
  const activeHoleNumber = value.activeHoleNumber
  if (
    typeof value.id !== 'string' ||
    value.id.length === 0 ||
    typeof value.name !== 'string' ||
    typeof value.createdAt !== 'string' ||
    typeof value.updatedAt !== 'string' ||
    typeof activeHoleNumber !== 'number' ||
    !Number.isInteger(activeHoleNumber)
  ) {
    return false
  }

  if (value.status === 'setup') {
    return (
      value.rules === null &&
      Array.isArray(value.holes) &&
      value.holes.length === 0 &&
      activeHoleNumber === 1
    )
  }

  if (
    (value.status !== 'in-progress' && value.status !== 'complete') ||
    !isValidRules(value.rules) ||
    players.some((player) => !player.name || player.name !== player.name.trim()) ||
    new Set(players.map((player) => player.name.toLowerCase())).size !== players.length ||
    !Array.isArray(value.holes) ||
    value.holes.length !== 18 ||
    activeHoleNumber < 1 ||
    activeHoleNumber > 18 ||
    !value.holes.every((hole, index) => isValidHole(hole, players, index))
  ) {
    return false
  }

  return value.status !== 'complete' || value.holes.every((hole) => hole.status === 'complete')
}
