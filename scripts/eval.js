// Makes the tables used in the report. Run with: npm run eval
// Prints them and also saves them to eval/results.md.
import { mkdirSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import {
  ALPHABET, MAX_K, buildDFA, run, step, inAlarmLanguage, minimalStateCount, counterIndex,
} from '../src/lib/dfa.js';
import {
  buildBoundedMatchingDFA, pumpingSplit, pump, inMatchingLanguage,
} from '../src/lib/pumping.js';
import { compileMonitor, equivalent, isomorphism, minimize } from '../src/lib/automata.js';
import { buildWindowDFA, windowPattern } from '../src/lib/window.js';

const MAXLEN = 7;
const out = [];
const log = (s = '') => { out.push(s); console.log(s); };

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

log('# Evaluation results');
log();
log(`Generated ${new Date().toISOString()} on Node ${process.version}.`);
log();

// 1. Check the threshold DFA and its size
log('## Threshold monitor: size, minimality, exhaustive checks');
log();
log(`Every trace over {d, r, s, p} up to length ${MAXLEN} was run for each k.`);
log('Language check compares the DFA against the independent definition');
log('"contains s, p, or d^(k+1)". Invariant check compares the state index with the');
log('trailing run of d\'s after every prefix that has not alarmed.');
log();
log('| k | states | minimal states | traces | prefixes checked | language mismatches | invariant violations |');
log('|---|---|---|---|---|---|---|');
for (let k = 1; k <= MAX_K; k++) {
  const dfa = buildDFA(k);
  let traces = 0;
  let prefixes = 0;
  let langBad = 0;
  let invBad = 0;
  for (const w of words(MAXLEN)) {
    traces++;
    const res = run(dfa, w);
    if (res.alarm !== inAlarmLanguage(k, w)) langBad++;
    for (let i = 0; i <= w.length; i++) {
      const q = res.path[i];
      if (q === 'A') break;
      prefixes++;
      if (counterIndex(q) !== trailingDrops(w.slice(0, i))) invBad++;
    }
  }
  log(`| ${k} | ${dfa.states.length} | ${minimalStateCount(dfa)} | ${traces} | ${prefixes} | ${langBad} | ${invBad} |`);
}
log();

// 2. Time per event
log('## Long runs of drops');
log();
log('Traces of length 7 cannot contain 8 or 9 drops in a row, so for k = 7 and 8 the length-7 check');
log('never reaches the drop-count alarm. This check runs every trace over {d, r} up to length 14.');
log();
log('| k | traces | traces alarming by drops | language mismatches | invariant violations |');
log('|---|---|---|---|---|');
for (let k = 1; k <= MAX_K; k++) {
  const dfa = buildDFA(k);
  let traces = 0;
  let alarms = 0;
  let langBad = 0;
  let invBad = 0;
  let layer = [''];
  const all = [''];
  for (let len = 1; len <= 14; len++) {
    const next = [];
    for (const w of layer) { next.push(w + 'd', w + 'r'); }
    all.push(...next);
    layer = next;
  }
  for (const w of all) {
    traces++;
    const res = run(dfa, w);
    const want = inAlarmLanguage(k, w);
    if (want) alarms++;
    if (res.alarm !== want) langBad++;
    if (!res.alarm && counterIndex(res.final) !== trailingDrops(w)) invBad++;
  }
  log(`| ${k} | ${traces} | ${alarms} | ${langBad} | ${invBad} |`);
}
log();

log('## Per-event cost');
log();
const EVENTS = 2_000_000;
// seeded random trace, mostly d's and r's so we actually get runs of drops
let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const trace = Array.from({ length: EVENTS }, () => {
  const x = rand();
  return x < 0.55 ? 'd' : x < 0.9995 ? 'r' : x < 0.99975 ? 's' : 'p';
});
log(`A fixed ${EVENTS.toLocaleString('en-US')}-event pseudo-random trace (seed 42), one transition per event.`);
log('The monitor restarts in q0 whenever it reaches A so every event exercises a live state.');
log('Times are wall-clock on this machine, median of 5 runs, and vary by hardware.');
log();
log('| k | alarms raised | median time (ms) | ns per event |');
log('|---|---|---|---|');
for (const k of [1, 3, 8]) {
  const dfa = buildDFA(k);
  const times = [];
  let alarmCount = 0;
  for (let rep = 0; rep < 5; rep++) {
    let q = dfa.start;
    let alarms = 0;
    const t0 = performance.now();
    for (let i = 0; i < trace.length; i++) {
      q = step(dfa, q, trace[i]);
      if (q === 'A') { alarms++; q = dfa.start; }
    }
    times.push(performance.now() - t0);
    alarmCount = alarms;
  }
  times.sort((a, b) => a - b);
  const med = times[2];
  log(`| ${k} | ${alarmCount.toLocaleString('en-US')} | ${med.toFixed(1)} | ${((med * 1e6) / EVENTS).toFixed(1)} |`);
}
log();

// 3. Bounded matching
log('## Bounded matching: L_N = { d^n r^n : 1 <= n <= N }');
log();
log('L_N is finite and therefore regular. Its minimal DFA grows linearly in N, so no');
log('single finite machine covers every N, consistent with L = { d^n r^n : n >= 1 } being non-regular.');
log();
log('| N | states | minimal states |');
log('|---|---|---|');
for (const N of [1, 2, 4, 8, 16, 32]) {
  const dfa = buildBoundedMatchingDFA(N);
  log(`| ${N} | ${dfa.states.length} | ${minimalStateCount(dfa)} |`);
}
log();

// 4. Pumping lemma check
log('## Pumping lemma check');
log();
let splits = 0;
let survived = 0;
for (let p = 1; p <= 12; p++) {
  for (let a = 0; a < p; a++) {
    for (let b = 1; a + b <= p; b++) {
      const sp = pumpingSplit(p, a, b);
      splits++;
      if (inMatchingLanguage(pump(sp, 0)) || inMatchingLanguage(pump(sp, 2))) survived++;
    }
  }
}
log(`For p = 1..12, all ${splits} legal splits of s = d^p r^p were pumped with i = 0 and i = 2.`);
log(`Splits whose pumped strings stayed in L: ${survived}.`);
log();

// 5. Compiled monitors vs the ones built by hand
log('## Rule compiler: compiled monitors vs hand-built');
log();
log('Each rule is compiled as Σ* (rule) Σ* through Thompson NFA, subset construction and');
log('Hopcroft minimization, then compared with the hand-built DFA by product-automaton search.');
log('"Isomorphic" means a state-for-state match exists between the two minimal machines.');
log();
log('| rule | pattern | NFA states | subset DFA states | minimal states | hand-built states | equivalent | isomorphic |');
log('|---|---|---|---|---|---|---|---|');
for (let k = 1; k <= MAX_K; k++) {
  const pat = `d{${k + 1}} | s | p`;
  const c = compileMonitor(pat);
  const hand = buildDFA(k);
  const eq = equivalent(hand, c.monitor) === null;
  const iso = isomorphism(hand, c.monitor) !== null;
  log(`| consecutive, k = ${k} | \`${pat.replace(/\|/g, '\\|')}\` | ${c.stats.nfaStates} | ${c.stats.dfaStates} | ${c.stats.minStates} | ${hand.states.length} | ${eq ? 'yes' : 'NO'} | ${iso ? 'yes' : 'NO'} |`);
}
for (const [m, w] of [[2, 3], [2, 5], [3, 5], [3, 6], [4, 7]]) {
  const pat = windowPattern(m, w);
  const c = compileMonitor(pat);
  const hand = buildWindowDFA(m, w);
  const eq = equivalent(hand, c.monitor) === null;
  const iso = isomorphism(minimize(hand), c.monitor) !== null;
  const shown = pat.length > 28 ? `${pat.split(' | ').length} alternatives` : `\`${pat.replace(/\|/g, '\\|')}\``;
  log(`| window, m = ${m}, w = ${w} | ${shown} | ${c.stats.nfaStates} | ${c.stats.dfaStates} | ${c.stats.minStates} | ${hand.states.length} | ${eq ? 'yes' : 'NO'} | ${iso ? 'yes' : 'NO'} |`);
}
log();

// 6. How many states the window rule needs
log('## Sliding-window rule: minimal monitor size');
log();
log('Rule: alarm when at least m of the last w readings are flow drops (suction and pressure');
log('alarm immediately). Entry = number of states in the minimal DFA, computed by building the');
log('window DFA (bit strings of the last w - 1 readings with fewer than m drops, plus A) and');
log('minimizing it with Hopcroft\'s algorithm.');
log('The consecutive-drop rule needs only k + 2 states; it is the case m = w (k = w - 1).');
log();
const binom = (n, r) => { if (r < 0 || r > n) return 0; let x = 1; for (let i = 1; i <= r; i++) x = (x * (n - r + i)) / i; return Math.round(x); };
const WMAX = 14;
log(`| w \\ m | ${Array.from({ length: WMAX }, (_, i) => i + 1).join(' | ')} |`);
log(`|---|${Array.from({ length: WMAX }, () => '---').join('|')}|`);
let formulaHolds = 0;
let formulaCells = 0;
for (let w = 1; w <= WMAX; w++) {
  const cells = [];
  for (let m = 1; m <= WMAX; m++) {
    if (m > w) { cells.push(''); continue; }
    const n = minimize(buildWindowDFA(m, w)).states.length;
    formulaCells++;
    if (n === binom(w, m - 1) + 1) formulaHolds++;
    cells.push(String(n));
  }
  log(`| ${w} | ${cells.join(' | ')} |`);
}
log();
log(`Observed pattern: every entry equals C(w, m-1) + 1 (${formulaHolds} of ${formulaCells} cells checked).`);
log(`This is a computed observation for w <= ${WMAX}, not a proof. At m = w/2 it grows like 2^w / sqrt(w).`);
log();

mkdirSync(new URL('../eval/', import.meta.url), { recursive: true });
writeFileSync(new URL('../eval/results.md', import.meta.url), out.join('\n') + '\n');
console.log('\nWrote eval/results.md');
