# Disc Wolf Requirements

## 1. Product Summary

Disc Wolf is a mobile-first, single-page disc golf scorecard application for the
Wolf match format.

- **Primary user:** 4-player group
- **Round length:** 18 holes
- **Platform:** Modern desktop and mobile browsers
- **Framework:** Vue 3, TypeScript, Vite, Pinia, and Vue Router
- **Session access:** User-entered text ID, local to the browser
- **Persistence:** Pinia state backed by browser local storage
- **Default scope:** Gross-scoring rounds with one fixed ruleset per round

Tagline: **A little friendly competition.**

## 2. Goals and Non-Goals

### Goals

1. Create a repeatable four-player round.
2. Configure the point rules once and apply them consistently.
3. Track Wolf rotation, hole choices, gross scores, hole points, and running
   totals.
4. Let a player correct an earlier hole and recalculate every affected result.
5. Save rounds locally and reopen them with their session IDs after refreshing
   or closing the browser.
6. Produce a complete and readable 18-hole scorecard.

### Non-Goals for the Initial Release

- Accounting for handicaps or net scores
- Courses, tee boxes, hole pars, distances, or GPS
- Automatic score submission
- Teams that persist beyond a single hole
- Arbitrary round lengths or more than four players

Handicap/net scoring may be implemented in a later phase, but must not change
the gross-scoring behavior described here.

User accounts, logins, networked multiplayer, cross-device synchronization,
and server-side round storage are out of scope for all releases envisioned by
this document.

## 3. Technical Requirements

- Use Vue 3 with the Composition API and `<script setup lang="ts">`.
- Use Pinia for application state.
- Use Vue Router for named application views.
- Use strict TypeScript types; avoid `any`.
- Keep scoring and recalculation logic in testable store actions or
  domain/composable modules, not in Vue templates.
- Store only serializable JSON data in Pinia and local storage.
- Use the entered session ID to identify a round in Pinia and its persisted
  local data.
- Support browser viewport widths down to 320 px.
- Do not require an API or backend.
- Use semantic HTML, keyboard-operable controls, visible focus states, and
  accessible form labels.

### Suggested Structure

```text
src/
  components/
  composables/
  domain/
  router/
  stores/
  types/
  views/
```

Scoring rules and data types should live outside presentation components so
that scores can be recalculated consistently and tested independently.

## 4. Visual Requirements

Use a mobile-first scorecard layout with a dark mode and a light mode.

### Dark Palette

| Role | Hex |
| --- | --- |
| Background | `#141B4D` |
| Text | `#FFFAF2` |
| Primary accent | `#00B5AD` |
| Secondary accent | `#FF7A2F` |
| Highlight accent | `#FF2D95` |

### Light Palette

| Role | Hex |
| --- | --- |
| Background | `#FFFAF2` |
| Text | `#000000` |
| Primary accent | `#5CE1E6` |
| Secondary accent | `#FF6F61` |
| Highlight accent | `#C3A6FF` |

- Use high-contrast, non-color-only indicators for winners, ties, active holes,
  and validation errors.
- Keep the primary score entry action reachable near the current hole.
- Use a scrollable, tabular scorecard rather than shrinking text below the
  minimum usable size.
- Preserve a fixed first column for player names and a fixed row/header area
  where practical.
- Follow `prefers-color-scheme` at first launch and allow an explicit theme
  override.

## 5. Navigation

The application should provide:

1. **Landing:** enter a session ID to create or reopen a round.
2. **Round setup:** enter players and rules.
3. **Play:** record the current hole and running totals.
4. **Scorecard:** review all 18 holes.
5. **Settings:** theme controls.

Routes should include stable names rather than relying on URL text.

### Session Entry

- The landing page begins with a labeled text field for the session ID and a
  submit action. No login is required.
- Require a nonempty ID after trimming leading and trailing whitespace. Use the
  trimmed string as the ID and compare IDs case-sensitively.
- An ID identifies one locally saved round. If it exists, restore that round;
  otherwise, create a new round and open setup. Never overwrite an existing
  round when its ID is submitted.
- Reopening an unfinished setup returns to setup. Reopening an in-progress round
  returns to its last active hole, including any saved draft. Reopening a
  completed round opens its scorecard.
