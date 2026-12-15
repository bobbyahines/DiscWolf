import { ref, computed } from 'vue'
import { defineStore } from 'pinia'

export const useAppStore = defineStore('app', () => {
  const navigationDrawerOpen = ref(false)

  return { navigationDrawerOpen }
})
