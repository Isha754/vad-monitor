# VAD Alarm Monitor

CS 6041, Track A (build something). Isha Minocha, solo.

A browser tool with a simulated ventricular assist pump and a finite-state alarm monitor
watching it. The monitor is a deterministic finite automaton (DFA) generated from a
consecutive-flow-drop threshold `k`. Users trigger pump events, then step through and replay
the readings to see the active state, the states visited, and the reason an alarm was raised.

Beyond the hand-built monitor, a rule compiler turns any alarm rule written as a regular
expression into a minimal monitor (Thompson NFA, subset construction, Hopcroft minimization) and
checks that it is equivalent to the hand-built machine by product-automaton search. A second rule,
"at least m flow drops in the last w readings", shows how much more state a windowed rule needs.

**Readings, limits and alarm rules are illustrative, not clinical specifications.**

## Run it

Requires Node.js 18 or later.

```bash
npm install
npm run dev      # starts a local server, open the URL it prints (default http://localhost:5173)
npm test         # runs the correctness and invariant test suite
npm run eval     # regenerates eval/results.md (numbers used in the report)
npm run build    # production build into dist/
npm run preview  # serves the production build
```

## Using the tool

**Monitor tab**

- **Header cards:** current flow and pressure against their limits, the monitor state (Normal,
  Counting flow drops, or Alarm, with the reason), and the active alarm rule. The status pill in
  the top bar shows the same status on every tab.
- **Pump:** produces one flow (L/min) and pressure (mmHg) reading per tick, drawn on a strip
  chart. Run or pause it at any time.
- **Simulate an event:** brief flow dip, sustained low flow, suction, or a pressure spike.
  These queue readings that the pump then produces.
- **Readings become events automatically:** suction is `s` (suction), pressure above 120 mmHg is
  `p` (pressure), flow below 3.0 L/min is `d` (flow drop), anything else is `r` (recovery).
- **Alarm rule:** three choices.
  - *In a row:* the slider sets `k`, the number of flow drops in a row that are tolerated.
  - *In a window:* alarm when at least `m` of the last `w` readings are flow drops.
  - *Compiled:* any rule compiled in the Rule compiler tab.
  Changing the rule rebuilds the monitor and re-evaluates every recorded reading.
- **Send an event:** buttons or keys `d`, `r`, `s`, `p`. Sending an event while rewound replaces
  the readings after that point.
- **Replay:** Start, Step back, Play, Step forward, Replay from start, adjustable speed. Click any
  point on the chart to jump to that reading. Arrow keys step, space plays.
- **Why the monitor is in this state:** a plain-language explanation of the current reading. For
  the consecutive rule it also shows the invariant check: the state number against the run of
  drops at the end of the trace.
- **How the monitor decides:** the generated state diagram, the states visited, and the transition
  table, with the current state and the transition just used highlighted. The table's last column
  gives the shortest trace that reaches each state, which is what that state remembers.
- Once raised, the alarm stays on (the alarm state is absorbing). "Reset alarm and start a new
  session" begins a fresh trace.

**Rule compiler tab**

- Write a rule as a pattern: events `d r s p`, any event `.`, sets `[rs]`, grouping `( )`,
  union `|`, repetition `* + ? {n} {n,m}`. The monitor alarms once the trace contains a match,
  so it recognizes `Σ* (rule) Σ*`.
