import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import RoundPlay from './RoundPlay.vue'
import { useRoundsStore } from '@/stores/rounds'

const { pushMock, route } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  route: { query: { sessionId: 'session' }, name: 'PlayPlaceholder' },
}))
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}))

describe('round play view', () => {
  beforeEach(() => {
    localStorage.clear()
    pushMock.mockReset()
    setActivePinia(createPinia())
    const store = useRoundsStore()
    const round = store.openSession('session')!
    store.updateSetupDraft('session', round.players.map((player, index) => ({
      ...player, name: `Player ${index + 1}`,
    })), {
      wolfTeePosition: 'first', partnerWinPoints: '2', partnerLossPoints: '1',
      soloWinPoints: '4', soloLossPoints: '2', blindWinPoints: '6', blindLossPoints: '3',
      tieRule: 'no-points', pointCashValue: '', maxCarryover: '',
    })
    store.startRound('session')
  })

  it('confirms a hole, displays its result and moves to the next hole', async () => {
    const wrapper = mount(RoundPlay, { attachTo: document.body })
    const store = useRoundsStore()
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('[role="alert"]').text()).toContain('Choose a partner')
    await wrapper.find('input[value="solo"]').setValue()
    for (const [index, player] of store.getRound('session')!.players.entries()) {
      await wrapper.find(`#score-${player.id}`).setValue(index === 0 ? '2' : '4')
    }
    await wrapper.find('form').trigger('submit')
    expect(wrapper.text()).toContain('Wolf wins')
    expect(wrapper.text()).toContain('Player 1: 4 points')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.find('#play-view-heading').element)
    expect(store.getRound('session')?.holes[0]?.status).toBe('complete')
    await wrapper.findAll('button').find((button) => button.text() === 'Continue to hole 2')!.trigger('click')
    expect(wrapper.find('h1').text()).toBe('Hole 2')
    expect(wrapper.text()).toContain('Wolf: Player 2')
    expect(wrapper.text()).toContain('Next Wolf: Player 3')
    expect(wrapper.find('form').exists()).toBe(true)
    wrapper.unmount()
  })

  it('switches views without losing the hole draft', async () => {
    const wrapper = mount(RoundPlay)
    const store = useRoundsStore()
    const player = store.getRound('session')!.players[0]!
    await wrapper.find('input[value="solo"]').setValue()
    await wrapper.find(`#score-${player.id}`).setValue('3')
    await wrapper.findAll('nav button')[1]!.trigger('click')
    expect(wrapper.text()).toContain('Result: Pending')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.findAll('nav button')[1]!.attributes('aria-pressed')).toBe('true')
    await wrapper.findAll('nav button')[0]!.trigger('click')
    expect((wrapper.find(`#score-${player.id}`).element as HTMLInputElement).value).toBe('3')
    expect((wrapper.find('input[value="solo"]').element as HTMLInputElement).checked).toBe(true)
    expect(store.getRound('session')!.holes[0]!.draft?.grossScores[player.id]).toBe('3')
    wrapper.unmount()
  })

  it('returns to hole entry when selecting another hole from results', async () => {
    const wrapper = mount(RoundPlay)
    const store = useRoundsStore()
    await wrapper.find('input[value="solo"]').setValue()
    for (const [index, player] of store.getRound('session')!.players.entries()) {
      await wrapper.find(`#score-${player.id}`).setValue(index === 0 ? '2' : '4')
    }
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('form').exists()).toBe(false)
    await wrapper.find('#hole-selector').setValue('2')
    expect(wrapper.find('h1').text()).toBe('Hole 2')
    expect(wrapper.find('form').exists()).toBe(true)
    expect(wrapper.findAll('nav button')[0]!.attributes('aria-pressed')).toBe('true')
    wrapper.unmount()
  })

  it('disables the Blind call after entering a score', async () => {
    const wrapper = mount(RoundPlay)
    const player = useRoundsStore().getRound('session')!.players[0]!
    await wrapper.find(`#score-${player.id}`).setValue('3')
    expect(wrapper.find('input[value="blind"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Blind must be selected before any gross scores')
  })

  it('opens the scorecard only after hole 18 is confirmed', async () => {
    const store = useRoundsStore()
    for (let number = 1; number < 18; number += 1) {
      expect(store.selectHole('session', number)).toBe(true)
      const current = store.getRound('session')!
      const currentHole = current.holes[number - 1]!
      expect(store.updateHoleDraft('session', number, {
        choice: 'solo',
        partnerPlayerId: null,
        grossScores: Object.fromEntries(current.players.map((player) => [
          player.id, player.id === currentHole.wolfPlayerId ? '2' : '4',
        ])),
      })).toBe(true)
      expect(store.confirmHole('session', number)).toBe(true)
    }
    expect(store.selectHole('session', 18)).toBe(true)
    const wrapper = mount(RoundPlay)
    await wrapper.find('input[value="solo"]').setValue()
    const current = store.getRound('session')!
    for (const player of current.players) {
      await wrapper.find(`#score-${player.id}`).setValue(
        player.id === current.holes[17]!.wolfPlayerId ? '2' : '4',
      )
    }
    expect(pushMock).not.toHaveBeenCalled()
    await wrapper.find('form').trigger('submit')
    expect(store.getRound('session')?.status).toBe('complete')
    expect(pushMock).toHaveBeenCalledWith({
      name: 'ScorecardPlaceholder', query: { sessionId: 'session' },
    })
  })
})