- The ID is a local lookup key, not a password or access control. Explain that
  it only works in the same browser and browser profile while its local data
  remains available; it cannot recover a round on another device or after
  browser data is cleared.
- Returning to the landing page must not delete the current round.

## 6. Domain Model

The implementation should use types equivalent to the following concepts.

### Player

```ts
interface Player {
  id: string
  name: string
  startingTeeOrder: number // 1 through 4
}
```

### Round Rules

```ts
interface RoundRules {
  wolfTeePosition: 'first' | 'last'
  scoringMode: 'gross'
  partnerWinPoints: number
  partnerLossPoints: number
  soloWinPoints: number
  soloLossPoints: number
  blindWinPoints: number
  blindLossPoints: number
  tieRule: 'no-points' | 'carry'
  pointCashValue: number | null
  maxCarryover: number | null
}
```

The partner-choice timing is derived from `wolfTeePosition`: a Wolf teeing
first chooses before the remaining players tee; a Wolf teeing last chooses
after the first three players tee. The UI should expose only the tee-position
setting. A Blind call must always be made before any player tees off.

### Hole

```ts
interface Hole {
  holeNumber: number // 1 through 18
  wolfPlayerId: string
  choice: 'partner' | 'solo' | 'blind' | null
  partnerPlayerId: string | null
  grossScores: Record<string, number> // player ID -> gross strokes
  status: 'pending' | 'complete'
  outcome: HoleOutcome | null
}

interface HoleOutcome {
  winningSide: 'wolf-team' | 'opponents' | 'wolf' | 'tie'
  carryoverPoints: number
  pointsAwarded: Record<string, number>
  isCarryoverApplied: boolean
}
```

### Round

```ts
interface Round {
  id: string // user-entered session ID
  name: string
  players: Player[]
  rules: RoundRules
  holes: Hole[]
  status: 'setup' | 'in-progress' | 'complete'
  createdAt: string
  updatedAt: string
  activeHoleNumber: number
}
```

## 7. Round Setup

### 7.1 Players

- Accept exactly four unique, named players.
- Trim surrounding whitespace before validation.
- Reject empty names and names that match another name without regard to case.
- Preserve the entered player order as the starting tee order.
- Assign stable IDs that do not change if names are edited later.

### 7.2 Rules

Before starting, the user must set:

- Wolf tees first or Wolf tees last.
- Point values for:
  - Partnered win
  - Partnered loss
  - Solo win
  - Solo loss
  - Blind win
  - Blind loss
- Tie behavior: no points or carry points over.
- Optional cash value per point.
- Optional carryover cap.

Point values must be integers greater than or equal to zero. The cash value,
when entered, must be greater than or equal to zero.

The setup view must show a rules summary and require explicit confirmation
before a round starts. Rules are immutable after `status = 'in-progress'`.

### 7.3 Gross Scoring

Gross scoring is fixed for the initial release.

- Handicap controls must not be displayed.
- Each score is a positive integer representing strokes.
- The app must compare displayed gross strokes directly.
- A score of `0` is invalid.
- An upper limit may be imposed in validation, but it must be communicated in
  the UI.

## 8. Wolf Rotation

- Hole 1 Wolf is the player in starting tee position 1.
- Each hole advances to the next player in the starting tee order.
- On hole 5, the rotation returns to the first player.
- Continue the same rotation through hole 18.
- Show the current Wolf and the next Wolf on the play view.

Examples:

| Hole | Wolf with starting order A, B, C, D |
| --- | --- |
| 1 | A |
| 2 | B |
| 3 | C |
| 4 | D |
| 5 | A |
| 18 | C |

## 9. Hole Entry

For every hole:

1. Show the hole number and Wolf.
2. Show the configured Wolf tee position.
3. Enter gross score for all four players.
4. Record one of:
   - one partner,
   - Solo,
   - Blind.
5. Confirm the hole.

### Partner Choice

- If Wolf tees first, Wolf must choose partner or Solo/Blind immediately after
  the Wolf tees off and before the other players tee off.
- If Wolf tees last, Wolf must choose partner or Solo/Blind after the first three
  players tee off and before the Wolf tees off.
