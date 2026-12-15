import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }))
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: pushMock }),
}))

import Home from '@/components/Home.vue'

describe('landing page', () => {
  beforeEach(() => {
    localStorage.clear()
    pushMock.mockReset()
    setActivePinia(createPinia())
  })

  it('rejects a blank session ID and focuses the field', async () => {
    const wrapper = mount(Home, { attachTo: document.body })

    await wrapper.find('form').trigger('submit')

    expect(wrapper.find('[role="alert"]').text()).toContain('Enter a session ID')
    expect(document.activeElement).toBe(wrapper.find('#session-id').element)
    wrapper.unmount()
  })

  it('trims a new session ID and opens its setup', async () => {
    const wrapper = mount(Home)
    await wrapper.find('#session-id').setValue('  round one  ')

    await wrapper.find('form').trigger('submit')

    expect(pushMock).toHaveBeenCalledWith({
      name: 'RoundSetup',
      query: { sessionId: 'round one' },
    })
    expect(JSON.parse(localStorage.getItem('disc-wolf.rounds.v1') ?? '{}').rounds[0].id).toBe(
      'round one',
    )
  })
})
