import { describe, it, expect } from 'vitest';
import {
  ALPHABET, ALARM, MAX_K, buildDFA, run, accepts, inAlarmLanguage,
  minimalStateCount, distinguishingSuffix, parseTrace, counterIndex,
} from './dfa.js';
import {
  inMatchingLanguage, pumpingSplit, pump, pigeonholeWitness,
} from './pumping.js';

// Every possible trace up to length n.
function* words(n) {
  let layer = [''];
  yield '';
  for (let len = 1; len <= n; len++) {
    const next = [];
    for (const w of layer) for (const a of ALPHABET) next.push(w + a);
    for (const w of next) yield w;
    layer = next;
  }
}

function trailingDrops(w) {
  let n = 0;
  for (let i = w.length - 1; i >= 0 && w[i] === 'd'; i--) n++;
  return n;
}

const KS = [1, 2, 3, 4, 5];
const MAXLEN = 7;

describe('construction', () => {
  it('has k + 2 states and a total transition function', () => {
    for (let k = 1; k <= MAX_K; k++) {
      const dfa = buildDFA(k);
      expect(dfa.states).toHaveLength(k + 2);
      for (const q of dfa.states) {
        for (const a of ALPHABET) expect(dfa.states).toContain(dfa.delta[q][a]);
      }
    }
  });

  it('rejects invalid thresholds', () => {
    expect(() => buildDFA(0)).toThrow();
    expect(() => buildDFA(1.5)).toThrow();
  });

  it('alarm state is absorbing', () => {
    const dfa = buildDFA(3);
    for (const a of ALPHABET) expect(dfa.delta[ALARM][a]).toBe(ALARM);
  });
});

describe('language correctness (exhaustive up to length 7)', () => {
  it('accepts exactly traces containing s, p, or d^(k+1)', () => {
    for (const k of KS) {
      const dfa = buildDFA(k);
      for (const w of words(MAXLEN)) {
        expect(accepts(dfa, w), `k=${k} w=${w}`).toBe(inAlarmLanguage(k, w));
      }
    }
  });
});

describe('long runs of drops (length-7 traces cannot reach d^8 or d^9)', () => {
  // Only d and r here so we can test long runs of drops for every k up to 8.
  function* drWords(n) {
    let layer = [''];
    yield '';
    for (let len = 1; len <= n; len++) {
      const next = [];
      for (const w of layer) for (const a of 'dr') next.push(w + a);
      for (const w of next) yield w;
      layer = next;
    }
  }

  it('matches the alarm language and keeps the invariant on every {d, r} trace up to length 14', () => {
    for (let k = 1; k <= MAX_K; k++) {
      const dfa = buildDFA(k);
      let dropAlarms = 0;
      for (const w of drWords(14)) {
        const res = run(dfa, w);
        const want = inAlarmLanguage(k, w);
        if (res.alarm !== want) throw new Error(`k=${k} w=${w}`);
        if (want) dropAlarms++;
        if (!res.alarm && counterIndex(res.final) !== trailingDrops(w)) throw new Error(`invariant k=${k} w=${w}`);
      }
      expect(dropAlarms, `k=${k} exercises the drop alarm`).toBeGreaterThan(0);
    }
  });
});

describe('invariant', () => {
  it('before alarm, state index equals trailing run of drops', () => {
    for (const k of KS) {
      const dfa = buildDFA(k);
      for (const w of words(MAXLEN)) {
        const res = run(dfa, w);
        if (!res.alarm) {
          expect(counterIndex(res.final), `k=${k} w=${w}`).toBe(trailingDrops(w));
        }
        for (const s of res.steps) expect(s.invariantHolds).toBe(true);
      }
    }
  });

  it('records the step and reason of the first alarm', () => {
    const dfa = buildDFA(2);
    const a = run(dfa, 'ddrddd');
    expect(a.alarmAt).toBe(5);
    expect(a.reason).toMatch(/3 flow drops in a row/);
    const b = run(dfa, 'dsd');
    expect(b.alarmAt).toBe(1);
    expect(b.reason).toMatch(/Suction/);
    const c = run(dfa, 'rp');
    expect(c.reason).toMatch(/pressure/i);
  });
});

describe('minimality', () => {
  it('Moore refinement finds no mergeable states', () => {
    for (let k = 1; k <= MAX_K; k++) {
      expect(minimalStateCount(buildDFA(k))).toBe(k + 2);
    }
  });

  it('distinguishing suffix separates every pair of counting states', () => {
    for (const k of KS) {
      const dfa = buildDFA(k);
      for (let i = 0; i <= k; i++) {
        for (let j = i + 1; j <= k; j++) {
          const sfx = distinguishingSuffix(dfa, i, j);
          const fromI = run({ ...dfa, start: `q${i}` }, sfx).final;
          const fromJ = run({ ...dfa, start: `q${j}` }, sfx).final;
          expect(fromI === ALARM).not.toBe(fromJ === ALARM);
        }
      }
    }
  });
});

