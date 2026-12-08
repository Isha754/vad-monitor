// Main DFA code for the VAD alarm monitor.
// No UI code in here so the app and the tests both use the same functions.
//
// Events (made up for the demo, not real clinical values):
//   d = flow drop, r = recovery, s = suction, p = pressure
//
// For threshold k the DFA has states q0..qk plus the alarm state A.
//   d moves qi to q(i+1), or to A if we are already at qk
//   r goes back to q0
//   s and p go straight to A
//   A stays A no matter what comes next
//
// Invariant: if we haven't hit A yet, the state number is how many
// d's in a row are at the end of the trace.

export const ALPHABET = ['d', 'r', 's', 'p'];
export const ALARM = 'A';
export const MIN_K = 1;
export const MAX_K = 8;

export const EVENTS = {
  d: { symbol: 'd', name: 'Flow drop', short: 'flow drop', plain: 'a flow drop' },
  r: { symbol: 'r', name: 'Recovery', short: 'recovery', plain: 'a recovery' },
  s: { symbol: 's', name: 'Suction', short: 'suction', plain: 'suction' },
  p: { symbol: 'p', name: 'Pressure', short: 'pressure', plain: 'a pressure event' },
};

export function stateName(i) {
  return `q${i}`;
}

export function counterIndex(state) {
  return state === ALARM ? null : Number(state.slice(1));
}

export function buildDFA(k) {
  if (!Number.isInteger(k) || k < MIN_K) {
    throw new RangeError(`threshold k must be an integer >= ${MIN_K}`);
  }
  const counting = Array.from({ length: k + 1 }, (_, i) => stateName(i));
  const delta = {};
  counting.forEach((q, i) => {
    delta[q] = {
      d: i < k ? stateName(i + 1) : ALARM,
      r: stateName(0),
      s: ALARM,
      p: ALARM,
    };
  });
  delta[ALARM] = Object.fromEntries(ALPHABET.map((a) => [a, ALARM]));
  return {
    k,
    states: [...counting, ALARM],
    alphabet: ALPHABET,
    start: stateName(0),
    accepting: [ALARM],
    delta,
  };
}

export function step(dfa, state, symbol) {
  const row = dfa.delta[state];
  if (!row) throw new Error(`unknown state ${state}`);
  if (!(symbol in row)) throw new Error(`unknown event ${symbol}`);
  return row[symbol];
}

// Figure out why this step sent us to the alarm state.
export function alarmReason(dfa, from, symbol) {
  if (symbol === 's') return 'Suction detected. Suction raises the alarm immediately.';
  if (symbol === 'p') return 'Pressure event. Pressure raises the alarm immediately.';
  return `${dfa.k + 1} flow drops in a row, more than the ${dfa.k} allowed.`;
}

function trailingDrops(word) {
  let n = 0;
  for (let i = word.length - 1; i >= 0 && word[i] === 'd'; i--) n++;
  return n;
}

// Run a trace through the DFA and save each step so the UI can show it.
export function run(dfa, word) {
  let state = dfa.start;
  const path = [state];
  const steps = [];
  let alarmAt = null;
  let reason = null;

  for (let i = 0; i < word.length; i++) {
    const symbol = word[i];
    const from = state;
    const to = step(dfa, from, symbol);
    const prefix = word.slice(0, i + 1);
    let note;
    if (from === ALARM) {
      note = `The alarm stays on after ${EVENTS[symbol].plain}. Once raised, only a new session clears it.`;
    } else if (to === ALARM) {
      reason = alarmReason(dfa, from, symbol);
      alarmAt = i;
      note = `Alarm. ${reason}`;
    } else if (symbol === 'd') {
      const n = counterIndex(to);
      note = `${n} consecutive flow drop${n > 1 ? 's' : ''}. ${n === dfa.k ? 'One more flow drop raises the alarm.' : `The alarm is raised at ${dfa.k + 1}.`}`;
    } else {
      note = from === dfa.start
        ? 'Recovery with no drops pending. Nothing to reset.'
        : `Recovery resets the count of ${counterIndex(from)} flow drop${counterIndex(from) > 1 ? 's' : ''} to zero.`;
    }
    const run = to === ALARM ? null : trailingDrops(prefix);
    steps.push({
      index: i,
      from,
      symbol,
      to,
      note,
      trailingRun: run,
      invariantHolds: to === ALARM ? true : counterIndex(to) === run,
    });
    state = to;
    path.push(state);
  }

  return { path, steps, final: state, alarm: state === ALARM, alarmAt, reason };
}

export function accepts(dfa, word) {
  return run(dfa, word).final === ALARM;
}

// Checks the alarm rule directly without using the DFA (used in the tests):
// alarm if the trace has an s, a p, or k+1 d's in a row.
export function inAlarmLanguage(k, word) {
  return /[sp]/.test(word) || word.includes('d'.repeat(k + 1));
}

export function alarmRegex(k) {
  return `Σ* ( d^${k + 1} | s | p ) Σ*`;
}

// Moore's algorithm. Returns how many groups of equivalent states there are.
// For our DFA this is always k + 2, so none of the states can be merged.
export function minimalStateCount(dfa) {
  const acc = new Set(dfa.accepting);
  let block = Object.fromEntries(dfa.states.map((q) => [q, acc.has(q) ? 1 : 0]));
  for (;;) {
    const sigs = new Map();
    const next = {};
    for (const q of dfa.states) {
      const sig = [block[q], ...dfa.alphabet.map((a) => block[dfa.delta[q][a]])].join(',');
      if (!sigs.has(sig)) sigs.set(sig, sigs.size);
      next[q] = sigs.get(sig);
    }
    const before = new Set(Object.values(block)).size;
    block = next;
    if (sigs.size === before) return sigs.size;
  }
}

// A suffix that tells qi and qj apart (i < j): after k+1-j more d's,
// qj reaches A but qi doesn't.
export function distinguishingSuffix(dfa, i, j) {
  if (i === j) return null;
  const hi = Math.max(i, j);
  return 'd'.repeat(dfa.k + 1 - hi);
}

export function parseTrace(text) {
  const cleaned = text.toLowerCase().replace(/[\s,;|-]+/g, '');
  const bad = cleaned.match(/[^drsp]/);
  if (bad) {
    return { ok: false, error: `Unknown event "${bad[0]}". Use only d, r, s, p.` };
  }
  return { ok: true, word: cleaned };
}
