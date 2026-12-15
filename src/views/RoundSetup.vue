<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  createEmptySetupDraft,
  validateSetup,
  type Player,
  type SetupDraft,
} from '@/domain/round'
import { useRoundsStore } from '@/stores/rounds'

const route = useRoute()
const router = useRouter()
const roundsStore = useRoundsStore()
const players = ref<Player[]>([])
const draft = ref<SetupDraft>(createEmptySetupDraft())
const hasSubmitted = ref(false)
const confirmStart = ref(false)
const confirmError = ref('')
const routeError = ref('')
const steps = ['Players', 'Scoring points', 'Other rules', 'Review'] as const
const currentStep = ref(0)
const pointFields = new Set([
  'partnerWinPoints',
  'partnerLossPoints',
  'soloWinPoints',
  'soloLossPoints',
  'blindWinPoints',
  'blindLossPoints',
])

function stepForField(field: string) {
  if (field.startsWith('player-')) return 0
  return pointFields.has(field) ? 1 : 2
}

const sessionId = computed(() => {
  const value = route.query.sessionId
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '')
})
const round = computed(() => roundsStore.getRound(sessionId.value))
const validation = computed(() => {
  const current = round.value
  if (!current) return { errors: {}, value: null }
  return validateSetup({
    ...current,
    players: players.value,
    setupDraft: draft.value,
  })
})
const visibleErrors = computed(() => (hasSubmitted.value ? validation.value.errors : {}))
const currentErrors = computed(() =>
  Object.entries(visibleErrors.value).filter(([field]) => stepForField(field) === currentStep.value),
)

function routeNameForStatus(status: 'setup' | 'in-progress' | 'complete') {
  return status === 'setup'
    ? 'RoundSetup'
    : status === 'in-progress'
      ? 'PlayPlaceholder'
      : 'ScorecardPlaceholder'
}

watch(
  sessionId,
  async (id) => {
    routeError.value = ''
    confirmStart.value = false
    confirmError.value = ''
    hasSubmitted.value = false
    currentStep.value = 0
    if (!id || roundsStore.activeRoundId !== id) {
      routeError.value = 'Open a session from the landing page before viewing its setup.'
      return
    }

    const current = roundsStore.getRound(id)
    if (!current) {
      routeError.value = 'This session is not available in the current browser state.'
      return
    }
    if (current.status !== 'setup') {
      await router.replace({
        name: routeNameForStatus(current.status),
        query: { sessionId: current.id },
      })
      return
    }
    players.value = current.players.map((player) => ({ ...player }))
    draft.value = { ...current.setupDraft }
  },
  { immediate: true },
)

function persistDraft(): boolean {
  const current = round.value
  if (!current) return false
  return roundsStore.updateSetupDraft(current.id, players.value, draft.value)
}

async function changeStep(step: number) {
  currentStep.value = step
  await nextTick()
  document.getElementById('setup-step-heading')?.focus()
}

async function submitSetup() {
  if (currentStep.value < steps.length - 1) {
    await changeStep(currentStep.value + 1)
    return
  }
  await startRound()
}

async function startRound() {
  hasSubmitted.value = true
  confirmError.value = ''
  persistDraft()
  const result = validation.value
  if (!result.value) {
    const firstInvalid = Object.keys(result.errors).sort(
      (left, right) => stepForField(left) - stepForField(right),
    )[0]
    if (firstInvalid) {
      currentStep.value = stepForField(firstInvalid)
      await nextTick()
      const focusId =
        firstInvalid === 'wolfTeePosition'
          ? 'wolfTeePosition-first'
          : firstInvalid === 'tieRule'
            ? 'tieRule-no-points'
            : firstInvalid
      document.getElementById(focusId)?.focus()
    }
    return
  }
  if (!confirmStart.value) {
    confirmError.value = 'Confirm that you have reviewed the setup before starting.'
    await nextTick()
    document.getElementById('confirm-start')?.focus()
    return
  }
  if (roundsStore.error || !round.value || !roundsStore.startRound(round.value.id)) return

  await router.push({
    name: 'PlayPlaceholder',
    query: { sessionId: round.value.id },
  })
}

