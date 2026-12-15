import { isValidRound, type Round } from '@/domain/round'

export const ROUND_STORAGE_KEY = 'disc-wolf.rounds.v1'

export interface StoragePort {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export class RoundStorageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RoundStorageError'
  }
}

export class InvalidRoundStorageError extends RoundStorageError {
  constructor() {
    super(
      'Saved round data was invalid or incompatible. A backup was preserved; no saved round was replaced.',
    )
    this.name = 'InvalidRoundStorageError'
  }
}

function getBrowserStorage(): StoragePort {
  try {
    return globalThis.localStorage
  } catch {
    throw new RoundStorageError(
      'Browser storage is unavailable. Enable local storage for this site and try again.',
    )
  }
}

function isEnvelope(value: unknown): value is { version: 1; rounds: Round[] } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const envelope = value as Record<string, unknown>
  if (envelope.version !== 1 || !Array.isArray(envelope.rounds)) return false
  const ids = new Set<string>()
  for (const round of envelope.rounds) {
    if (!isValidRound(round) || ids.has(round.id)) return false
    ids.add(round.id)
  }
  return true
}

export class RoundRepository {
  constructor(private readonly storage?: StoragePort) {}

  private getStorage(): StoragePort {
    return this.storage ?? getBrowserStorage()
  }

  loadRounds(): Round[] {
    const storage = this.getStorage()
    let raw: string | null
    try {
      raw = storage.getItem(ROUND_STORAGE_KEY)
    } catch {
      throw new RoundStorageError(
        'Could not read browser storage. Check your browser settings and try again.',
      )
    }
    if (raw === null) return []

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      this.preserveInvalidData(storage, raw)
      throw new InvalidRoundStorageError()
    }

    if (!isEnvelope(parsed)) {
      this.preserveInvalidData(storage, raw)
      throw new InvalidRoundStorageError()
    }
    return parsed.rounds
  }

  saveRounds(rounds: Round[]): void {
    const storage = this.getStorage()
    const value = JSON.stringify({ version: 1, rounds })
    try {
      storage.setItem(ROUND_STORAGE_KEY, value)
    } catch {
      throw new RoundStorageError(
        'Could not save this round. Free browser storage or enable local storage, then try again.',
      )
    }
  }

  private preserveInvalidData(storage: StoragePort, raw: string): void {
    const stem = `${ROUND_STORAGE_KEY}.backup.${Date.now()}`
    let backupKey = stem
    let suffix = 1
    try {
      while (storage.getItem(backupKey) !== null) {
        backupKey = `${stem}.${suffix}`
        suffix += 1
      }
      storage.setItem(backupKey, raw)
    } catch {
      throw new RoundStorageError(
        'Saved round data is invalid, and its backup could not be preserved. No round was replaced; check browser storage before retrying.',
      )
    }
  }
}
