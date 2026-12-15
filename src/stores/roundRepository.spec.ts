import { beforeEach, describe, expect, it } from 'vitest'
import { createSetupRound } from '@/domain/round'
import {
  InvalidRoundStorageError,
  ROUND_STORAGE_KEY,
  RoundRepository,
  RoundStorageError,
  type StoragePort,
} from '@/stores/roundRepository'

class MemoryStorage implements StoragePort {
  values = new Map<string, string>()
  failWrites = false

  getItem(key: string) {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string) {
    if (this.failWrites) throw new Error('storage full')
    this.values.set(key, value)
  }
}

describe('round repository', () => {
  let storage: MemoryStorage
  let repository: RoundRepository

  beforeEach(() => {
    storage = new MemoryStorage()
    repository = new RoundRepository(storage)
  })

  it('round-trips arbitrary session IDs without using them as object keys', () => {
    const rounds = ['__proto__', 'constructor'].map((id) => {
      let playerNumber = 0
      return createSetupRound(id, '2026-01-01T00:00:00.000Z', () => `${id}-${playerNumber++}`)
    })

    repository.saveRounds(rounds)

    expect(repository.loadRounds().map((round) => round.id)).toEqual([
      '__proto__',
      'constructor',
    ])
    expect(JSON.parse(storage.getItem(ROUND_STORAGE_KEY) ?? '{}').rounds).toHaveLength(2)
  })

  it('backs up invalid stored data and refuses to replace it', () => {
    const raw = '{invalid json'
    storage.values.set(ROUND_STORAGE_KEY, raw)

    expect(() => repository.loadRounds()).toThrow(InvalidRoundStorageError)
    expect(storage.getItem(ROUND_STORAGE_KEY)).toBe(raw)
    expect(
      [...storage.values.entries()].some(
        ([key, value]) => key.startsWith(`${ROUND_STORAGE_KEY}.backup.`) && value === raw,
      ),
    ).toBe(true)
  })

  it('surfaces a backup failure without changing the invalid source data', () => {
    const raw = '{invalid json'
    storage.values.set(ROUND_STORAGE_KEY, raw)
    storage.failWrites = true

    expect(() => repository.loadRounds()).toThrow(RoundStorageError)
    expect(storage.getItem(ROUND_STORAGE_KEY)).toBe(raw)
  })

  it('surfaces local storage write failures', () => {
    storage.failWrites = true

    expect(() => repository.saveRounds([])).toThrow(RoundStorageError)
  })
})
