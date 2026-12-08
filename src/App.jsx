import { useEffect, useMemo, useReducer, useState } from 'react';
import {
  ALARM, ALPHABET, EVENTS, MIN_K, MAX_K, buildDFA, counterIndex, minimalStateCount,
} from './lib/dfa.js';
import { makeRule, progressNote } from './lib/monitor.js';
import GenericDiagram from './components/GenericDiagram.jsx';
import CompilerTab from './components/CompilerTab.jsx';
import SizeChart from './components/SizeChart.jsx';
import { SCENARIOS, makeReading, formatReading } from './lib/pump.js';
import StateDiagram from './components/StateDiagram.jsx';
import TransitionTable from './components/TransitionTable.jsx';
import PumpChart from './components/PumpChart.jsx';
import TheoryTab from './components/TheoryTab.jsx';

const KIND_FOR_EVENT = { d: 'low', r: 'normal', s: 'suction', p: 'pressure' };
const MAX_READINGS = 5000;

const SPEEDS = [
  { label: 'Slow', ms: 1200 },
  { label: 'Normal', ms: 700 },
  { label: 'Fast', ms: 300 },
];

const initial = { k: 3, readings: [], cursor: 0, playing: false, live: true, queue: [] };

function append(s, reading) {
  const readings = [...s.readings.slice(0, s.cursor), reading];
  return { ...s, readings, cursor: readings.length };
}

function reducer(s, a) {
  switch (a.type) {
    case 'setK':
      return { ...s, k: a.k };
    case 'manual':
      return { ...append(s, a.reading), playing: false };
    case 'liveTick': {
      if (s.readings.length >= MAX_READINGS) return { ...s, live: false };
      return { ...append(s, a.reading), queue: s.queue.slice(1) };
    }
    case 'scenario':
      return {
        ...s,
        queue: [...s.queue, ...a.kinds],
        live: true,
        playing: false,
        cursor: s.readings.length,
      };
    case 'toggleLive':
      return s.live
        ? { ...s, live: false }
        : { ...s, live: true, playing: false, cursor: s.readings.length };
    case 'seek':
      return { ...s, live: false, playing: false, cursor: Math.max(0, Math.min(a.to, s.readings.length)) };
    case 'back':
      return { ...s, live: false, playing: false, cursor: Math.max(0, s.cursor - 1) };
    case 'forward':
      return { ...s, live: false, playing: false, cursor: Math.min(s.readings.length, s.cursor + 1) };
    case 'replay':
      return s.readings.length ? { ...s, live: false, cursor: 0, playing: true } : s;
    case 'togglePlay':
      if (!s.readings.length) return s;
      if (s.playing) return { ...s, playing: false };
      return { ...s, live: false, playing: true, cursor: s.cursor >= s.readings.length ? 0 : s.cursor };
    case 'playTick':
      if (s.cursor >= s.readings.length) return { ...s, playing: false };
      return { ...s, cursor: s.cursor + 1, playing: s.cursor + 1 < s.readings.length };
    case 'load':
      return { ...s, readings: a.readings, cursor: 0, playing: false, live: false, queue: [] };
    case 'newSession':
      return { ...s, readings: [], cursor: 0, playing: false, queue: [], live: true };
    default:
      return s;
  }
}