function displayOrUnset(value: string) {
  return value.trim() || 'Not set'
}

function displayTieRule(value: string) {
  if (value === 'no-points') return 'No points'
  if (value === 'carry') return 'Carry points over'
  return 'Not set'
}
</script>

<template>
  <section v-if="round && !routeError" class="content-narrow setup-page">
    <header class="setup-heading">
      <p class="eyebrow">Round setup</p>
      <h1>Configure your round</h1>
      <p>Session: <strong>{{ round.id }}</strong></p>
    </header>

    <p v-if="roundsStore.error" class="message status-error" role="alert">
      {{ roundsStore.error }}
    </p>
    <p v-else class="message" role="status">
      Setup changes are saved in this browser profile as you edit.
    </p>

    <p class="step-progress" aria-live="polite">
      Step {{ currentStep + 1 }} of {{ steps.length }}: {{ steps[currentStep] }}
    </p>

    <form class="setup-form" @submit.prevent="submitSetup">
      <section v-if="currentStep === 0" class="card setup-section" aria-labelledby="setup-step-heading">
        <h2 id="setup-step-heading" tabindex="-1">Players and tee order</h2>
        <p>Enter four different player names. Their order sets the Wolf rotation.</p>
        <div class="player-grid">
          <div v-for="(player, index) in players" :key="player.id" class="form-field">
            <label :for="`player-${index + 1}`">Player {{ index + 1 }}</label>
            <input
              :id="`player-${index + 1}`"
              v-model="player.name"
              :aria-invalid="Boolean(visibleErrors[`player-${index + 1}`])"
              :aria-describedby="visibleErrors[`player-${index + 1}`] ? `player-${index + 1}-error` : undefined"
              autocomplete="off"
              type="text"
              @input="persistDraft"
            />
            <p
              v-if="visibleErrors[`player-${index + 1}`]"
              :id="`player-${index + 1}-error`"
              class="field-error"
            >
              {{ visibleErrors[`player-${index + 1}`] }}
            </p>
          </div>
        </div>
      </section>

      <section v-else-if="currentStep === 1" class="card setup-section" aria-labelledby="setup-step-heading">
        <h2 id="setup-step-heading" tabindex="-1">Scoring points</h2>

        <fieldset class="form-field">
          <legend>Points</legend>
          <div class="point-grid">
            <div class="form-field">
              <label for="partnerWinPoints">Partnered win</label>
              <input
                id="partnerWinPoints"
                v-model="draft.partnerWinPoints"
                :aria-invalid="Boolean(visibleErrors.partnerWinPoints)"
                :aria-describedby="visibleErrors.partnerWinPoints ? 'partnerWinPoints-error' : undefined"
                inputmode="numeric"
                type="text"
                @input="persistDraft"
              />
              <p v-if="visibleErrors.partnerWinPoints" id="partnerWinPoints-error" class="field-error">
                {{ visibleErrors.partnerWinPoints }}
              </p>
            </div>
            <div class="form-field">
              <label for="partnerLossPoints">Partnered loss</label>
              <input
                id="partnerLossPoints"
                v-model="draft.partnerLossPoints"
                :aria-invalid="Boolean(visibleErrors.partnerLossPoints)"
                :aria-describedby="visibleErrors.partnerLossPoints ? 'partnerLossPoints-error' : undefined"
                inputmode="numeric"
                type="text"
                @input="persistDraft"
              />
              <p v-if="visibleErrors.partnerLossPoints" id="partnerLossPoints-error" class="field-error">
                {{ visibleErrors.partnerLossPoints }}
              </p>
            </div>
            <div class="form-field">
              <label for="soloWinPoints">Solo win</label>
              <input
                id="soloWinPoints"
                v-model="draft.soloWinPoints"
                :aria-invalid="Boolean(visibleErrors.soloWinPoints)"
                :aria-describedby="visibleErrors.soloWinPoints ? 'soloWinPoints-error' : undefined"
                inputmode="numeric"
                type="text"
                @input="persistDraft"
              />
              <p v-if="visibleErrors.soloWinPoints" id="soloWinPoints-error" class="field-error">
                {{ visibleErrors.soloWinPoints }}
              </p>
            </div>
            <div class="form-field">
              <label for="soloLossPoints">Solo loss</label>
              <input
                id="soloLossPoints"
                v-model="draft.soloLossPoints"
                :aria-invalid="Boolean(visibleErrors.soloLossPoints)"
                :aria-describedby="visibleErrors.soloLossPoints ? 'soloLossPoints-error' : undefined"
                inputmode="numeric"
                type="text"
                @input="persistDraft"
              />
              <p v-if="visibleErrors.soloLossPoints" id="soloLossPoints-error" class="field-error">
                {{ visibleErrors.soloLossPoints }}
              </p>
            </div>
            <div class="form-field">
              <label for="blindWinPoints">Blind win</label>
              <input
                id="blindWinPoints"
                v-model="draft.blindWinPoints"
                :aria-invalid="Boolean(visibleErrors.blindWinPoints)"
                :aria-describedby="visibleErrors.blindWinPoints ? 'blindWinPoints-error' : undefined"
                inputmode="numeric"
                type="text"
                @input="persistDraft"
              />
              <p v-if="visibleErrors.blindWinPoints" id="blindWinPoints-error" class="field-error">
                {{ visibleErrors.blindWinPoints }}
              </p>
            </div>
            <div class="form-field">
              <label for="blindLossPoints">Blind loss</label>
              <input
                id="blindLossPoints"
                v-model="draft.blindLossPoints"
                :aria-invalid="Boolean(visibleErrors.blindLossPoints)"
                :aria-describedby="visibleErrors.blindLossPoints ? 'blindLossPoints-error' : undefined"
                inputmode="numeric"
                type="text"
                @input="persistDraft"
              />
              <p v-if="visibleErrors.blindLossPoints" id="blindLossPoints-error" class="field-error">
                {{ visibleErrors.blindLossPoints }}
              </p>
            </div>
          </div>
        </fieldset>

      </section>

      <section v-else-if="currentStep === 2" class="card setup-section" aria-labelledby="setup-step-heading">
        <h2 id="setup-step-heading" tabindex="-1">Other rules</h2>
        <fieldset
          class="form-field"
          :aria-invalid="Boolean(visibleErrors.wolfTeePosition)"
          :aria-describedby="visibleErrors.wolfTeePosition ? 'wolfTeePosition-error' : 'wolf-tee-help'"
        >
          <legend>When does the Wolf tee?</legend>
          <div class="choice-row">
            <label class="choice-option">
              <input
                id="wolfTeePosition-first"
                v-model="draft.wolfTeePosition"
                :aria-describedby="visibleErrors.wolfTeePosition ? 'wolf-tee-help wolfTeePosition-error' : 'wolf-tee-help'"
                name="wolfTeePosition"
                type="radio"
                value="first"
                :aria-invalid="Boolean(visibleErrors.wolfTeePosition)"
                @change="persistDraft"
              />
              First
            </label>
            <label class="choice-option">
              <input
                id="wolfTeePosition-last"
                v-model="draft.wolfTeePosition"
                :aria-describedby="visibleErrors.wolfTeePosition ? 'wolf-tee-help wolfTeePosition-error' : 'wolf-tee-help'"
                name="wolfTeePosition"
                type="radio"
                value="last"
                :aria-invalid="Boolean(visibleErrors.wolfTeePosition)"
                @change="persistDraft"
              />
              Last
            </label>
          </div>
          <p id="wolf-tee-help" class="field-help">
            When first, the Wolf chooses after teeing and before the others. When last, the Wolf
            chooses after the first three players tee.
          </p>
          <p v-if="visibleErrors.wolfTeePosition" id="wolfTeePosition-error" class="field-error">
            {{ visibleErrors.wolfTeePosition }}
          </p>
        </fieldset>

        <fieldset
          class="form-field"
          :aria-invalid="Boolean(visibleErrors.tieRule)"
          :aria-describedby="visibleErrors.tieRule ? 'tieRule-error' : undefined"
        >
          <legend>Tie behavior</legend>
          <div class="choice-row">
            <label class="choice-option">
              <input
                id="tieRule-no-points"
                v-model="draft.tieRule"
                name="tieRule"
                type="radio"
                value="no-points"
                :aria-invalid="Boolean(visibleErrors.tieRule)"
                :aria-describedby="visibleErrors.tieRule ? 'tieRule-error' : undefined"
                @change="persistDraft"
              />
              No points
            </label>
            <label class="choice-option">
              <input
                id="tieRule-carry"
                v-model="draft.tieRule"
                name="tieRule"
                type="radio"
                value="carry"
                :aria-invalid="Boolean(visibleErrors.tieRule)"
                :aria-describedby="visibleErrors.tieRule ? 'tieRule-error' : undefined"
                @change="persistDraft"
              />
              Carry points over
            </label>
          </div>
          <p v-if="visibleErrors.tieRule" id="tieRule-error" class="field-error">
            {{ visibleErrors.tieRule }}
          </p>
        </fieldset>

        <div class="optional-grid">
          <div class="form-field">
            <label for="pointCashValue">Cash value per point (optional)</label>
            <input
              id="pointCashValue"
              v-model="draft.pointCashValue"
              :aria-invalid="Boolean(visibleErrors.pointCashValue)"
              :aria-describedby="visibleErrors.pointCashValue ? 'pointCashValue-error' : undefined"
              inputmode="decimal"
              type="text"
              @input="persistDraft"
            />
            <p v-if="visibleErrors.pointCashValue" id="pointCashValue-error" class="field-error">
              {{ visibleErrors.pointCashValue }}
            </p>
          </div>
          <div class="form-field">
            <label for="maxCarryover">Carryover cap in points (optional)</label>
            <input
              id="maxCarryover"
              v-model="draft.maxCarryover"
              :aria-invalid="Boolean(visibleErrors.maxCarryover)"
              :aria-describedby="visibleErrors.maxCarryover ? 'maxCarryover-error' : undefined"
              inputmode="numeric"
              type="text"
              @input="persistDraft"
            />
            <p v-if="visibleErrors.maxCarryover" id="maxCarryover-error" class="field-error">
              {{ visibleErrors.maxCarryover }}
            </p>
          </div>
        </div>
      </section>

      <section v-else class="card setup-section" aria-labelledby="setup-step-heading">
        <h2 id="setup-step-heading" tabindex="-1">Review setup</h2>
        <dl class="rules-summary">
          <div><dt>Players in tee order</dt><dd>{{ players.map((player) => displayOrUnset(player.name)).join(', ') }}</dd></div>
          <div><dt>Wolf tees</dt><dd>{{ displayOrUnset(draft.wolfTeePosition) }}</dd></div>
          <div><dt>Partnered win / loss</dt><dd>{{ displayOrUnset(draft.partnerWinPoints) }} / {{ displayOrUnset(draft.partnerLossPoints) }} points</dd></div>
          <div><dt>Solo win / loss</dt><dd>{{ displayOrUnset(draft.soloWinPoints) }} / {{ displayOrUnset(draft.soloLossPoints) }} points</dd></div>
          <div><dt>Blind win / loss</dt><dd>{{ displayOrUnset(draft.blindWinPoints) }} / {{ displayOrUnset(draft.blindLossPoints) }} points</dd></div>
          <div><dt>Tie behavior</dt><dd>{{ displayTieRule(draft.tieRule) }}</dd></div>
          <div><dt>Cash value per point</dt><dd>{{ displayOrUnset(draft.pointCashValue) }}</dd></div>
          <div><dt>Carryover cap</dt><dd>{{ displayOrUnset(draft.maxCarryover) }}</dd></div>
          <div><dt>Scoring</dt><dd>Gross only</dd></div>
        </dl>
        <p>Starting begins an 18-hole round with these rules.</p>
        <label class="confirmation-option" for="confirm-start">
          <input
            id="confirm-start"
            v-model="confirmStart"
            type="checkbox"
            @change="confirmError = ''"
          />
          I have reviewed these players and rules and want to start this round.
        </label>
        <p v-if="confirmError" class="field-error" role="alert">{{ confirmError }}</p>
      </section>
      <p v-if="currentErrors.length" class="message status-error" role="alert">
        Correct the highlighted setup fields before starting. {{ currentErrors.map(([, message]) => message).join(' ') }}
      </p>
      <div class="setup-actions">
        <button v-if="currentStep > 0" type="button" class="button-outline" @click="changeStep(currentStep - 1)">
          Back
        </button>
        <button type="submit">{{ currentStep === steps.length - 1 ? 'Start 18-hole round' : 'Next' }}</button>
      </div>
    </form>
  </section>

  <section v-else class="content-narrow card">
    <h1>Setup unavailable</h1>
    <p class="message status-error" role="alert">
      {{ routeError || roundsStore.error || 'Open a session from the landing page to continue.' }}
    </p>
    <RouterLink class="button button-outline" :to="{ name: 'Landing' }">Back to landing</RouterLink>
  </section>