- The four stages are shown with their sizes: syntax tree, Thompson NFA, subset-construction DFA
  (each state's NFA set is listed), and the Hopcroft-minimized monitor (with the merged states).
- **Check against a hand-built monitor:** compares the compiled monitor with the consecutive-drop
  DFA or the window DFA. It reports either equivalence plus a state-for-state mapping, or the
  shortest trace on which the two disagree.
- **Run this rule on the monitor** puts the compiled rule in charge of the live pump.

**Monitor size tab**

- Plots the number of states in the minimal monitor against the window length `w`, for
  "at least `m` flow drops in the last `w` readings" and for "`m` flow drops in a row".
  Every point is computed live: build the window DFA, then minimize it with Hopcroft's algorithm.
- Pick `m` with the slider. Hover a point for its values, or open the table view.
- The page also reports whether every point matches `C(w, m-1) + 1`. That formula is proved
  in the report (Theorem 3) and checked by computation up to `w = 14`.

**Theory tab**

- The formal definition: alphabet with its reading rules, states, start, accepting state, the
  language as a regular expression, transitions, the invariant with its induction proof, the minimality argument, and why the
  alarm state is absorbing (with the Alpern and Schneider reference).
- **Test a symbolic trace:** type a trace like `d d r d d d`; each symbol becomes a matching
  simulated reading and the monitor tab opens at the start of the trace.
- **A language no DFA recognizes:** an interactive pumping-lemma walkthrough (pumping length written `ℓ`, since `p` is the
  pressure event) for
  `L = { dⁿrⁿ : n ≥ 1 }` and a pigeonhole witness on the currently generated DFA. The
  non-regularity claim is about the language `L` only, not about any pump or device behavior;
  `L` is a teaching illustration, not a documented pump failure mode.

## The construction

Alphabet `Σ = {d, r, s, p}`. For threshold `k ≥ 1`:

| | `d` | `r` | `s` | `p` |
|---|---|---|---|---|
| `qi`, `i < k` | `q(i+1)` | `q0` | `A` | `A` |
| `qk` | `A` | `q0` | `A` | `A` |
| `A` | `A` | `A` | `A` | `A` |

Start state `q0`, accepting (alarm) state `A`, `|Q| = k + 2`. The machine recognizes
`Σ* (d^(k+1) | s | p) Σ*`, the set of traces that contain a bad prefix.

**Invariant.** For any trace `w` that has not reached `A`, `δ*(q0, w) = qj` where `j` is the
length of the trailing run of `d`'s in `w`. (Induction on `|w|`: `d` increments the run and the
index together, `r` resets both to 0, and `s`/`p` leave the non-alarm case.)

**Minimality.** For `i < j ≤ k`, the suffix `d^(k+1-j)` sends `qj` to `A` but not `qi`, and `A`
is the only accepting state, so all `k + 2` states are pairwise distinguishable. The tool also
checks this with Moore partition refinement.

## Bounded matching

`L = { dⁿrⁿ : n ≥ 1 }` is non-regular, but bounding `n ≤ N` gives a finite, hence regular,
language. `buildBoundedMatchingDFA(N)` constructs its DFA: states `D0..DN` count leading `d`'s,
`R0..R(N-1)` track the `r`'s still owed, plus a dead state. It has `2N + 2` states and is minimal,
so matching is possible only at a state cost that grows without bound in `N`.

## Rule compiler

| Stage | Function | Notes |
|---|---|---|
| Parse | `parseRegex` (`lib/regex.js`) | recursive descent; `+ ? {n,m}` desugar to cat/alt/star |
| NFA | `thompson` (`lib/automata.js`) | one start, one accept, ε-moves |
| DFA | `subsetConstruction` | complete over Σ, includes the ∅ (dead) set |
| Minimize | `hopcroft` | Hopcroft's partition refinement |
| Name | `canonicalize` | BFS order `q0, q1, …`; absorbing alarm sink named `A` |
| Compare | `equivalent`, `isomorphism` | product BFS, shortest counterexample |

Compiled with `d{k+1} | s | p`, the minimal monitor is isomorphic to the hand-built DFA for every
`k = 1..8`, with identical state names.

## Sliding-window rule

`buildWindowDFA(m, w)` (`lib/window.js`) keeps the last `w - 1` readings as a bit string. Its states
are the bit strings with fewer than `m` drops (the others are unreachable), plus the alarm state `A`:
at most `2^(w-1) + 1` states before minimization (12 for `m = 3, w = 5`). `windowPattern(m, w)` writes the same rule as a
pattern: every tightest factor that starts and ends with a drop, holds `m` drops, and fits in `w`
readings. The compiled pattern and the hand-built DFA are equivalent for all `1 ≤ m ≤ w ≤ 7`.

The minimal monitor has exactly `C(w, m-1) + 1` states. The report proves this: two states are
equivalent exactly when their clipped drop-count profiles agree, and the profiles correspond to
bit strings of length `w - 1` with `m - 1` or `m - 2` drops. `window.proof.test.js` checks the
characterization pair by pair for `w ≤ 9`, and `eval/results.md` checks the count for all 105
cases with `w ≤ 14`. The consecutive rule is the special case `m = w` with `w + 1 = k + 2` states.

