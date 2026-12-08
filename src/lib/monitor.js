// Helpers that work for any rule: run a DFA whose alarm state is A
// and explain each step in normal words for the UI.
import { ALARM, EVENTS, buildDFA, run as runThreshold } from './dfa.js';
import { buildWindowDFA } from './window.js';
import { compileMonitor, minimize } from './automata.js';

// Smallest number of readings it would take to reach the alarm from here.
export function readingsToAlarm(dfa, from) {
  if (from === ALARM) return 0;
  const dist = new Map([[from, 0]]);
  const queue = [from];
  while (queue.length) {
    const q = queue.shift();
    for (const a of dfa.alphabet) {
      const t = dfa.delta[q][a];
      if (t === ALARM) return dist.get(q) + 1;
      if (!dist.has(t)) { dist.set(t, dist.get(q) + 1); queue.push(t); }
    }
  }
  return Infinity;
}

export function progressNote(dfa, q) {
  const n = readingsToAlarm(dfa, q);
  if (n === Infinity) return 'No future readings can trigger the alarm from here.';
  const next = dfa.alphabet.filter((a) => dfa.delta[q][a] === ALARM).map((a) => ({ d: 'flow drop', r: 'recovery', s: 'suction event', p: 'pressure event' })[a]);
  if (n === 1) return `One more ${next.join(' or ')} raises the alarm.`;
  return `At least ${n} more readings before an alarm is possible.`;
}

export function runGeneric(dfa, word, reasonFor) {
  let state = dfa.start;
  const path = [state];
  const steps = [];
  let alarmAt = state === ALARM ? -1 : null;
  let reason = state === ALARM ? 'This rule matches the empty trace, so the monitor raises the alarm before any reading.' : null;
  for (let i = 0; i < word.length; i++) {
    const symbol = word[i];
    const from = state;
    const to = dfa.delta[from][symbol];
    let note;
    if (from === ALARM) {
      note = `The alarm stays on after ${EVENTS[symbol].plain}. Once raised, only a new session clears it.`;
    } else if (to === ALARM) {
      reason = reasonFor(from, symbol, word.slice(0, i + 1));
      alarmAt = i;
      note = `Alarm. ${reason}`;
    } else {
      note = progressNote(dfa, to);
    }
    steps.push({ index: i, from, symbol, to, note });
    state = to;
    path.push(state);
  }
  return { path, steps, final: state, alarm: state === ALARM, alarmAt, reason };
}

// Puts together the DFA, how to run it, and its title for whichever rule is picked.
export function makeRule(spec) {
  if (spec.kind === 'threshold') {
    const dfa = buildDFA(spec.k);
    return {
      ...spec,
      dfa,
      title: `More than ${spec.k} flow drop${spec.k > 1 ? 's' : ''} in a row`,
      run: (word) => runThreshold(dfa, word),
    };
  }
  if (spec.kind === 'window') {
    const dfa = minimize(buildWindowDFA(spec.m, spec.w));
    const reasonFor = (from, symbol) => {
      if (symbol === 's') return 'Suction detected. Suction raises the alarm immediately.';
      if (symbol === 'p') return 'Pressure event. Pressure raises the alarm immediately.';
      return `${spec.m} flow drop${spec.m > 1 ? 's' : ''} within the last ${spec.w} readings.`;
    };
    return {
      ...spec,
      dfa,
      title: `At least ${spec.m} flow drop${spec.m > 1 ? 's' : ''} in the last ${spec.w} readings`,
      run: (word) => runGeneric(dfa, word, reasonFor),
    };
  }
  // rule from the compiler tab
  const compiled = spec.compiled || compileMonitor(spec.pattern);
  const dfa = compiled.monitor;
  const reasonFor = (from, symbol, prefix) =>
    `Reading ${prefix.length} (${EVENTS[symbol].name.toLowerCase()}) completed a match of the rule ${spec.pattern}.`;
  return {
    ...spec,
    compiled,
    dfa,
    title: `Compiled rule: ${spec.pattern}`,
    run: (word) => runGeneric(dfa, word, reasonFor),
  };
}

// BFS from the start to find the shortest trace that reaches each state.
// Shown in the table so you can see what each state "remembers".
export function shortestTraces(dfa) {
  const out = { [dfa.start]: '' };
  const queue = [dfa.start];
  while (queue.length) {
    const q = queue.shift();
    for (const a of dfa.alphabet) {
      const t = dfa.delta[q][a];
      if (!(t in out)) { out[t] = out[q] + a; queue.push(t); }
    }
  }
  return out;
}

export function formatTrace(word) {
  return word ? word.split('').join(' ') : 'ε (no readings)';
}
