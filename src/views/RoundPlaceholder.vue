<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRoundsStore } from '@/stores/rounds'

const route = useRoute()
const router = useRouter()
const roundsStore = useRoundsStore()
const routeError = ref('')
const sessionId = computed(() => {
  const value = route.query.sessionId
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '')
})
const round = computed(() => roundsStore.getRound(sessionId.value))
const isScorecard = computed(() => route.name === 'ScorecardPlaceholder')
const currentWolf = computed(() => {
  const current = round.value
  const wolfPlayerId = current?.holes[current.activeHoleNumber - 1]?.wolfPlayerId
  return current?.players.find((player) => player.id === wolfPlayerId)?.name ?? 'Not available'
})

watch(
  [sessionId, isScorecard],
  async ([id, scorecard]) => {
    routeError.value = ''
    if (!id || roundsStore.activeRoundId !== id) {
      routeError.value = 'Open a saved round from the landing page to continue.'
      return
    }

    const current = roundsStore.getRound(id)
    if (!current) {
      routeError.value = 'This session is not available in the current browser state.'
      return
    }

    const expectedName =
      current.status === 'setup'
        ? 'RoundSetup'
        : current.status === 'in-progress'
          ? 'PlayPlaceholder'
          : 'ScorecardPlaceholder'
    if (expectedName !== route.name) {
      await router.replace({ name: expectedName, query: { sessionId: current.id } })
    }

    if (scorecard && current.status !== 'complete') {
      routeError.value = 'The scorecard is available after a round is complete.'
    }
  },
  { immediate: true },
)
</script>

<template>
  <section v-if="round && !routeError" class="content-narrow card placeholder-card">
    <p class="eyebrow">{{ isScorecard ? 'Scorecard' : 'Round in progress' }}</p>
    <h1>{{ isScorecard ? 'Scorecard coming later' : 'Hole play coming later' }}</h1>
    <p v-if="isScorecard">
      This completed round is saved and has not been changed. The full scorecard is not implemented
      yet.
    </p>
    <p v-else>
      This round is saved and has not been changed. Hole entry, scoring, and running totals are not
      implemented yet.
    </p>
    <dl class="round-details">
      <div><dt>Session</dt><dd>{{ round.id }}</dd></div>
      <div><dt>Players</dt><dd>{{ round.players.map((player) => player.name).join(', ') }}</dd></div>
      <div v-if="!isScorecard">
        <dt>Next hole</dt><dd>{{ round.activeHoleNumber }}</dd>
      </div>
      <div v-if="!isScorecard">
        <dt>Current Wolf</dt>
        <dd>{{ currentWolf }}</dd>
      </div>
    </dl>
    <RouterLink class="button button-outline" :to="{ name: 'Landing' }">Back to landing</RouterLink>
  </section>

  <section v-else class="content-narrow card">
    <h1>Round unavailable</h1>
    <p class="message status-error" role="alert">
      {{ routeError || roundsStore.error || 'Open a saved round from the landing page to continue.' }}
    </p>
    <RouterLink class="button button-outline" :to="{ name: 'Landing' }">Back to landing</RouterLink>
  </section>
</template>

<style scoped>
.placeholder-card {
  display: grid;
  gap: var(--space-3);
}

.placeholder-card h1,
.placeholder-card p {
  margin-bottom: 0;
}

.eyebrow {
  color: var(--color-primary);
  font-size: var(--font-size-sm);
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.round-details {
  display: grid;
  gap: var(--space-2);
}

.round-details > div {
  display: grid;
  grid-template-columns: minmax(7rem, 0.4fr) minmax(0, 1fr);
  gap: var(--space-2);
}

.round-details dt {
  color: var(--color-text-muted);
  font-weight: 700;
}

.round-details dd {
  margin: 0;
}

@media (max-width: 380px) {
  .round-details > div {
    grid-template-columns: 1fr;
    gap: 0;
  }
}
</style>
