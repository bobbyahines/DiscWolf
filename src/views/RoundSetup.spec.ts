import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import RoundSetup from '@/views/RoundSetup.vue'
import { useRoundsStore } from '@/stores/rounds'

const { pushMock, route } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  route: { query: { sessionId: 'session' }, name: 'RoundSetup' },
}))
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}))

describe('round setup page', () => {
  beforeEach(() => {
    localStorage.clear()
    pushMock.mockReset()
    setActivePinia(createPinia())
    useRoundsStore().openSession('session')
  })

  it('focuses the first invalid field when setup is submitted incomplete', async () => {
    const wrapper = mount(RoundSetup, { attachTo: document.body })

    await wrapper.find('form').trigger('submit')

    expect(wrapper.find('[role="alert"]').text()).toContain('Enter a name')
    expect(document.activeElement).toBe(wrapper.find('#player-1').element)
    wrapper.unmount()
  })

  it('requires explicit confirmation and then creates 18 pending holes', async () => {
    const wrapper = mount(RoundSetup)

    for (let index = 1; index <= 4; index += 1) {
      await wrapper.find(`#player-${index}`).setValue(`Player ${index}`)
    }
    await wrapper.find('#wolfTeePosition-first').setValue(true)
    for (const field of [
      'partnerWinPoints',
      'partnerLossPoints',
      'soloWinPoints',
      'soloLossPoints',
      'blindWinPoints',
      'blindLossPoints',
    ]) {
      await wrapper.find(`#${field}`).setValue('1')
    }
    await wrapper.find('#tieRule-no-points').setValue(true)

    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('[role="alert"]').text()).toContain('Confirm that you have reviewed')
    expect(useRoundsStore().getRound('session')?.status).toBe('setup')

    await wrapper.find('#confirm-start').setValue(true)
    await wrapper.find('form').trigger('submit')

    const startedRound = useRoundsStore().getRound('session')
    expect(startedRound?.status).toBe('in-progress')
    expect(startedRound?.holes).toHaveLength(18)
    expect(startedRound?.holes.every((hole) => hole.status === 'pending')).toBe(true)
    expect(pushMock).toHaveBeenCalledWith({
      name: 'PlayPlaceholder',
      query: { sessionId: 'session' },
    })
    wrapper.unmount()
  })
})
