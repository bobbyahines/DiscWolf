<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { draftForHole, MAX_GROSS_SCORE } from '@/domain/scoring'
import type { HoleDraft } from '@/domain/round'
import { useRoundsStore } from '@/stores/rounds'

const route = useRoute()
const router = useRouter()
const store = useRoundsStore()
const routeError = ref('')
const sessionId = computed(() => {
  const value = route.query.sessionId
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '')
})
const round = computed(() => store.getRound(sessionId.value))
const hole = computed(() => round.value?.holes[(round.value?.activeHoleNumber ?? 1) - 1])
const draft = ref<HoleDraft>({ choice: null, partnerPlayerId: null, grossScores: {} })
const wolf = computed(() => round.value?.players.find((player) => player.id === hole.value?.wolfPlayerId))
const nextWolf = computed(() => {
  const next = round.value?.holes[hole.value?.holeNumber ?? 18]
  return round.value?.players.find((player) => player.id === next?.wolfPlayerId)
})
const firstPending = computed(() =>
  round.value?.holes.find((item) => item.status === 'pending')?.holeNumber,
)
const canSelectBlind = computed(() =>
  draft.value.choice === 'blind' ||
  !Object.values(draft.value.grossScores).some((score) => score.trim() !== ''),
)
const totals = computed(() => {
  const current = round.value
  const result: Record<string, number> = Object.fromEntries(
    (current?.players ?? []).map((player) => [player.id, 0]),
  )
  if (!current || !hole.value) return result
  for (const item of current.holes.slice(0, hole.value.holeNumber)) {
    if (item.status !== 'complete' || !item.outcome) break
    for (const player of current.players) {
      result[player.id] = (result[player.id] ?? 0) + (item.outcome.pointsAwarded[player.id] ?? 0)
    }
  }
  return result
})
const resultLabel = computed(() => {
  const side = hole.value?.outcome?.winningSide
  if (side === 'wolf-team') return 'Wolf team wins'
  if (side === 'wolf') return 'Wolf wins'
  if (side === 'opponents') return 'Opponents win'
  if (side === 'tie') return 'Tie'
  return 'Pending'
})

watch(
  [sessionId, () => round.value?.activeHoleNumber],
  async ([id]) => {
    routeError.value = ''
    if (!id || store.activeRoundId !== id || !round.value) {
      routeError.value = 'Open a saved round from the landing page to continue.'
      return
    }
    if (round.value.status === 'setup') {
      await router.replace({ name: 'RoundSetup', query: { sessionId: id } })
      return
    }
    if (hole.value) draft.value = draftForHole(hole.value)
  },
  { immediate: true },
)

function saveDraft() {
  if (!hole.value || !round.value) return false
  return store.updateHoleDraft(round.value.id, hole.value.holeNumber, draft.value)
}

function choiceChanged() {
  if (draft.value.choice !== 'partner') draft.value.partnerPlayerId = null
  saveDraft()
}

async function confirmHole() {
  if (!hole.value || !round.value || !saveDraft()) return
  const id = round.value.id
  if (!store.confirmHole(id, hole.value.holeNumber)) return
  if (store.getRound(id)?.status === 'complete') {
    await router.push({ name: 'ScorecardPlaceholder', query: { sessionId: id } })
  }
}

function selectHole(event: Event) {
  const value = Number((event.target as HTMLSelectElement).value)
  if (round.value && !store.selectHole(round.value.id, value)) {
    ;(event.target as HTMLSelectElement).value = String(round.value.activeHoleNumber)
  }
}

async function showScorecard() {
  if (round.value?.status === 'complete') {
    await router.push({ name: 'ScorecardPlaceholder', query: { sessionId: round.value.id } })
  }
}
</script>

