<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useAppStore } from '@/stores/app'
import { onMounted, onUnmounted, ref } from 'vue'
import { RouterView } from 'vue-router'

const appStore = useAppStore()
const { navigationDrawerOpen } = storeToRefs(appStore)

const menuButton = ref<HTMLButtonElement | null>(null)

function closeMenuOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape' && navigationDrawerOpen.value) {
    navigationDrawerOpen.value = false
    menuButton.value?.focus()
  }
}

onMounted(() => window.addEventListener('keydown', closeMenuOnEscape))
onUnmounted(() => window.removeEventListener('keydown', closeMenuOnEscape))
</script>

<template>
  <header class="app-bar">
    <div class="app-bar__content">
      <button
        ref="menuButton"
        class="app-bar__menu"
        type="button"
        aria-label="Navigation menu"
        aria-controls="navigation-drawer"
        :aria-expanded="navigationDrawerOpen"
        @click="navigationDrawerOpen = !navigationDrawerOpen"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z" />
        </svg>
      </button>
      <RouterLink class="app-bar__title" :to="{ name: 'Landing' }" @click="navigationDrawerOpen = false">
        Disc Wolf
      </RouterLink>
    </div>
  </header>
  <nav
    id="navigation-drawer"
    v-show="navigationDrawerOpen"
    class="navigation-drawer"
    aria-label="Main navigation"
  >
    <RouterLink
      class="navigation-drawer__link"
      :to="{ name: 'Landing' }"
      @click="navigationDrawerOpen = false"
    >
      Start or reopen a round
    </RouterLink>
  </nav>
  <main class="page-container">
    <RouterView />
  </main>
</template>

<style scoped>
.app-bar {
  position: sticky;
  top: 0;
  z-index: 10;
  border-bottom: 1px solid color-mix(in srgb, var(--color-highlight) 44%, var(--color-border));
  background: color-mix(in srgb, var(--color-surface) 92%, transparent);
  backdrop-filter: blur(16px);
  box-shadow: var(--shadow-sm);
}

.app-bar__content {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  width: 100%;
  max-width: var(--content-width);
  margin-inline: auto;
  padding-inline: var(--space-4);
  min-height: 4.25rem;
}

.app-bar__title {
  color: var(--color-primary-ink);
  font-size: var(--font-size-xl);
  font-weight: 700;
  text-decoration: none;
  letter-spacing: -0.035em;
}

.app-bar__title:hover {
  color: var(--color-highlight-ink);
}

.navigation-drawer__link {
  display: block;
  margin: var(--space-4);
  padding: var(--space-3);
  border-radius: var(--radius-md);
}

.navigation-drawer__link:hover {
  background: var(--color-surface-subtle);
}

.app-bar__menu {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--control-height);
  min-width: var(--control-height);
  border-color: transparent;
  padding: var(--space-2);
  background: transparent;
  color: var(--color-text);
}

.app-bar__menu:hover {
  background: color-mix(in srgb, var(--color-primary) 14%, transparent);
}

.app-bar__menu svg {
  width: 24px;
}

.navigation-drawer {
  position: fixed;
  inset: 0 auto 0 0;
  z-index: 9;
  width: min(18rem, 85vw);
  border-right: 1px solid color-mix(in srgb, var(--color-primary) 36%, var(--color-border));
  background:
    linear-gradient(160deg, color-mix(in srgb, var(--color-primary) 10%, var(--color-surface)), var(--color-surface) 42%);
  box-shadow: var(--shadow-md);
}

.navigation-drawer__link.router-link-active {
  background: color-mix(in srgb, var(--color-highlight) 14%, var(--color-surface));
  color: var(--color-highlight-ink);
  font-weight: 700;
}

@media (min-width: 640px) {
  .app-bar__content {
    padding-inline: var(--space-6);
  }
}
</style>
