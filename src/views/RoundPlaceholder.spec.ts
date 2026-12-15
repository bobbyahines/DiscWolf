import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createSetupRound, type Round } from '@/domain/round'
import RoundPlaceholder from '@/views/RoundPlaceholder.vue'
import { useRoundsStore } from '@/stores/rounds'

const { pushMock, replaceMock, route } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  replaceMock: vi.fn(),
  route: { query: { sessionId: 'session' }, name: 'ScorecardPlaceholder' },
}))

vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ replace: replaceMock, push: pushMock }),
}))

function createCompleteRound(pointCashValue: number | null = 0.5): Round {
  let nextPlayerId = 1
  const setupRound = createSetupRound('session', '2026-01-01T00:00:00.000Z', () => {
    return `player-${nextPlayerId++}`
  })
  const players = setupRound.players.map((player, index) => ({
    ...player,
    name: `Player ${index + 1}`,
  }))
  const holes = Array.from({ length: 18 }, (_, index) => {
    const holeNumber = index + 1
    const wolfPlayerId = players[index % players.length]!.id
    return {
      holeNumber,
      wolfPlayerId,
      choice: 'partner' as const,
      partnerPlayerId: players[(index + 1) % players.length]!.id,
      grossScores: Object.fromEntries(
        players.map((player, playerIndex) => [player.id, playerIndex + 3]),
      ),
      status: 'complete' as const,
      outcome: {
        winningSide: holeNumber === 1 ? ('tie' as const) : ('wolf-team' as const),
        carryoverPoints:
          holeNumber === 1 || holeNumber === 2 ? 2 : holeNumber === 18 ? 3 : 0,
        pointsAwarded: Object.fromEntries(
          players.map((player, playerIndex) => [
            player.id,
            playerIndex === 0
              ? holeNumber === 1
                ? 0
                : holeNumber === 2
                  ? 3
                  : 1
              : 0,
          ]),
        ),
        isCarryoverApplied: holeNumber === 2,
      },
    }
  })

  return {
    ...setupRound,
    players,
    rules: {
      wolfTeePosition: 'first',
      scoringMode: 'gross',
      partnerWinPoints: 2,
      partnerLossPoints: 1,
      soloWinPoints: 3,
      soloLossPoints: 1,
      blindWinPoints: 4,
      blindLossPoints: 2,
      tieRule: 'carry',
      pointCashValue,
      maxCarryover: null,
    },
    holes,
    status: 'complete',
    activeHoleNumber: 18,
  }
}

function mountScorecard(round: Round) {
  setActivePinia(createPinia())
  const store = useRoundsStore()
  store.rounds = [round]
  store.activeRoundId = round.id
  return mount(RoundPlaceholder)
}

describe('round scorecard', () => {
  beforeEach(() => {
    localStorage.clear()
    replaceMock.mockReset()
    pushMock.mockReset()
    route.query.sessionId = 'session'
    route.name = 'ScorecardPlaceholder'
  })

  it('shows totals separately from all hole details, scores, points, and running totals', async () => {
    const wrapper = mountScorecard(createCompleteRound())
    expect(wrapper.find('h1').text()).toBe('Round scorecard')
    expect(wrapper.find('.final-totals').text()).toContain('19 points')
    expect(wrapper.find('.final-totals').text()).toContain(
      new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(9.5),
    )
    expect(wrapper.find('table').exists()).toBe(false)
    await wrapper.findAll('nav button')[1]!.trigger('click')
    expect(wrapper.find('.final-totals').exists()).toBe(false)
    expect(wrapper.findAll('nav button')[1]!.attributes('aria-pressed')).toBe('true')
    const table = wrapper.find('table')
    const playerOneRow = table
      .findAll('tbody tr')
      .find((row) => row.find('th').text() === 'Player 1')

    expect(table.findAll('thead th')).toHaveLength(21)
    expect(wrapper.text()).toContain('Wolf team wins')
    expect(wrapper.text()).toContain('Tie')
    expect(wrapper.text()).toContain('Partner: Player 2')
    expect(wrapper.text()).toContain('2 points carried forward')
    expect(wrapper.text()).toContain('2 points applied')
    expect(wrapper.text()).toContain('3 points unresolved — not awarded')
    const playerOneHoles = playerOneRow?.findAll('td')
    expect(playerOneHoles?.[0]?.text()).toContain('Hole points0')
    expect(playerOneHoles?.[0]?.text()).toContain('Running total0')
    expect(playerOneHoles?.[1]?.text()).toContain('Hole points3')
    expect(playerOneHoles?.[1]?.text()).toContain('Running total3')
    expect(wrapper.find('.scorecard-scroll').attributes('tabindex')).toBe('0')
    await wrapper.findAll('nav button')[0]!.trigger('click')
    expect(wrapper.find('.final-totals').exists()).toBe(true)
  })

  it('omits settlement projections when no cash value is configured', async () => {
    const wrapper = mountScorecard(createCompleteRound(null))

    expect(wrapper.text()).not.toContain('Settlement projection')
    await wrapper.findAll('nav button')[1]!.trigger('click')
    expect(wrapper.text()).not.toContain('Settlement projection')
    expect(wrapper.findAll('thead th')).toHaveLength(20)
  })

  it('opens the selected completed hole for editing', async () => {
    const wrapper = mountScorecard(createCompleteRound())
    await wrapper.findAll('nav button')[1]!.trigger('click')
    const button = wrapper.findAll('button').find((item) => item.text() === 'Edit hole 3')!
    await button.trigger('click')

    expect(useRoundsStore().getRound('session')?.activeHoleNumber).toBe(3)
    expect(pushMock).toHaveBeenCalledWith({
      name: 'PlayPlaceholder',
      query: { sessionId: 'session' },
    })
  })

  it('keeps an incomplete round unavailable on the scorecard route', async () => {
    const incompleteRound = {
      ...createCompleteRound(),
      status: 'in-progress' as const,
    }
    const wrapper = mountScorecard(incompleteRound)
    await flushPromises()

    expect(wrapper.find('h1').text()).toBe('Round unavailable')
    expect(wrapper.find('[role="alert"]').text()).toContain(
      'The scorecard is available after a round is complete.',
    )
    expect(replaceMock).toHaveBeenCalledWith({
      name: 'PlayPlaceholder',
      query: { sessionId: 'session' },
    })
  })
})