- Blind must be chosen before all four gross scores are entered and before any
  player tees off.
- A player cannot partner with themselves.
- Solo and Blind are mutually exclusive with partner selection.
- The app must display an unresolved choice as pending.

### Required Confirmation

A hole can only be finalized after:

- all four gross scores are entered,
- a partner, Solo, or Blind choice is selected,
- all scores are valid positive integers,
- and the user confirms the hole.

Scores may be saved as draft entries without finalizing the hole. Finalization
must use explicit confirmation.

## 10. Scoring Rules

### 10.1 Partnered Hole

The Wolf and partner form the Wolf team. The other two players form the
opposing team.

- Wolf-team score = Wolf gross score + partner gross score.
- Opponent score = sum of both opponent gross scores.
- Lower sum wins.
- Equal sums are a tie.

Award partner win/loss points to each individual as follows:

- Wolf-team win: award `partnerWinPoints` to both team players.
- Wolf-team loss: award `partnerLossPoints` to both opponent players.

### 10.2 Solo Hole

- Compare the Wolf's gross score against the lowest gross score among the three
  opponents.
- Lower score wins.
- Equal score is a tie.
- If the Wolf wins, award `soloWinPoints` to the Wolf.
- If the Wolf loses, award `soloLossPoints` to each of the three opponents.

### 10.3 Blind Hole

Blind is an individual Wolf call made before any tee shot.

- Compare the Wolf's gross score against the lowest gross score among the three
  opponents.
- Lower score wins.
- Equal score is a tie.
- If the Wolf wins, award `blindWinPoints` to the Wolf.
- If the Wolf loses, award `blindLossPoints` to each of the three opponents.

### 10.4 Point Totals

- Hole points are awarded per player.
- An opponent loss in Solo or Blind gives one copy of the loss points to each
  of the three opponents.
- Running totals sum only finalized holes.
- A user sees each player's running total after every finalized hole.
- Draft entries do not affect points or totals.

### 10.5 Tie Rule

**No points:**

- A tied hole awards 0 points.
- No carryover is recorded.

**Carry points:**

- A tied hole carries the configured stake for the next hole.
- The carryover stake starts at 0.
- On a tie, add the result-specific base stake to the carryover:
  - Partner: `partnerWinPoints`
  - Solo: `soloWinPoints`
  - Blind: `blindWinPoints`
- If `maxCarryover` is set, the carryover never exceeds that value.
- On the next non-tied hole, award the normal win/loss points plus the
  carryover to the normal winning side.
- For a partnered hole, add the carryover to each winning team player's
  award.
- For a Solo or Blind hole, add the carryover to the Wolf when the Wolf wins.
  When the Wolf loses, add the carryover once to each of the three opponents'
  loss award.
- Base win/loss point values and the carryover remain separate values in the
  persisted outcome, even though they are displayed together in the scorecard.
- If a tie remains unresolved after hole 18, display the carryover clearly in
  the final scorecard but do not award it to any player.

## 11. Editing and Recalculation

- A complete round may return to any hole.
- If an edit makes a round incomplete, disable scorecard deletion until the
  round is complete again.
- Editing a gross score or choice creates or updates a draft.
- Reconfirming the hole recalculates that hole and every later hole.
- Recalculation must regenerate all outcomes and running totals from hole 1
  through hole 18.
- The recalculated order must be deterministic and independent of UI interaction
  order.
- A hole is not complete until its recalculated result is shown.
- Carryover recalculation must use the edited hole and all later holes.

## 12. Scorecard

The full scorecard must show:

- hole number,
- Wolf,
- partner, Solo, or Blind,
- gross score for each player,
- winning side or tie,
- carryover,
- points awarded for the hole,
- running total for each player.

If `pointCashValue` is set, display each player's settled net result as:

```text
finalPointTotal * pointCashValue
```

Format currency according to the browser locale and clearly indicate that it
is a settlement projection.

The app must identify gross scores consistently throughout setup and play.

## 13. Persistence

Use Pinia for active session state and persist round data in browser
`localStorage` under a versioned key such as:

```text
disc-wolf.rounds.v1
```

