<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRoundsStore } from '@/stores/rounds'

const route = useRoute()
const router = useRouter()
const roundsStore = useRoundsStore()
const routeError = ref('')
const scorecardView = ref<'totals' | 'details'>('totals')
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
const scorecardHoles = computed(() => {
  const current = round.value
  if (!current || current.status !== 'complete') return []

  const totals: Record<string, number> = Object.fromEntries(
    current.players.map((player) => [player.id, 0]),
  )

  return current.holes.map((hole) => {
    for (const player of current.players) {
      totals[player.id] =
        (totals[player.id] ?? 0) + (hole.outcome?.pointsAwarded[player.id] ?? 0)
    }

    return { hole, runningTotals: { ...totals } }
  })
})
const finalScorecardHole = computed(() => scorecardHoles.value[scorecardHoles.value.length - 1])
const hasSettlement = computed(
  () => round.value?.rules?.pointCashValue !== null && round.value?.rules?.pointCashValue !== undefined,
)
const settlementFormatter = new Intl.NumberFormat(undefined, {
  style: 'currency',
  currency: 'USD',
})

function choiceLabel(hole: (typeof scorecardHoles.value)[number]['hole']) {
  if (hole.choice === 'partner') {
    const partner = round.value?.players.find((player) => player.id === hole.partnerPlayerId)
    return partner ? `Partner: ${partner.name}` : 'Partner'
  }
  if (hole.choice === 'blind') return 'Blind'
  if (hole.choice === 'solo') return 'Solo'
  return 'Not selected'
}

function outcomeLabel(hole: (typeof scorecardHoles.value)[number]['hole']) {
  const labels = {
    'wolf-team': 'Wolf team wins',
    opponents: 'Opponents win',
    wolf: 'Wolf wins',
    tie: 'Tie',
  } as const
  return hole.outcome ? labels[hole.outcome.winningSide] : 'Pending'
}

function carryoverLabel(hole: (typeof scorecardHoles.value)[number]['hole']) {
  const points = hole.outcome?.carryoverPoints ?? 0
  if (points === 0) return 'None'
  if (hole.outcome?.isCarryoverApplied) return `${points} points applied`
  if (hole.holeNumber === 18) return `${points} points unresolved — not awarded`
  return `${points} points carried forward`
}

function settlement(total: number) {
  const pointCashValue = round.value?.rules?.pointCashValue
  if (pointCashValue === null || pointCashValue === undefined) return '—'
  return settlementFormatter.format(total * pointCashValue)
}

async function editHole(holeNumber: number) {
  if (!round.value || !roundsStore.selectHole(round.value.id, holeNumber)) return
  await router.push({ name: 'PlayPlaceholder', query: { sessionId: round.value.id } })
}

async function showScorecardView(view: 'totals' | 'details') {
  scorecardView.value = view
  await nextTick()
  document.getElementById('scorecard-view-heading')?.focus()
}