describe('trace parsing', () => {
  it('accepts separators and case', () => {
    expect(parseTrace('D, d r  S')).toEqual({ ok: true, word: 'ddrs' });
  });
  it('reports unknown events', () => {
    expect(parseTrace('dxr').ok).toBe(false);
  });
});

describe('non-regular boundary L = { d^n r^n : n >= 1 }', () => {
  it('membership', () => {
    expect(inMatchingLanguage('dr')).toBe(true);
    expect(inMatchingLanguage('dddrrr')).toBe(true);
    expect(inMatchingLanguage('')).toBe(false);
    expect(inMatchingLanguage('ddr')).toBe(false);
    expect(inMatchingLanguage('drdr')).toBe(false);
  });

  it('every legal split of d^p r^p pumps out of L', () => {
    for (let p = 1; p <= 7; p++) {
      for (let a = 0; a < p; a++) {
        for (let b = 1; a + b <= p; b++) {
          const split = pumpingSplit(p, a, b);
          expect(inMatchingLanguage(split.s)).toBe(true);
          expect(inMatchingLanguage(pump(split, 0))).toBe(false);
          expect(inMatchingLanguage(pump(split, 2))).toBe(false);
        }
      }
    }
  });

  it('pigeonhole witness on the generated DFA', () => {
    for (let k = 1; k <= MAX_K; k++) {
      const dfa = buildDFA(k);
      const { i, j } = pigeonholeWitness(dfa);
      expect(i).toBeLessThan(j);
      const r = 'r'.repeat(Math.max(i, 1));
      const n = Math.max(i, 1);
      // d^i and d^j end in the same state, so anything after gets the same answer
      expect(accepts(dfa, 'd'.repeat(i) + r)).toBe(accepts(dfa, 'd'.repeat(j) + r));
      // but only d^i r^i is in L (when i >= 1)
      if (i >= 1) {
        expect(inMatchingLanguage('d'.repeat(i) + 'r'.repeat(n))).toBe(true);
        expect(inMatchingLanguage('d'.repeat(j) + 'r'.repeat(n))).toBe(false);
      }
    }
  });
});

import { classify, makeReading, LIMITS } from './pump.js';

describe('pump readings', () => {
  it('classifies by suction, then pressure, then flow', () => {
    expect(classify({ flow: 5, pressure: 80 })).toBe('r');
    expect(classify({ flow: LIMITS.lowFlow - 0.1, pressure: 80 })).toBe('d');
    expect(classify({ flow: 1, pressure: 150 })).toBe('p');
    expect(classify({ flow: 1, pressure: 150, suction: true })).toBe('s');
  });

  it('each generated kind produces its intended event at the extremes of its range', () => {
    for (const rand of [() => 0, () => 0.999]) {
      expect(makeReading('normal', rand).event).toBe('r');
      expect(makeReading('low', rand).event).toBe('d');
      expect(makeReading('suction', rand).event).toBe('s');
      expect(makeReading('pressure', rand).event).toBe('p');
    }
  });
});

import { buildBoundedMatchingDFA, acceptsWord, inBoundedMatching } from './pumping.js';

describe('bounded matching L_N = { d^n r^n : 1 <= n <= N }', () => {
  function* drWords(n) {
    let layer = [''];
    yield '';
    for (let len = 1; len <= n; len++) {
      const next = [];
      for (const w of layer) for (const a of 'dr') next.push(w + a);
      for (const w of next) yield w;
      layer = next;
    }
  }

  it('recognizes exactly L_N (exhaustive over {d, r} up to length 2N + 2)', () => {
    for (let N = 1; N <= 6; N++) {
      const dfa = buildBoundedMatchingDFA(N);
      for (const w of drWords(2 * N + 2)) {
        expect(acceptsWord(dfa, w), `N=${N} w=${w}`).toBe(inBoundedMatching(N, w));
      }
    }
  });

  it('is minimal with 2N + 2 states', () => {
    for (let N = 1; N <= 10; N++) {
      const dfa = buildBoundedMatchingDFA(N);
      expect(dfa.states).toHaveLength(2 * N + 2);
      expect(minimalStateCount(dfa)).toBe(2 * N + 2);
    }
  });
});
