// Window rule: alarm when at least m of the last w readings are flow drops.
// If there are fewer than w readings so far, just count the ones we have.
// Suction and pressure still alarm right away. Needs 1 <= m <= w.

const zeros = (n) => '0'.repeat(n);

// Builds the DFA by hand. Each normal state stores the last w-1 readings as bits
// (1 = drop, 0 = not a drop), oldest first, starting as all 0s.
// We skip bit strings with m or more drops since we'd already be in the alarm,
// so there are at most 2^(w-1) + 1 states before minimizing.
export function buildWindowDFA(m, w) {
  if (!(Number.isInteger(m) && Number.isInteger(w) && m >= 1 && m <= w)) {
    throw new RangeError('need integers 1 <= m <= w');
  }
  const len = w - 1;
  const states = [];
  const delta = {};
  const ones = (b) => [...b].filter((c) => c === '1').length;
  for (let x = 0; x < 2 ** len; x++) {
    const b = len ? x.toString(2).padStart(len, '0') : '';
    if (ones(b) >= m) continue; // can't get here, we would have alarmed already
    states.push(b);
  }
  const name = (b) => `w${b}`;
  for (const b of states) {
    const shift = (bit) => {
      const win = b + bit;
      if (ones(win) >= m) return 'A';
      return name(win.slice(1));
    };
    delta[name(b)] = { d: shift('1'), r: shift('0'), s: 'A', p: 'A' };
  }
  delta.A = { d: 'A', r: 'A', s: 'A', p: 'A' };
  return {
    m,
    w,
    states: [...states.map(name), 'A'],
    alphabet: ['d', 'r', 's', 'p'],
    start: name(zeros(len)),
    accepting: ['A'],
    delta,
  };
}

// Same rule written as a regex so we can compile it and compare.
// Any window with m drops has a piece that starts and ends with a drop, has exactly
// m drops, and is at most w long. Gaps are "." because s and p alarm anyway.
export function windowPattern(m, w) {
  const alts = new Set();
  const gen = (prefix, dropsLeft, room) => {
    if (dropsLeft === 0) { alts.add(prefix); return; }
    // put the next drop after g gaps
    for (let g = 0; g + 1 <= room; g++) {
      if (prefix === '' && g > 0) break; // first thing has to be a drop
      gen(prefix + '.'.repeat(g) + 'd', dropsLeft - 1, room - g - 1);
    }
  };
  gen('', m, w);
  return [...alts].sort((a, b) => a.length - b.length || a.localeCompare(b)).concat(['s', 'p']).join(' | ');
}

// Checks the rule directly (no DFA), used in the tests.
export function inWindowLanguage(m, w, word) {
  if (/[sp]/.test(word)) return true;
  for (let t = 0; t < word.length; t++) {
    let c = 0;
    for (let j = Math.max(0, t - w + 1); j <= t; j++) if (word[j] === 'd') c++;
    if (c >= m) return true;
  }
  return false;
}
