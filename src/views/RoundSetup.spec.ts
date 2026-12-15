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

const pointFields = [
  'partnerWinPoints',
  'partnerLossPoints',
  'soloWinPoints',
  'soloLossPoints',
  'blindWinPoints',
  'blindLossPoints',
]

describe('round setup page', () => {
  beforeEach(() => {
    localStorage.clear()
    pushMock.mockReset()
    setActivePinia(createPinia())
    useRoundsStore().openSession('session')
  })

  it('navigates incomplete steps and restores persisted edits when moving back and reopening', async () => {
    const wrapper = mount(RoundSetup, { attachTo: document.body })

    await wrapper.find('#player-1').setValue('Alice')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.text()).toContain('Step 2 of 4: Scoring points')
    expect(document.activeElement).toBe(wrapper.find('#setup-step-heading').element)
    expect(wrapper.find('#player-1').exists()).toBe(false)
    await wrapper.find('#partnerWinPoints').setValue('3')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.text()).toContain('Step 3 of 4: Other rules')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.text()).toContain('Step 4 of 4: Review')
    expect(wrapper.text()).toContain('Alice, Not set, Not set, Not set')
    expect(wrapper.text()).toContain('3 / Not set points')

    await wrapper.find('button[type="button"]').trigger('click')
    await wrapper.find('button[type="button"]').trigger('click')
    expect((wrapper.find('#partnerWinPoints').element as HTMLInputElement).value).toBe('3')
    await wrapper.find('button[type="button"]').trigger('click')
    expect((wrapper.find('#player-1').element as HTMLInputElement).value).toBe('Alice')
    expect(useRoundsStore().getRound('session')?.status).toBe('setup')
    wrapper.unmount()

    const reopened = mount(RoundSetup)
    expect((reopened.find('#player-1').element as HTMLInputElement).value).toBe('Alice')
    await reopened.find('form').trigger('submit')
    expect((reopened.find('#partnerWinPoints').element as HTMLInputElement).value).toBe('3')
    reopened.unmount()
  })

  it('returns to and focuses the first invalid field when starting', async () => {
    const wrapper = mount(RoundSetup, { attachTo: document.body })

    for (let step = 0; step < 3; step += 1) await wrapper.find('form').trigger('submit')
    await wrapper.find('form').trigger('submit')

    expect(wrapper.text()).toContain('Step 1 of 4: Players')
    expect(wrapper.find('[role="alert"]').text()).toContain('Enter a name')
    expect(document.activeElement).toBe(wrapper.find('#player-1').element)
    expect(useRoundsStore().getRound('session')?.status).toBe('setup')
    wrapper.unmount()
  })

  it('routes validation errors in step order and focuses point and radio fields', async () => {
    const wrapper = mount(RoundSetup, { attachTo: document.body })
    for (let index = 1; index <= 4; index += 1) {
      await wrapper.find(`#player-${index}`).setValue(`Player ${index}`)
    }

    for (let step = 0; step < 3; step += 1) await wrapper.find('form').trigger('submit')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.text()).toContain('Step 2 of 4: Scoring points')
    expect(document.activeElement).toBe(wrapper.find('#partnerWinPoints').element)
    for (const field of pointFields) await wrapper.find(`#${field}`).setValue('1')

    await wrapper.find('form').trigger('submit')
    await wrapper.find('form').trigger('submit')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.text()).toContain('Step 3 of 4: Other rules')
    expect(document.activeElement).toBe(wrapper.find('#wolfTeePosition-first').element)
    await wrapper.find('#wolfTeePosition-first').setValue(true)

    await wrapper.find('form').trigger('submit')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.text()).toContain('Step 3 of 4: Other rules')
    expect(document.activeElement).toBe(wrapper.find('#tieRule-no-points').element)
    wrapper.unmount()
  })

  it('requires explicit confirmation and then creates 18 pending holes', async () => {
    const wrapper = mount(RoundSetup, { attachTo: document.body })

    for (let index = 1; index <= 4; index += 1) {
      await wrapper.find(`#player-${index}`).setValue(`Player ${index}`)
    }
    await wrapper.find('form').trigger('submit')
    for (const field of pointFields) await wrapper.find(`#${field}`).setValue('1')
    await wrapper.find('form').trigger('submit')
    await wrapper.find('#wolfTeePosition-first').setValue(true)
    await wrapper.find('#tieRule-no-points').setValue(true)
    await wrapper.find('form').trigger('submit')

    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('[role="alert"]').text()).toContain('Confirm that you have reviewed')
    expect(document.activeElement).toBe(wrapper.find('#confirm-start').element)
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