</template>

<style scoped>
.setup-page {
  display: grid;
  gap: var(--space-4);
}

.setup-heading > * {
  margin-bottom: var(--space-2);
}

.setup-heading {
  border-left: 4px solid var(--color-secondary);
  padding-left: var(--space-4);
}

.setup-heading > :last-child {
  margin-bottom: 0;
}

.eyebrow {
  color: var(--color-secondary-ink);
  font-size: var(--font-size-sm);
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.setup-form,
.setup-section {
  display: grid;
  gap: var(--space-4);
}

.step-progress {
  margin: 0;
  border: 1px solid color-mix(in srgb, var(--color-primary) 35%, var(--color-border));
  border-left: 4px solid var(--color-primary);
  border-radius: var(--radius-md);
  padding: var(--space-2) var(--space-3);
  background: color-mix(in srgb, var(--color-primary) 9%, var(--color-surface));
  color: var(--color-text);
  font-weight: 700;
}

.setup-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}

.setup-section h2,
.setup-section p {
  margin-bottom: 0;
}

.setup-section h2 {
  color: var(--color-primary-ink);
}

.player-grid,
.point-grid,
.optional-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
  gap: var(--space-3);
}

.player-grid,
.point-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.player-grid .form-field,
.point-grid .form-field,
.optional-grid .form-field {
  margin-bottom: 0;
}