function isTyping(el) {
  return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

function statusText(rule, result, cursor, current, live) {
  const dfa = rule.dfa;
  if (result.alarmAt === -1) return { alarm: true, title: 'Alarm', detail: result.reason };
  if (result.alarmAt !== null && result.alarmAt < cursor) {
    return { alarm: true, title: 'Alarm', detail: `Raised at reading ${result.alarmAt + 1}. ${result.reason}` };
  }
  if (cursor === 0) {
    return { alarm: false, title: live ? 'Starting' : 'No readings', level: 'ok', detail: live ? 'Waiting for the first reading.' : 'Run the pump or send an event to begin.' };
  }
  if (rule.kind !== 'threshold') {
    if (current === dfa.start) return { alarm: false, title: 'Normal', level: 'ok', detail: `No alarm pattern in progress. Active rule: ${rule.title.toLowerCase()}.` };
    return {
      alarm: false,
      title: 'Pattern in progress',
      level: 'watch',
      detail: `In state ${current}. ${progressNote(dfa, current)}`,
    };
  }
  const n = counterIndex(current);
  if (n === 0) return { alarm: false, title: 'Normal', level: 'ok', detail: 'Flow is within limits. No consecutive flow drops.' };
  return {
    alarm: false,
    title: 'Counting flow drops',
    level: 'watch',
    detail: `${n} consecutive flow drop${n > 1 ? 's' : ''}. The alarm is raised at ${dfa.k + 1}.`,
  };
}

export default function App() {
  const [s, dispatch] = useReducer(reducer, initial);
  const [speed, setSpeed] = useState(700);
  const [tab, setTab] = useState('monitor');
  const [ruleKind, setRuleKind] = useState('threshold');
  const [win, setWin] = useState({ m: 3, w: 5 });
  const [custom, setCustom] = useState(null);

  const word = useMemo(() => s.readings.map((r) => r.event).join(''), [s.readings]);
  const thresholdDfa = useMemo(() => buildDFA(s.k), [s.k]);
  const rule = useMemo(() => {
    if (ruleKind === 'window') return makeRule({ kind: 'window', ...win });
    if (ruleKind === 'custom' && custom) return makeRule({ kind: 'custom', ...custom });
    return makeRule({ kind: 'threshold', k: s.k });
  }, [ruleKind, win, custom, s.k]);
  const dfa = rule.dfa;
  const result = useMemo(() => rule.run(word), [rule, word]);
  const minimal = useMemo(() => minimalStateCount(thresholdDfa) === thresholdDfa.states.length, [thresholdDfa]);

  const current = result.path[s.cursor];
  const lastStep = s.cursor > 0 ? result.steps[s.cursor - 1] : null;
  const reading = s.cursor > 0 ? s.readings[s.cursor - 1] : null;
  const status = statusText(rule, result, s.cursor, current, s.live);
  const level = status.alarm ? 'alarm' : status.level || 'ok';

  // live pump
  useEffect(() => {
    if (!s.live || tab !== 'monitor') return undefined;
    const id = setTimeout(() => {
      dispatch({ type: 'liveTick', reading: makeReading(s.queue[0] || 'normal') });
    }, speed);
    return () => clearTimeout(id);
  }, [s.live, s.readings.length, s.queue, speed, tab]);

  // replay
  useEffect(() => {
    if (!s.playing) return undefined;
    const id = setTimeout(() => dispatch({ type: 'playTick' }), speed);
    return () => clearTimeout(id);
  }, [s.playing, s.cursor, speed]);

  useEffect(() => {
    function onKey(e) {
      if (tab !== 'monitor' || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (ALPHABET.includes(key)) {
        dispatch({ type: 'manual', reading: makeReading(KIND_FOR_EVENT[key]) });
        e.preventDefault();
      } else if (e.key === 'ArrowLeft') { dispatch({ type: 'back' }); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { dispatch({ type: 'forward' }); e.preventDefault(); }
      else if (e.key === ' ' && e.target === document.body) { dispatch({ type: 'togglePlay' }); e.preventDefault(); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab]);

  function applyCompiled(pattern, compiled) {
    setCustom({ pattern, compiled });
    setRuleKind('custom');
    setTab('monitor');
  }

  function loadSymbolic(w) {
    dispatch({ type: 'load', readings: w.split('').map((c) => makeReading(KIND_FOR_EVENT[c])) });
    setTab('monitor');
  }

  return (
    <div className="app">
      <header className="hero">
        <div className="hero-in">
          <div className="topbar">
            <span className="brand" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22"><path d="M2 13h4l2.5-6 4 11 3-8 1.5 3H22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
            <nav className="tabs" role="tablist" aria-label="Views">
              {[['monitor', 'Monitor'], ['compiler', 'Rule compiler'], ['size', 'Monitor size'], ['theory', 'Theory']].map(([id, label]) => (
                <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'tab tab-on' : 'tab'}
                  onClick={() => setTab(id)}>{label}</button>
              ))}
            </nav>
            <span className={`pill pill-${level}`} title="Monitor status">{status.title}</span>
          </div>

          <div className="titlerow">
            <div>
              <h1>VAD alarm monitor</h1>
              <p className="sub">
                A simulated ventricular assist pump and the finite-state monitor that watches it.
                Trigger pump events, then replay the readings to see exactly when and why the alarm was raised.
              </p>
            </div>
            <p className="disclaimer" role="note">Illustrative rules, not clinical specifications</p>
          </div>

          {tab === 'monitor' && (
            <div className="cards">
              <div className="card">
                <div className="card-top">
                  <span className="card-label lbl-blue">Flow</span>
                  {reading && <span className={`badge badge-${reading.event}`}>{EVENTS[reading.event].name}</span>}
                </div>
                <div className={`card-value${reading && reading.event === 'd' ? ' val-warn' : ''}`}>
                  {reading ? reading.flow.toFixed(1) : '–'}<small>L/min</small>
                </div>
                <div className="card-foot"><span>Low-flow limit</span><span>3.0 L/min</span></div>
              </div>
              <div className="card">
                <div className="card-top"><span className="card-label lbl-purple">Pressure</span></div>
                <div className={`card-value${reading && reading.event === 'p' ? ' val-alarm' : ''}`}>
                  {reading ? reading.pressure : '–'}<small>mmHg</small>
                </div>
                <div className="card-foot"><span>Pressure limit</span><span>120 mmHg</span></div>
              </div>
              <div className={`card card-state card-${level}`} role="status" aria-live="polite">
                <div className="card-top">
                  <span className="card-label lbl-orange">Monitor state</span>
                  <span className={`badge badge-level-${level}`}>{status.title}</span>
                </div>
                <div className="card-value sym-val">{current}</div>
                <p className="card-detail">{status.detail}</p>
              </div>
              <div className="card">
                <div className="card-top">
                  <span className="card-label lbl-teal">Alarm rule</span>
                  <span className="badge badge-level-ok">{dfa.states.length} states</span>
                </div>
                <div className="card-rule">{rule.title}</div>
                <div className="card-foot"><span>Reading</span><span>{s.cursor} of {s.readings.length}</span></div>
                <div className="card-foot"><span>Pump</span><span>{s.live ? 'Running' : 'Paused'}</span></div>
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="body">
      {tab === 'compiler' && <CompilerTab onUse={applyCompiled} />}
      {tab === 'size' && <SizeChart />}
      {tab === 'theory' && <TheoryTab dfa={thresholdDfa} minimal={minimal} onLoadTrace={loadSymbolic} activeRule={rule} />}
      {tab === 'monitor' && (
        <>
          <div className="console">
            <div className="left">
            <section className={`screen${status.alarm ? ' screen-alarm' : level === 'watch' ? ' screen-watch' : ''}`} aria-label="Pump monitor">
              <div className="screen-head">
                <h2>Pump readings</h2>
                <span className="muted small">Click the chart to jump to a reading</span>
              </div>

              <PumpChart readings={s.readings} cursor={s.cursor} alarmAt={result.alarmAt === -1 ? 0 : result.alarmAt}
                onSeek={(to) => dispatch({ type: 'seek', to })} />

              <div className="playback" aria-label="Replay controls">
                <button type="button" onClick={() => dispatch({ type: 'seek', to: 0 })} disabled={s.cursor === 0}>Start</button>
                <button type="button" onClick={() => dispatch({ type: 'back' })} disabled={s.cursor === 0}>Step back</button>
                <button type="button" onClick={() => dispatch({ type: 'togglePlay' })} disabled={!s.readings.length}>
                  {s.playing ? 'Pause replay' : 'Play'}
                </button>
                <button type="button" onClick={() => dispatch({ type: 'forward' })} disabled={s.cursor >= s.readings.length}>Step forward</button>
                <button type="button" onClick={() => dispatch({ type: 'replay' })} disabled={!s.readings.length}>Replay from start</button>
                <span className="playback-meta">Reading {s.cursor} of {s.readings.length}</span>
                <label className="playback-meta">
                  Speed{' '}
                  <select value={speed} onChange={(e) => setSpeed(+e.target.value)}>
                    {SPEEDS.map((sp) => <option key={sp.ms} value={sp.ms}>{sp.label}</option>)}
                  </select>
                </label>
              </div>
            </section>
            <div className="panel why">
              <h2 className="why-h">Why the monitor is in this state</h2>
              {lastStep ? (
                <div className={`step-card${lastStep.to === ALARM ? ' step-card-alarm' : ''}`}>
                  <p className="step-head">
                    Reading {s.cursor}: {formatReading(reading)}
                  </p>
                  <p>
                    Classified as <strong>{EVENTS[lastStep.symbol].name.toLowerCase()}</strong>.{' '}
                    {lastStep.from === lastStep.to ? `Remained in ${lastStep.to}.` : `Transition ${lastStep.from} → ${lastStep.to}.`}
                  </p>
                  <p>{lastStep.note}</p>
                  {rule.kind === 'threshold' && (
                    <p className="inv-line">
                      {lastStep.to === ALARM
                        ? 'Invariant: applies only before an alarm, so there is nothing to check at A.'
                        : <>Invariant: the monitor is in <span className="sym">{lastStep.to}</span> and the trace ends
                          with {lastStep.trailingRun} flow drop{lastStep.trailingRun === 1 ? '' : 's'} in a row.{' '}
                          <span className={lastStep.invariantHolds ? 'inv-ok' : 'inv-bad'}>
                            {lastStep.invariantHolds ? '✓ Holds' : '✗ Violated'}
                          </span></>}
                    </p>
                  )}
                </div>
              ) : (
                <p className="muted">No readings yet. The monitor starts in q0.</p>
              )}

            </div>
            </div>

            <aside className="panel side" aria-label="Pump controls">
              <button type="button" className={`pump-toggle${s.live ? ' pump-on' : ''}`}
                onClick={() => dispatch({ type: 'toggleLive' })}>
                {s.live ? 'Pause pump' : 'Run pump'}
              </button>

              <h2>Simulate an event</h2>
              <div className="scenarios">
                {SCENARIOS.map((sc) => (
                  <button key={sc.id} type="button" className={`scenario scenario-${sc.id}`}
                    onClick={() => dispatch({ type: 'scenario', kinds: sc.kinds })}>
                    <span className="scenario-label">{sc.label}</span>
                    <span className="scenario-detail">{sc.detail}</span>
                  </button>
                ))}
              </div>
              {s.queue.length > 0 && <p className="help">{s.queue.length} queued reading{s.queue.length > 1 ? 's' : ''} still to come.</p>}

              <h2>Alarm rule</h2>
              <div className="rule-switch" role="radiogroup" aria-label="Alarm rule">
                {[['threshold', 'In a row'], ['window', 'In a window'], ['custom', 'Compiled']].map(([id, label]) => (
                  <button key={id} type="button" role="radio" aria-checked={ruleKind === id}
                    className={`rule-opt${ruleKind === id ? ' rule-opt-on' : ''}`}
                    disabled={id === 'custom' && !custom}
                    title={id === 'custom' && !custom ? 'Compile a rule in the Rule compiler tab first' : undefined}
                    onClick={() => setRuleKind(id)}>{label}</button>
                ))}
              </div>
              {ruleKind === 'threshold' && (
              <label className="threshold">
                <span>Alarm when there are more than</span>
                <span className="threshold-row">
                  <input type="range" min={MIN_K} max={MAX_K} value={s.k}
                    onChange={(e) => dispatch({ type: 'setK', k: +e.target.value })} aria-label="Allowed flow drops in a row" />
                  <output className="k-value">{s.k}</output>
                </span>
                <span>flow drop{s.k > 1 ? 's' : ''} in a row. Suction and pressure events raise the alarm immediately.</span>
              </label>
              )}
              {ruleKind === 'window' && (
                <div className="threshold">
                  <span>Alarm when at least</span>
                  <span className="threshold-row">
                    <input type="range" min="1" max={win.w} value={win.m} aria-label="Flow drops needed in the window"
                      onChange={(e) => setWin({ ...win, m: +e.target.value })} />
                    <output className="k-value">{win.m}</output>
                  </span>
                  <span>of the last</span>
                  <span className="threshold-row">
                    <input type="range" min="1" max="8" value={win.w} aria-label="Window length in readings"
                      onChange={(e) => { const w = +e.target.value; setWin({ w, m: Math.min(win.m, w) }); }} />
                    <output className="k-value">{win.w}</output>
                  </span>
                  <span>readings are flow drops. Suction and pressure events raise the alarm immediately.</span>
                  <span className="help">Minimal monitor: {dfa.states.length} states.</span>
                </div>
              )}
              {ruleKind === 'custom' && custom && (
                <div className="threshold">
                  <span>Alarm when the trace contains a match for</span>
                  <code className="rule-code">{custom.pattern}</code>
                  <span className="help">Compiled to {dfa.states.length} states. Edit it in the Rule compiler tab.</span>
                </div>
              )}
              <p className="help">Changing the rule re-evaluates every recorded reading.</p>

              <h2>Send an event</h2>
              <div className="event-buttons">
                {ALPHABET.map((a) => (
                  <button key={a} type="button" className={`event event-${a}`}
                    onClick={() => dispatch({ type: 'manual', reading: makeReading(KIND_FOR_EVENT[a]) })}>
                    <span>{EVENTS[a].name}</span>
                    <kbd>{a}</kbd>
                  </button>
                ))}
              </div>

              <button type="button" className="new-session" onClick={() => dispatch({ type: 'newSession' })}>
                Reset alarm and start a new session
              </button>
            </aside>
          </div>

          <section className="decides" aria-labelledby="decides-h">
            <div className="decides-head">
              <h2 id="decides-h">How the monitor decides</h2>
              {rule.kind === 'threshold' ? (
                <p className="lede">
                  The monitor stores a single value: the number of consecutive flow drops. Each state holds one value,
                  from q0 (none) to q{s.k} ({s.k}). A is the alarm state, and no transition leaves it.
                </p>
              ) : (
                <p className="lede">
                  Rule: {rule.title.toLowerCase()}. This monitor was {rule.kind === 'window' ? 'built by hand and then minimized' : 'compiled from the rule and minimized'},
                  so its {dfa.states.length} states are the fewest any DFA for this rule can have. A is the alarm, and nothing leads back out of it.
                </p>
              )}
            </div>

            <div className="decides-grid">
              <div className="paper">
                {rule.kind === 'threshold'
                  ? <StateDiagram dfa={dfa} current={current} lastStep={lastStep} />
                  : <GenericDiagram dfa={dfa} current={current} lastStep={lastStep} />}
              </div>
              <div className="panel explain">
                <h3>States visited</h3>
                <p className="path sym" aria-label="States visited so far">
                  {result.path.slice(Math.max(0, s.cursor - 11), s.cursor + 1).map((q, i) => (
                    <span key={i}>
                      {i === 0 && s.cursor > 11 && <span className="path-arrow">… </span>}
                      {i > 0 && <span className="path-arrow"> → </span>}
                      <span className={q === ALARM ? 'path-alarm' : ''}>{q}</span>
                    </span>
                  ))}
                </p>

                <TransitionTable dfa={dfa} current={current} lastStep={lastStep} />
              </div>
            </div>
          </section>

          <p className="help keys">Keyboard: d, r, s, p send an event. Left and right arrows step. Space plays the replay.</p>
        </>
      )}

      </main>

      <footer className="foot">
        <p>CS 6041 Track A project by Isha Minocha.</p>
      </footer>
    </div>
  );
}