## Tests

`src/lib/dfa.test.js` checks, for `k = 1..5`, every trace over `Σ` up to length 7
(21,845 traces per `k`):

- the DFA accepts exactly the traces containing `s`, `p`, or `d^(k+1)` (an independent
  reference definition, not the automaton itself);
- the invariant holds at every step of every non-alarm prefix;
- because length-7 traces cannot contain 8 or 9 drops in a row, a second check runs every trace
  over {d, r} up to length 14 (32,767 traces per `k`) for `k = 1..8`, so the drop-count alarm is
  exercised for every `k`;
- alarm step and reason are reported correctly;
- the DFA is minimal for every `k` from 1 to 8;
- every split allowed by the pumping lemma of `d^ℓ r^ℓ` (pumping length `ℓ` up to 7) pumps out of `L` for `i = 0` and `i = 2`;
- the pigeonhole witness on each generated DFA gives the same verdict to a string in `L` and one
  outside it;
- the reading classifier maps each simulated reading kind to its intended event;
- the bounded-matching DFA for `{ dⁿrⁿ : 1 ≤ n ≤ N }` is correct (exhaustive over {d, r} up to
  length 2N + 2) and minimal with 2N + 2 states for N = 1..10.

`src/lib/automata.test.js` checks:

- the Thompson NFA and subset DFA agree with JavaScript's own regex engine on 13 patterns, for
  every trace up to length 6;
- Hopcroft preserves the language and agrees with Moore refinement on size;
- the equivalence check returns a shortest counterexample;
- the compiled threshold monitor is isomorphic to the hand-built DFA for `k = 1..8`;
- the window DFA matches an independent definition (exhaustive to length 7, `w ≤ 5`), equals the
  compiled window pattern for `w ≤ 7`, and reduces to the threshold DFA when `m = w`.

`src/lib/window.proof.test.js` checks, for every `1 ≤ m ≤ w ≤ 9`, that two window states are
equivalent exactly when their profiles agree and that the minimal monitor has `C(w, m-1) + 1` states.

## Project layout

```
src/
  lib/dfa.js              threshold DFA, run/trace explanation, invariant, minimality, parsing
  lib/regex.js            rule parser
  lib/automata.js         Thompson, subset construction, Hopcroft, equivalence, isomorphism
  lib/window.js           sliding-window rule: hand construction, pattern, reference definition
  lib/monitor.js          rule-independent monitor runner and explanations
  lib/pumping.js          non-regularity helpers for L = { d^n r^n }, bounded matching
  lib/pump.js             simulated readings, limits, reading-to-event classifier, scenarios
  lib/*.test.js           test suites (Vitest)
  lib/window.proof.test.js  exact minimal size of the window monitor (report, Theorem 3)
  components/StateDiagram.jsx    threshold-monitor diagram with active state and taken edge
  components/GenericDiagram.jsx  layered diagram for any monitor
  components/TransitionTable.jsx transition table with highlighting
  components/PumpChart.jsx       flow and pressure strip chart
  components/CompilerTab.jsx     rule compiler, stages, equivalence check
  components/SizeChart.jsx       minimal monitor size vs. window length
  components/TheoryTab.jsx       formal definition and symbolic trace input
  components/BoundaryPanel.jsx   pumping lemma and pigeonhole demonstrations
  App.jsx                 pump simulation loop, monitor state, replay, keyboard shortcuts
  styles.css
scripts/eval.js           evaluation tables for the report (npm run eval)
eval/results.md           latest evaluation output
```

## References

1. B. Alpern and F. B. Schneider, "Recognizing Safety and Liveness," *Distributed Computing*
   2(3):117–126, 1987. DOI: 10.1007/BF01782772.
2. A. Bauer, M. Leucker, and C. Schallhart, "Runtime Verification for LTL and TLTL," *ACM TOSEM*
   20(4), 2011. DOI: 10.1145/2000799.2000800.
3. Z. Jiang, M. Pajic, S. Moarref, R. Alur, and R. Mangharam, "Modeling and Verification of a
   Dual Chamber Implantable Pacemaker," TACAS 2012, LNCS 7214, pp. 188–203.
