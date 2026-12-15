<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useRoundsStore } from '@/stores/rounds'

const router = useRouter()
const roundsStore = useRoundsStore()
const sessionId = ref('')
const validationError = ref('')
const sessionInput = ref<HTMLInputElement | null>(null)

async function openRound() {
  validationError.value = ''
  if (!sessionId.value.trim()) {
    validationError.value = 'Enter a session ID to continue.'
    sessionInput.value?.focus()
    return
  }

  const round = roundsStore.openSession(sessionId.value)
  if (!round) return

  const name =
    round.status === 'setup'
      ? 'RoundSetup'
      : round.status === 'in-progress'
        ? 'PlayPlaceholder'
        : 'ScorecardPlaceholder'
  await router.push({ name, query: { sessionId: round.id } })
}
</script>

<template>
  <section class="content-narrow card landing-card">
    <p class="eyebrow">Local round setup</p>
    <h1>Start a Disc Wolf round</h1>
    <p>
      Enter a session ID to create or reopen a round. Keep the ID to
      return to this round in the same browser profile.
    </p>

    <form class="session-form" @submit.prevent="openRound">
      <div class="form-field">
        <label for="session-id">Session ID</label>
        <input
          id="session-id"
          ref="sessionInput"
          v-model="sessionId"
          autocomplete="off"
          aria-describedby="session-help"
          :aria-invalid="Boolean(validationError)"
          type="text"
          @input="validationError = ''"
        />
        <p id="session-help" class="field-help">
          This is a local lookup key, not a password. It cannot recover data on another device or
          after browser data is cleared.
        </p>
      </div>
      <p v-if="validationError" class="message status-error" role="alert">
        {{ validationError }}
      </p>
      <p v-else-if="roundsStore.error" class="message status-error" role="alert">
        {{ roundsStore.error }}
      </p>
      <button type="submit">Continue to round</button>
    </form>

    <p class="scope-note">
      Round setup and hole drafts are saved in this browser as you edit.
    </p>
  </section>
</template>

<style scoped>
.landing-card {
  display: grid;
  gap: var(--space-3);
  border-top: 4px solid var(--color-highlight);
  background:
    radial-gradient(ellipse at 100% 0%, color-mix(in srgb, var(--color-highlight) 12%, transparent), transparent 18rem),
    linear-gradient(145deg, color-mix(in srgb, var(--color-primary) 7%, var(--color-surface)), var(--color-surface) 55%);
}

.landing-card h1,
.landing-card p {
  margin-bottom: 0;
}

.eyebrow {
  color: var(--color-secondary-ink);
  font-size: var(--font-size-sm);
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.session-form {
  display: grid;
  gap: var(--space-3);
  margin-top: var(--space-2);
}

.field-help,
.scope-note {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.scope-note {
  border-left: 3px solid var(--color-primary);
  padding-left: var(--space-3);
}

.field-help {
  margin-top: var(--space-2);
}

@media (min-width: 640px) {
  .session-form button {
    justify-self: start;
  }
}
</style>