- Index saved rounds by the exact trimmed session ID, using a safe representation
  for arbitrary text keys. IDs must not collide with storage metadata or object
  prototype properties.
- Persist a new session when it is created, and save setup, draft scores,
  choices, active hole, and other round changes as they occur.
- Debounce only nonessential UI updates, never the persisted round state.
- On session lookup, validate stored data before restoring it into Pinia.
- If stored data is invalid or incompatible, preserve it under a backup key and
  show a recoverable error; do not treat an invalid existing session as a new
  round or overwrite it.
- If saving fails, show an actionable error rather than claiming the round is
  saved.
- After a reload or reopening the app, show the landing page. Entering the same
  session ID restores:
  - all players,
  - rules,
  - hole choices,
  - gross scores, including drafts,
  - points,
  - status,
  - active hole.
- Offer scorecard deletion only when the round is complete, and require
  confirmation. Deletion removes that session's persisted data and active
  Pinia state without affecting other sessions, then returns to the landing
  page. Canceling leaves the round unchanged.
- Do not offer bulk deletion or another in-app action that deletes an
  incomplete round. Once a completed session is deleted, its ID may be used
  for a new round.
- No sensitive or account data is stored.

## 14. States and Empty Views

The application must handle:

- empty or invalid session ID,
- new session ID,
- saved session ID,
- setup incomplete,
- setup ready,
- round in progress,
- selected hole complete,
- selected hole draft,
- round complete,
- invalid local storage,
- local storage write failure,
- missing active round.

Buttons must be disabled or hidden when their actions are invalid. Validation
errors must remain visible until corrected.

## 15. Responsive and Accessibility Requirements

- All primary interactions work with touch and keyboard.
- Form controls have associated labels.
- Errors are announced through `role="alert"` or an equivalent live region.
- Focus moves to the first invalid field after setup submission fails.
- Winner, tie, and team labels are also conveyed by text, not only color.
- Dialogs use accessible focus trapping and restore focus after closing.
- Tables use semantic table markup or an equivalent accessible grid pattern.
- Respect `prefers-reduced-motion`.

## 16. Acceptance Criteria

1. A round can be created with exactly four unique named players.
2. A player cannot start a round with invalid setup fields.
3. The round shows the correct Wolf on every hole.
4. The app prevents hole finalization without scores and a choice.
5. Partner, Solo, and Blind outcomes use the correct gross score comparisons.
6. Partnered wins award the configured points to both Wolf-team players.
7. Partnered losses award the configured points to both opponents.
8. Solo and Blind wins award the configured points only to the Wolf.
9. Solo and Blind losses award the configured points to all three opponents.
10. A tie awards no points under the no-points rule.
11. A tie carryover is visible and applied to the next resolved hole.
12. Editing hole 3 recalculates holes 3 through 18, including carryover.
13. After refresh or reopening, entering the same session ID restores a saved
    in-progress round at its active hole, including draft entries.
14. Hole 18 marks the round complete only after its hole is finalized.
15. The scorecard shows all required round details and running totals.
16. The app remains usable at a 320 px viewport width.
17. A new valid session ID opens setup; an existing ID opens its saved round
    without overwriting it.
18. A complete round can be reopened by session ID and offers a confirmed
    deletion action. Setup and in-progress rounds do not offer deletion.
19. Deleting a complete round removes only that session; its ID can then
    start a new round.
20. The landing page explains that session IDs work only with local browser
    data and do not provide authentication or cross-device recovery.

## 17. Test Requirements

Implement automated tests for:

- validation of player names and setup rules,
- Wolf rotation for every hole,
- partner, Solo, and Blind score comparisons,
- win and loss point awards,
- tied-hole behavior,
- carryover behavior and carryover caps,
- carryover recalculation after editing an earlier hole,
- gross score validation,
- draft versus complete hole state,
- round completion on hole 18,
- session ID validation, exact lookup, and isolation between sessions,
- new session creation and existing setup, in-progress, and complete session
  restoration, including drafts and the active hole,
- completed-only deletion, cancellation, isolation from other sessions, and
  reuse of a deleted ID,
- invalid stored round data and storage write failures.

The final implementation should define pure functions for scoring and
recalculation and test those functions separately from Vue components.