<template>
  <section v-if="round && hole && !routeError && round.status !== 'setup'" class="content-narrow play-page">
    <header>
      <p class="eyebrow">{{ round.status === 'complete' ? 'Review completed round' : 'Round in progress' }}</p>
      <h1>Hole {{ hole.holeNumber }}</h1>
      <p>Session: <strong>{{ round.id }}</strong></p>
    </header>

    <p v-if="store.error" class="message status-error" role="alert">{{ store.error }}</p>
    <p v-else class="message" role="status">Hole drafts are saved in this browser.</p>

    <div class="card play-section">
      <div class="form-field">
        <label for="hole-selector">View hole</label>
        <select id="hole-selector" :value="hole.holeNumber" @change="selectHole">
          <option
            v-for="item in round.holes"
            :key="item.holeNumber"
            :value="item.holeNumber"
            :disabled="firstPending !== undefined && item.holeNumber > firstPending"
          >
            Hole {{ item.holeNumber }} ({{ item.status === 'complete' ? 'complete' : 'pending' }})
          </option>
        </select>
      </div>
      <p><strong>Wolf:</strong> {{ wolf?.name }}</p>
      <p><strong>Next Wolf:</strong> {{ nextWolf?.name ?? 'Round ends after this hole' }}</p>
      <p>
        Wolf tees {{ round.rules?.wolfTeePosition }}.
        {{
          round.rules?.wolfTeePosition === 'first'
            ? 'Choose a partner or Solo after the Wolf tees and before the others.'
            : 'Choose a partner or Solo after the other players tee and before the Wolf.'
        }}
        Blind must be called before anyone tees.
      </p>
    </div>

    <form class="card play-section" @submit.prevent="confirmHole">
      <fieldset>
        <legend>Wolf's choice</legend>
        <p>Choice: {{ draft.choice ?? 'Pending' }}</p>
        <label class="choice">
          <input v-model="draft.choice" type="radio" name="choice" value="partner" @change="choiceChanged" />
          Partner
        </label>
        <label class="choice">
          <input v-model="draft.choice" type="radio" name="choice" value="solo" @change="choiceChanged" />
          Solo
        </label>
        <label class="choice">
          <input
            v-model="draft.choice"
            type="radio"
            name="choice"
            value="blind"
            :disabled="!canSelectBlind"
            @change="choiceChanged"
          />
          Blind
        </label>
        <p v-if="!canSelectBlind" class="help">Blind must be selected before any gross scores are entered.</p>
        <div v-if="draft.choice === 'partner'" class="form-field">
          <label for="partner">Partner</label>
          <select id="partner" v-model="draft.partnerPlayerId" @change="saveDraft">
            <option :value="null">Choose a partner</option>
            <option v-for="player in round.players.filter((p) => p.id !== hole?.wolfPlayerId)" :key="player.id" :value="player.id">
              {{ player.name }}
            </option>
          </select>
        </div>
      </fieldset>

      <fieldset>
        <legend>Gross strokes</legend>
        <p>Enter a whole number from 1 to {{ MAX_GROSS_SCORE }} for each player.</p>
        <div v-for="player in round.players" :key="player.id" class="form-field">
          <label :for="`score-${player.id}`">{{ player.name }} gross score</label>
          <input
            :id="`score-${player.id}`"
            v-model="draft.grossScores[player.id]"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            @input="saveDraft"
          />
        </div>
      </fieldset>
      <button type="submit">Confirm hole {{ hole.holeNumber }}</button>
    </form>

    <section class="card play-section" aria-labelledby="results-heading">
      <h2 id="results-heading">Hole result and running totals</h2>
      <p><strong>Result:</strong> {{ resultLabel }}</p>
      <p v-if="hole.outcome && hole.outcome.carryoverPoints">
        Carryover: {{ hole.outcome.carryoverPoints }}
        {{
          hole.outcome.isCarryoverApplied
            ? 'points applied'
            : hole.holeNumber === 18
              ? 'points unresolved and not awarded'
              : 'points carried forward'
        }}
      </p>
      <ul class="totals">
        <li v-for="player in round.players" :key="player.id">
          {{ player.name }}: {{ totals[player.id] ?? 0 }} points
          <span v-if="hole.outcome">(hole: {{ hole.outcome.pointsAwarded[player.id] ?? 0 }})</span>
        </li>
      </ul>
    </section>
    <div class="actions">
      <button
        v-if="hole.status === 'complete' && firstPending !== undefined"
        type="button"
        @click="store.selectHole(round.id, firstPending)"
      >
        Continue to hole {{ firstPending }}
      </button>
      <button v-if="round.status === 'complete'" type="button" @click="showScorecard">
        Back to scorecard
      </button>
      <RouterLink class="button button-outline" :to="{ name: 'Landing' }">Back to landing</RouterLink>
    </div>
  </section>
  <section v-else class="content-narrow card">
    <h1>Round unavailable</h1>
    <p class="message status-error" role="alert">
      {{ routeError || store.error || 'Open a saved round from the landing page to continue.' }}
    </p>
    <RouterLink class="button button-outline" :to="{ name: 'Landing' }">Back to landing</RouterLink>
  </section>
</template>

<style scoped>
.play-page, .play-section { display: grid; gap: var(--space-4); }
.play-section p, .play-section h2, header p { margin-bottom: 0; }
.eyebrow { color: var(--color-primary); font-size: var(--font-size-sm); font-weight: 700; text-transform: uppercase; }
legend { font-size: var(--font-size-lg); font-weight: 700; margin-bottom: var(--space-2); }
.choice { display: flex; align-items: center; gap: var(--space-2); }
.choice input { width: 1.25rem; min-height: 1.25rem; accent-color: var(--color-primary); }
.help { color: var(--color-text-muted); font-size: var(--font-size-sm); }
.totals { margin: 0; padding-left: var(--space-6); }
.actions { display: flex; flex-wrap: wrap; gap: var(--space-3); }
</style>
