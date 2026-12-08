# Evaluation results

Generated 2026-12-03T22:03:13.737Z on Node v22.23.5.

## Threshold monitor: size, minimality, exhaustive checks

Every trace over {d, r, s, p} up to length 7 was run for each k.
Language check compares the DFA against the independent definition
"contains s, p, or d^(k+1)". Invariant check compares the state index with the
trailing run of d's after every prefix that has not alarmed.

| k | states | minimal states | traces | prefixes checked | language mismatches | invariant violations |
|---|---|---|---|---|---|---|
| 1 | 3 | 3 | 21845 | 39659 | 0 | 0 |
| 2 | 4 | 4 | 21845 | 42524 | 0 | 0 |
| 3 | 5 | 5 | 21845 | 43227 | 0 | 0 |
| 4 | 6 | 6 | 21845 | 43391 | 0 | 0 |
| 5 | 7 | 7 | 21845 | 43427 | 0 | 0 |
| 6 | 8 | 8 | 21845 | 43434 | 0 | 0 |
| 7 | 9 | 9 | 21845 | 43435 | 0 | 0 |
| 8 | 10 | 10 | 21845 | 43435 | 0 | 0 |

## Long runs of drops

Traces of length 7 cannot contain 8 or 9 drops in a row, so for k = 7 and 8 the length-7 check
never reaches the drop-count alarm. This check runs every trace over {d, r} up to length 14.

| k | traces | traces alarming by drops | language mismatches | invariant violations |
|---|---|---|---|---|
| 1 | 32767 | 30185 | 0 | 0 |
| 2 | 32767 | 20128 | 0 | 0 |
| 3 | 32767 | 10593 | 0 | 0 |
| 4 | 32767 | 5040 | 0 | 0 |
| 5 | 32767 | 2298 | 0 | 0 |
| 6 | 32767 | 1024 | 0 | 0 |
| 7 | 32767 | 448 | 0 | 0 |
| 8 | 32767 | 192 | 0 | 0 |

## Per-event cost

A fixed 2,000,000-event pseudo-random trace (seed 42), one transition per event.
The monitor restarts in q0 whenever it reaches A so every event exercises a live state.
Times are wall-clock on this machine, median of 5 runs, and vary by hardware.

| k | alarms raised | median time (ms) | ns per event |
|---|---|---|---|
| 1 | 403,588 | 65.8 | 32.9 |
| 3 | 93,633 | 50.6 | 25.3 |
| 8 | 6,686 | 51.9 | 26.0 |

## Bounded matching: L_N = { d^n r^n : 1 <= n <= N }

L_N is finite and therefore regular. Its minimal DFA grows linearly in N, so no
single finite machine covers every N, consistent with L = { d^n r^n : n >= 1 } being non-regular.

| N | states | minimal states |
|---|---|---|
| 1 | 4 | 4 |
| 2 | 6 | 6 |
| 4 | 10 | 10 |
| 8 | 18 | 18 |
| 16 | 34 | 34 |
| 32 | 66 | 66 |

## Pumping lemma check

For p = 1..12, all 364 legal splits of s = d^p r^p were pumped with i = 0 and i = 2.
Splits whose pumped strings stayed in L: 0.

## Rule compiler: compiled monitors vs hand-built

Each rule is compiled as Σ* (rule) Σ* through Thompson NFA, subset construction and
Hopcroft minimization, then compared with the hand-built DFA by product-automaton search.
"Isomorphic" means a state-for-state match exists between the two minimal machines.

| rule | pattern | NFA states | subset DFA states | minimal states | hand-built states | equivalent | isomorphic |
|---|---|---|---|---|---|---|---|
| consecutive, k = 1 | `d{2} \| s \| p` | 18 | 11 | 3 | 3 | yes | yes |
| consecutive, k = 2 | `d{3} \| s \| p` | 20 | 13 | 4 | 4 | yes | yes |
| consecutive, k = 3 | `d{4} \| s \| p` | 22 | 15 | 5 | 5 | yes | yes |
| consecutive, k = 4 | `d{5} \| s \| p` | 24 | 17 | 6 | 6 | yes | yes |
| consecutive, k = 5 | `d{6} \| s \| p` | 26 | 19 | 7 | 7 | yes | yes |
| consecutive, k = 6 | `d{7} \| s \| p` | 28 | 21 | 8 | 8 | yes | yes |
| consecutive, k = 7 | `d{8} \| s \| p` | 30 | 23 | 9 | 9 | yes | yes |
| consecutive, k = 8 | `d{9} \| s \| p` | 32 | 25 | 10 | 10 | yes | yes |
| window, m = 2, w = 3 | `dd \| d.d \| s \| p` | 24 | 20 | 4 | 4 | yes | yes |
| window, m = 2, w = 5 | 6 alternatives | 42 | 58 | 6 | 6 | yes | yes |
| window, m = 3, w = 5 | 8 alternatives | 66 | 65 | 11 | 12 | yes | yes |
| window, m = 3, w = 6 | 12 alternatives | 114 | 122 | 16 | 17 | yes | yes |
| window, m = 4, w = 7 | 22 alternatives | 264 | 231 | 36 | 43 | yes | yes |

## Sliding-window rule: minimal monitor size

Rule: alarm when at least m of the last w readings are flow drops (suction and pressure
alarm immediately). Entry = number of states in the minimal DFA, computed by building the
window DFA (bit strings of the last w - 1 readings with fewer than m drops, plus A) and
minimizing it with Hopcroft's algorithm.
The consecutive-drop rule needs only k + 2 states; it is the case m = w (k = w - 1).

| w \ m | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 2 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 2 | 2 | 3 |  |  |  |  |  |  |  |  |  |  |  |  |
| 3 | 2 | 4 | 4 |  |  |  |  |  |  |  |  |  |  |  |
| 4 | 2 | 5 | 7 | 5 |  |  |  |  |  |  |  |  |  |  |
| 5 | 2 | 6 | 11 | 11 | 6 |  |  |  |  |  |  |  |  |  |
| 6 | 2 | 7 | 16 | 21 | 16 | 7 |  |  |  |  |  |  |  |  |
| 7 | 2 | 8 | 22 | 36 | 36 | 22 | 8 |  |  |  |  |  |  |  |
| 8 | 2 | 9 | 29 | 57 | 71 | 57 | 29 | 9 |  |  |  |  |  |  |
| 9 | 2 | 10 | 37 | 85 | 127 | 127 | 85 | 37 | 10 |  |  |  |  |  |
| 10 | 2 | 11 | 46 | 121 | 211 | 253 | 211 | 121 | 46 | 11 |  |  |  |  |
| 11 | 2 | 12 | 56 | 166 | 331 | 463 | 463 | 331 | 166 | 56 | 12 |  |  |  |
| 12 | 2 | 13 | 67 | 221 | 496 | 793 | 925 | 793 | 496 | 221 | 67 | 13 |  |  |
| 13 | 2 | 14 | 79 | 287 | 716 | 1288 | 1717 | 1717 | 1288 | 716 | 287 | 79 | 14 |  |
| 14 | 2 | 15 | 92 | 365 | 1002 | 2003 | 3004 | 3433 | 3004 | 2003 | 1002 | 365 | 92 | 15 |

Observed pattern: every entry equals C(w, m-1) + 1 (105 of 105 cells checked).
This is a computed observation for w <= 14, not a proof. At m = w/2 it grows like 2^w / sqrt(w).

