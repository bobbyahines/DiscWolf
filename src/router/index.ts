import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'Landing',
      component: () => import('@/components/Home.vue'),
    },
    {
      path: '/setup',
      name: 'RoundSetup',
      component: () => import('@/views/RoundSetup.vue'),
    },
    {
      path: '/play',
      name: 'PlayPlaceholder',
      component: () => import('@/views/RoundPlaceholder.vue'),
    },
    {
      path: '/scorecard',
      name: 'ScorecardPlaceholder',
      component: () => import('@/views/RoundPlaceholder.vue'),
    },
  ],
})

let initialNavigationHandled = false
router.beforeEach((to) => {
  if (initialNavigationHandled) return
  initialNavigationHandled = true
  if (to.name !== 'Landing') return { name: 'Landing' }
})

export default router
