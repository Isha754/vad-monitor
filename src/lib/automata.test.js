import { describe, it, expect } from 'vitest';
import { parseRegex, RegexError } from './regex.js';
import {
  thompson, nfaAccepts, subsetConstruction, hopcroft, canonicalize, equivalent, isomorphism,
  acceptsDFA, compileMonitor, minimize,
} from './automata.js';
import { buildDFA, inAlarmLanguage, minimalStateCount, MAX_K } from './dfa.js';
import { buildWindowDFA, windowPattern, inWindowLanguage } from './window.js';

const SIGMA = ['d', 'r', 's', 'p'];
function* words(n, alphabet = SIGMA) {
  let layer = [''];
  yield '';
  for (let len = 1; len <= n; len++) {
    const next = [];
    for (const w of layer) for (const a of alphabet) next.push(w + a);
    for (const w of next) yield w;
    layer = next;
  }
}

// Use JavaScript's built-in regex as the answer key for the NFA and DFA.
function jsRegex(pattern) {
  const src = pattern.replace(/\s+/g, '').replace(/\(/g, '(?:').replace(/Σ/g, '.').replace(/ε/g, '(?:)');
  return new RegExp(`^(?:${src})$`);
}

const PATTERNS = [
  'd', 'dr', 'd|r', 'd*', '(dr)*', 'd+r?', '[rs]d{2}', 'd{1,3}p', '(d|r)*s', '.d.', 'ε', 'd{2,}', '(d*r)*p?',
];

describe('regex parser', () => {
  it('rejects bad input with a position', () => {
    for (const bad of ['', 'd(', 'x', 'd{3,1}', '[]', 'd)', 'd{30}']) {
      expect(() => parseRegex(bad), bad).toThrow(RegexError);
    }
  });
});

describe('Thompson NFA and subset construction agree with a reference matcher', () => {
  it('on every word up to length 6', () => {
    for (const pat of PATTERNS) {
      const ref = jsRegex(pat);
      const nfa = thompson(parseRegex(pat));
      const dfa = subsetConstruction(nfa);
      for (const w of words(6)) {
        const want = ref.test(w);
        expect(nfaAccepts(nfa, w), `NFA ${pat} on "${w}"`).toBe(want);
        expect(acceptsDFA(dfa, w), `DFA ${pat} on "${w}"`).toBe(want);
      }
    }
  });
});

describe('Hopcroft minimization', () => {
  it('preserves the language and matches Moore refinement in size', () => {
    for (const pat of PATTERNS) {
      const dfa = subsetConstruction(thompson(parseRegex(pat)));
      const min = hopcroft(dfa);
      expect(equivalent(dfa, min), pat).toBeNull();
      expect(min.states.length, pat).toBe(minimalStateCount(min));
    }
  });

  it('never grows the automaton', () => {
    for (const pat of PATTERNS) {
      const dfa = subsetConstruction(thompson(parseRegex(pat)));
      expect(hopcroft(dfa).states.length).toBeLessThanOrEqual(dfa.states.length);
    }
  });
});

describe('equivalence check', () => {
  it('finds a shortest counterexample', () => {
    const a = compileMonitor('d{3}|s|p').monitor;
    const b = compileMonitor('d{4}|s|p').monitor;
    const diff = equivalent(a, b);
    expect(diff.word).toBe('ddd');
    expect(diff.acceptedBy).toBe('first');
  });
});

describe('compiled threshold monitor equals the hand-built DFA', () => {
  it('is isomorphic, state for state, for k = 1..8', () => {
    for (let k = 1; k <= MAX_K; k++) {
      const hand = buildDFA(k);
      const { monitor } = compileMonitor(`d{${k + 1}} | s | p`);
      expect(equivalent(hand, monitor), `k=${k}`).toBeNull();
      const iso = isomorphism(hand, monitor);
      expect(iso, `k=${k}`).not.toBeNull();
      // after renaming, the states should have the same names as the hand-built DFA
      for (const q of hand.states) expect(iso[q]).toBe(q);
    }
  });

  it('agrees with the alarm-language definition', () => {
    for (const k of [1, 2, 3]) {
      const { monitor } = compileMonitor(`d{${k + 1}} | s | p`);
      for (const w of words(6)) expect(acceptsDFA(monitor, w)).toBe(inAlarmLanguage(k, w));
    }
  });
});

describe('sliding-window rule', () => {
  const CASES = [];
  for (let w = 1; w <= 5; w++) for (let m = 1; m <= w; m++) CASES.push([m, w]);

  it('hand-built DFA matches the reference definition (exhaustive to length 7)', () => {
    for (const [m, w] of CASES) {
      const dfa = buildWindowDFA(m, w);
      for (const x of words(7)) expect(acceptsDFA(dfa, x), `m=${m} w=${w} "${x}"`).toBe(inWindowLanguage(m, w, x));
    }
  });

  it('compiled pattern is equivalent to the hand-built DFA', () => {
    for (let w = 1; w <= 7; w++) {
      for (let m = 1; m <= w; m++) {
        const hand = buildWindowDFA(m, w);
        const { monitor } = compileMonitor(windowPattern(m, w));
        expect(equivalent(hand, monitor), `m=${m} w=${w}`).toBeNull();
        expect(monitor.states.length).toBe(minimize(hand).states.length);
      }
    }
  });

  it('m = w reduces to the threshold rule with k = w - 1', () => {
    for (let w = 1; w <= 8; w++) {
      const min = minimize(buildWindowDFA(w, w));
      expect(min.states.length).toBe(w + 1);
      if (w >= 2) expect(isomorphism(min, buildDFA(w - 1))).not.toBeNull();
    }
  });
});

describe('canonicalize', () => {
  it('names the absorbing alarm A and keeps the language', () => {
    const { min, monitor } = compileMonitor('dd|s');
    expect(monitor.states).toContain('A');
    expect(equivalent(min, monitor)).toBeNull();
    expect(canonicalize(monitor).states).toEqual(monitor.states);
  });
});

import { shortestTraces } from './monitor.js';

describe('shortest trace to each state', () => {
  it('reaches its state, and no shorter trace does', () => {
    for (const dfa of [buildDFA(3), minimize(buildWindowDFA(3, 5)), compileMonitor('p .* p').monitor]) {
      const tr = shortestTraces(dfa);
      for (const q of dfa.states) {
        let cur = dfa.start;
        for (const a of tr[q]) cur = dfa.delta[cur][a];
        expect(cur).toBe(q);
        if (tr[q] === '') continue;
        for (const w of words(tr[q].length - 1)) {
          let c = dfa.start;
          for (const a of w) c = dfa.delta[c][a];
          expect(c === q, `${q} via shorter "${w}"`).toBe(false);
        }
      }
    }
  });

  it('for the consecutive rule, q_i is reached by i drops', () => {
    const tr = shortestTraces(buildDFA(4));
    for (let i = 0; i <= 4; i++) expect(tr[`q${i}`]).toBe('d'.repeat(i));
  });
});