.choice-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3) var(--space-6);
}

.choice-option,
.confirmation-option {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  border: 1px solid color-mix(in srgb, var(--color-border) 70%, transparent);
  border-radius: var(--radius-md);
  padding: var(--space-3);
  background: color-mix(in srgb, var(--color-surface-subtle) 62%, transparent);
  font-weight: 500;
  transition:
    border-color 120ms ease,
    background-color 120ms ease,
    box-shadow 120ms ease;
}

.choice-option:has(input:checked),
.confirmation-option:has(input:checked) {
  border-color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 13%, var(--color-surface));
  box-shadow: inset 3px 0 var(--color-primary);
}

.choice-option:has(input:focus-visible),
.confirmation-option:has(input:focus-visible) {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.choice-option input,
.confirmation-option input {
  width: 1.25rem;
  min-width: 1.25rem;
  min-height: 1.25rem;
  margin-top: 0.15rem;
  accent-color: var(--color-primary);
}

.field-help {
  margin-top: var(--space-2) !important;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.field-error {
  margin-top: var(--space-2) !important;
  color: var(--color-error);
  font-size: var(--font-size-sm);
  font-weight: 700;
}

.rules-summary {
  display: grid;
  gap: var(--space-2);
}

.rules-summary > div {
  display: grid;
  grid-template-columns: minmax(9rem, 0.7fr) minmax(0, 1fr);
  gap: var(--space-2);
  border-bottom: 1px solid color-mix(in srgb, var(--color-primary) 18%, var(--color-border));
  padding-bottom: var(--space-2);
}

.rules-summary > div:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}

.rules-summary dt {
  color: var(--color-text-muted);
  font-weight: 700;
}

.rules-summary dd {
  margin: 0;
}

@media (max-width: 380px) {
  .rules-summary > div {
    grid-template-columns: 1fr;
    gap: 0;
  }
}
</style>
