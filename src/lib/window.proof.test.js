import { describe, it, expect } from 'vitest';
import { buildWindowDFA } from './window.js';
import { equivalent, minimize } from './automata.js';

// Checks the window theorem from the report (Section 5): two states are
// equivalent exactly when their profiles match, and the minimal DFA has
// C(w, m-1) + 1 states. Tested for every w up to 9.

const ones = (s) => [...s].filter((c) => c === '1').length;
const binom = (n, k) => {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
};

// Profile at time t = drops in the newest w-t stored readings, but at least m-1-t.
// State names look like "w0101" (bits are oldest first).
function profile(state, m, w) {
  const bits = state.slice(1);
  const p = [];
  for (let t = 1; t <= w - 1; t++) p.push(Math.max(ones(bits.slice(t - 1)), m - 1 - t));
  return p.join(',');
}

describe('window rule: exact minimal size', () => {
  it('states are equivalent iff their profiles agree, for all 1 <= m <= w <= 9', () => {
    for (let w = 1; w <= 9; w++) {
      for (let m = 1; m <= w; m++) {
        const dfa = buildWindowDFA(m, w);
        const live = dfa.states.filter((q) => q !== 'A');
        for (let i = 0; i < live.length; i++) {
          for (let j = i + 1; j < live.length; j++) {
            const eq = equivalent({ ...dfa, start: live[i] }, { ...dfa, start: live[j] }) === null;
            const same = profile(live[i], m, w) === profile(live[j], m, w);
            expect(eq, `m=${m} w=${w} ${live[i]} ${live[j]}`).toBe(same);
          }
        }
        expect(new Set(live.map((q) => profile(q, m, w))).size).toBe(binom(w, m - 1));
        expect(minimize(dfa).states.length).toBe(binom(w, m - 1) + 1);
      }
    }
  });
});