watch(
  [sessionId, isScorecard],
  async ([id, scorecard]) => {
    routeError.value = ''
    scorecardView.value = 'totals'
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
  <section
    v-if="round && !routeError && isScorecard && round.status === 'complete'"
    class="scorecard-page"
  >
    <header class="scorecard-heading">
      <p class="eyebrow">Completed round</p>
      <h1>Round scorecard</h1>
      <p>Session: <strong>{{ round.id }}</strong></p>
    </header>

    <p v-if="roundsStore.error" class="message status-error" role="alert">{{ roundsStore.error }}</p>
    <nav class="scorecard-views" aria-label="Scorecard views">
      <button type="button" :class="{ 'button-outline': scorecardView !== 'totals' }" :aria-pressed="scorecardView === 'totals'" @click="showScorecardView('totals')">Final totals</button>
      <button type="button" :class="{ 'button-outline': scorecardView !== 'details' }" :aria-pressed="scorecardView === 'details'" @click="showScorecardView('details')">Hole details</button>
    </nav>

    <section v-if="scorecardView === 'totals'" class="card scorecard-summary" aria-labelledby="scorecard-view-heading">
      <h2 id="scorecard-view-heading" tabindex="-1">Final points</h2>
      <ul class="final-totals">
        <li v-for="player in round.players" :key="player.id">
          <strong>{{ player.name }}</strong>
          <span>{{ finalScorecardHole?.runningTotals[player.id] ?? 0 }} points</span>
          <span v-if="hasSettlement">
            Settlement projection: {{ settlement(finalScorecardHole?.runningTotals[player.id] ?? 0) }}
          </span>
        </li>
      </ul>
      <p v-if="hasSettlement" class="settlement-note">
        Settlement is a projection based on each player's final points and the configured USD
        value per point.
      </p>
    </section>

    <section v-else class="scorecard-details" aria-labelledby="scorecard-view-heading">
    <h2 id="scorecard-view-heading" tabindex="-1">Hole-by-hole details</h2>
    <div
      class="table-scroll scorecard-scroll"
      role="region"
      aria-label="Scrollable 18-hole scorecard"
      tabindex="0"
    >
      <table class="scorecard-table">
        <caption class="visually-hidden">
          Gross scores, hole points, running totals, Wolf rotation, and results for all 18 holes.
        </caption>
        <thead>
          <tr>
            <th class="scorecard-sticky-column" scope="col">Player / hole detail</th>
            <th v-for="entry in scorecardHoles" :key="entry.hole.holeNumber" scope="col">
              Hole {{ entry.hole.holeNumber }}
            </th>
            <th scope="col">Final points</th>
            <th v-if="hasSettlement" scope="col">Settlement projection</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th class="scorecard-sticky-column scorecard-detail-label" scope="row">Edit hole</th>
            <td v-for="entry in scorecardHoles" :key="`edit-${entry.hole.holeNumber}`">
              <button type="button" class="button-outline" @click="editHole(entry.hole.holeNumber)">
                Edit hole {{ entry.hole.holeNumber }}
              </button>
            </td>
            <td :colspan="hasSettlement ? 2 : 1">-</td>
          </tr>
          <tr>
            <th class="scorecard-sticky-column scorecard-detail-label" scope="row">Wolf</th>
            <td v-for="entry in scorecardHoles" :key="`wolf-${entry.hole.holeNumber}`">
              {{
                round.players.find((player) => player.id === entry.hole.wolfPlayerId)?.name ??
                'Unknown'
              }}
            </td>
            <td :colspan="hasSettlement ? 2 : 1">-</td>
          </tr>
          <tr>
            <th class="scorecard-sticky-column scorecard-detail-label" scope="row">Choice</th>
            <td v-for="entry in scorecardHoles" :key="`choice-${entry.hole.holeNumber}`">
              {{ choiceLabel(entry.hole) }}
            </td>
            <td :colspan="hasSettlement ? 2 : 1">-</td>
          </tr>
          <tr>
            <th class="scorecard-sticky-column scorecard-detail-label" scope="row">Outcome</th>
            <td v-for="entry in scorecardHoles" :key="`outcome-${entry.hole.holeNumber}`">
              {{ outcomeLabel(entry.hole) }}
            </td>
            <td :colspan="hasSettlement ? 2 : 1">-</td>
          </tr>
          <tr>
            <th class="scorecard-sticky-column scorecard-detail-label" scope="row">Carryover</th>
            <td v-for="entry in scorecardHoles" :key="`carryover-${entry.hole.holeNumber}`">
              {{ carryoverLabel(entry.hole) }}
            </td>
            <td :colspan="hasSettlement ? 2 : 1">-</td>
          </tr>
          <tr v-for="player in round.players" :key="player.id">
            <th class="scorecard-sticky-column scorecard-player" scope="row">
              {{ player.name }}
            </th>
            <td v-for="entry in scorecardHoles" :key="`${player.id}-${entry.hole.holeNumber}`">
              <span class="scorecard-cell-line">
                <span>Gross</span>
                <strong>{{ entry.hole.grossScores[player.id] }}</strong>
              </span>
              <span class="scorecard-cell-line">
                <span>Hole points</span>
                <strong>{{ entry.hole.outcome?.pointsAwarded[player.id] ?? 0 }}</strong>
              </span>
              <span class="scorecard-cell-line">
                <span>Running total</span>
                <strong>{{ entry.runningTotals[player.id] ?? 0 }}</strong>
              </span>
            </td>
            <td class="scorecard-total">
              {{ finalScorecardHole?.runningTotals[player.id] ?? 0 }}
            </td>
            <td v-if="hasSettlement" class="scorecard-total">
              {{ settlement(finalScorecardHole?.runningTotals[player.id] ?? 0) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    </section>

    <RouterLink class="button button-outline scorecard-back-link" :to="{ name: 'Landing' }">
      Back to landing
    </RouterLink>
  </section>

  <section
    v-else-if="round && !routeError && !isScorecard"
    class="content-narrow card placeholder-card"
  >
    <p class="eyebrow">Round in progress</p>
    <h1>Hole play coming later</h1>
    <p>
      This round is saved and has not been changed. Hole entry, scoring, and running totals are not
      implemented yet.
    </p>
    <dl class="round-details">
      <div><dt>Session</dt><dd>{{ round.id }}</dd></div>
      <div><dt>Players</dt><dd>{{ round.players.map((player) => player.name).join(', ') }}</dd></div>
      <div><dt>Next hole</dt><dd>{{ round.activeHoleNumber }}</dd></div>
      <div><dt>Current Wolf</dt><dd>{{ currentWolf }}</dd></div>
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
.scorecard-page {
  display: grid;
  gap: var(--space-4);
}

.scorecard-heading > * {
  margin-bottom: var(--space-2);
}

.scorecard-heading {
  border-left: 4px solid var(--color-highlight);
  padding-left: var(--space-4);
}

.scorecard-heading > :last-child {
  margin-bottom: 0;
}

.scorecard-heading p,
.scorecard-summary p {
  margin-bottom: 0;
}

.placeholder-card {
  display: grid;
  gap: var(--space-3);
}

.placeholder-card h1,
.placeholder-card p {
  margin-bottom: 0;
}

.eyebrow {
  color: var(--color-secondary-ink);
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

.scorecard-summary {
  display: grid;
  gap: var(--space-3);
}

.scorecard-views {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}

.scorecard-details {
  display: grid;
  gap: var(--space-3);
  min-width: 0;
}

.scorecard-details h2 {
  margin-bottom: 0;
}

.scorecard-summary h2 {
  margin-bottom: 0;
}

.final-totals {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.final-totals li {
  display: grid;
  gap: var(--space-1);
  border: 1px solid color-mix(in srgb, var(--color-primary) 38%, var(--color-border));
  border-top: 3px solid var(--color-primary);
  border-radius: var(--radius-md);
  padding: var(--space-3);
  background: color-mix(in srgb, var(--color-primary) 7%, var(--color-surface-subtle));
}

.final-totals li:nth-child(even) {
  border-color: color-mix(in srgb, var(--color-highlight) 42%, var(--color-border));
  border-top-color: var(--color-highlight);
  background: color-mix(in srgb, var(--color-highlight) 8%, var(--color-surface-subtle));
}

.final-totals li > strong {
  color: var(--color-primary-ink);
  font-size: var(--font-size-lg);
}

.final-totals li:nth-child(even) > strong {
  color: var(--color-highlight-ink);
}

.settlement-note {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.scorecard-scroll {
  max-height: min(70vh, 48rem);
}

.scorecard-table {
  width: max-content;
  min-width: 100%;
}

.scorecard-table th,
.scorecard-table td {
  min-width: 8rem;
  vertical-align: top;
  white-space: normal;
}

.scorecard-table thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  min-width: 7rem;
  background: color-mix(in srgb, var(--color-primary) 14%, var(--color-surface-subtle));
}

.scorecard-table .scorecard-sticky-column {
  position: sticky;
  left: 0;
  z-index: 1;
  min-width: 9rem;
  background: var(--color-surface);
}

.scorecard-table thead .scorecard-sticky-column {
  z-index: 3;
  background: color-mix(in srgb, var(--color-primary) 14%, var(--color-surface-subtle));
}

.scorecard-table .scorecard-detail-label {
  background: color-mix(in srgb, var(--color-highlight) 10%, var(--color-surface-subtle));
}

.scorecard-table .scorecard-player,
.scorecard-table .scorecard-total {
  font-variant-numeric: tabular-nums;
  font-weight: 700;
}

.scorecard-cell-line {
  display: flex;
  justify-content: space-between;
  gap: var(--space-2);
}

.scorecard-cell-line + .scorecard-cell-line {
  margin-top: var(--space-1);
}

.scorecard-cell-line > span {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.scorecard-back-link {
  justify-self: start;
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  clip-path: inset(50%);
}

@media (max-width: 380px) {
  .round-details > div {
    grid-template-columns: 1fr;
    gap: 0;
  }
}
</style>
