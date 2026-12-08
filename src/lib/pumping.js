// Helpers for showing L = { d^n r^n : n >= 1 } is not regular.
// This is just about L as an example, not about how real pumps behave.



export function inMatchingLanguage(word) {
  const m = /^(d+)(r+)$/.exec(word);
  return !!m && m[1].length === m[2].length;
}

// Split s = d^p r^p into x, y, z for the pumping lemma (|x| = a, |y| = b).
export function pumpingSplit(p, a, b) {
  if (!(Number.isInteger(p) && p >= 1)) throw new RangeError('p must be >= 1');
  if (!(b >= 1 && a >= 0 && a + b <= p)) throw new RangeError('need b >= 1 and a + b <= p');
  const x = 'd'.repeat(a);
  const y = 'd'.repeat(b);
  const z = 'd'.repeat(p - a - b) + 'r'.repeat(p);
  return { s: x + y + z, x, y, z };
}

export function pump({ x, y, z }, i) {
  return x + y.repeat(i) + z;
}

// Pigeonhole idea: keep feeding d's until two prefixes d^i and d^j land on the
// same state. Then the DFA treats d^i r^i and d^j r^i the same way, but only
// one of them is in L, so this DFA can't be recognizing L.
export function pigeonholeWitness(dfa) {
  const seen = new Map();
  let state = dfa.start;
  for (let n = 0; n <= dfa.states.length; n++) {
    if (seen.has(state)) {
      const i = seen.get(state);
      return { i, j: n, state };
    }
    seen.set(state, n);
    state = dfa.delta[state].d;
  }
  return null; // shouldn't happen, there are more prefixes than states
}

export function compress(word) {
  if (!word) return 'ε';
  const out = [];
  let i = 0;
  while (i < word.length) {
    let j = i;
    while (j < word.length && word[j] === word[i]) j++;
    const n = j - i;
    out.push(n === 1 ? word[i] : `${word[i]}^${n}`);
    i = j;
  }
  return out.join(' ');
}

// If we cap n at N, the language is finite so it is regular.
// States over {d, r}:
//   D0..DN      count the d's at the start (start state is D0)
//   R0..R(N-1)  how many r's we still need (R0 accepts)
//   X           dead state
// That's 2N + 2 states, so it keeps growing as N grows. That's why one DFA
// can't do it for every n.
export function buildBoundedMatchingDFA(N) {
  if (!Number.isInteger(N) || N < 1) throw new RangeError('N must be an integer >= 1');
  const delta = {};
  const D = (i) => `D${i}`;
  const R = (j) => `R${j}`;
  for (let i = 0; i <= N; i++) {
    delta[D(i)] = { d: i < N ? D(i + 1) : 'X', r: i >= 1 ? R(i - 1) : 'X' };
  }
  for (let j = 0; j < N; j++) {
    delta[R(j)] = { d: 'X', r: j >= 1 ? R(j - 1) : 'X' };
  }
  delta.X = { d: 'X', r: 'X' };
  return {
    N,
    states: Object.keys(delta),
    alphabet: ['d', 'r'],
    start: D(0),
    accepting: [R(0)],
    delta,
  };
}

export function acceptsWord(dfa, word) {
  let q = dfa.start;
  for (const a of word) q = dfa.delta[q][a];
  return dfa.accepting.includes(q);
}

export function inBoundedMatching(N, word) {
  const m = /^(d+)(r+)$/.exec(word);
  return !!m && m[1].length === m[2].length && m[1].length <= N;
}
