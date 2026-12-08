import { useMemo, useState } from 'react';
import { compileMonitor, equivalent, isomorphism, minimize } from '../lib/automata.js';
import { buildDFA } from '../lib/dfa.js';
import { buildWindowDFA, windowPattern } from '../lib/window.js';
import GenericDiagram from './GenericDiagram.jsx';
import TransitionTable from './TransitionTable.jsx';

const PRESETS = [
  { id: 'thr', label: 'Consecutive drops, k = 3', pattern: 'd{4} | s | p', compare: { kind: 'threshold', k: 3 } },
  { id: 'win', label: '3 drops in the last 5 readings', pattern: windowPattern(3, 5), compare: { kind: 'window', m: 3, w: 5 } },
  { id: 'pp', label: 'Two pressure events', pattern: 'p .* p', compare: { kind: 'none' } },
  { id: 'ds', label: 'Suction within 2 readings after a drop', pattern: 'd .? s', compare: { kind: 'none' } },
];

function handBuilt(cmp) {
  if (cmp.kind === 'threshold') {
    const dfa = buildDFA(cmp.k);
    return { dfa, min: dfa, label: `hand-built consecutive-drop DFA, k = ${cmp.k}` };
  }
  if (cmp.kind === 'window') {
    const dfa = buildWindowDFA(cmp.m, cmp.w);
    return { dfa, min: minimize(dfa), label: `hand-built window DFA, m = ${cmp.m}, w = ${cmp.w}` };
  }
  return null;
}

function tryCompile(pattern) {
  try {
    return { ok: true, result: compileMonitor(pattern) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

export default function CompilerTab({ onUse }) {
  const [draft, setDraft] = useState(PRESETS[0].pattern);
  const [pattern, setPattern] = useState(PRESETS[0].pattern);
  const [cmp, setCmp] = useState(PRESETS[0].compare);

  const out = useMemo(() => tryCompile(pattern), [pattern]);
  const hand = useMemo(() => handBuilt(cmp), [cmp]);

  const verdict = useMemo(() => {
    if (!out.ok || !hand) return null;
    const diff = equivalent(hand.dfa, out.result.monitor);
    if (diff) return { equal: false, diff };
    const iso = isomorphism(hand.min, out.result.monitor);
    return { equal: true, iso };
  }, [out, hand]);

  function choosePreset(p) {
    setDraft(p.pattern);
    setPattern(p.pattern);
    setCmp(p.compare);
  }

  const st = out.ok ? out.result.stats : null;

  return (
    <div className="compiler">
      <section aria-labelledby="comp-h">
        <h2 id="comp-h">Rule compiler</h2>
        <p className="lede">
          Write an alarm rule as a pattern of events. The compiler turns it into a monitor in four steps and
          checks the result against a hand-built machine. The monitor alarms as soon as the trace contains a
          match, so it recognizes Σ* (rule) Σ*.
        </p>

        <div className="presets-row">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" className={`chip${p.pattern === pattern ? ' chip-on' : ''}`}
              onClick={() => choosePreset(p)}>{p.label}</button>
          ))}
        </div>

        <form className="rule-form" onSubmit={(e) => { e.preventDefault(); setPattern(draft); }}>
          <label htmlFor="rule-input">Rule</label>
          <div className="trace-row">
            <input id="rule-input" className="sym" value={draft} onChange={(e) => setDraft(e.target.value)}
              aria-invalid={!out.ok && draft === pattern} aria-describedby="rule-help" spellCheck="false" />
            <button type="submit">Compile</button>
          </div>
          <p id="rule-help" className="help">
            Events <span className="sym">d r s p</span>, any event <span className="sym">.</span>, sets{' '}
            <span className="sym">[rs]</span>, grouping <span className="sym">( )</span>, union{' '}
            <span className="sym">|</span>, repetition <span className="sym">* + ? {'{n}'} {'{n,m}'}</span>.
          </p>
          {!out.ok && <p className="error">{out.error}</p>}
        </form>
      </section>

      {out.ok && (
        <>
          <ol className="pipeline" aria-label="Compilation stages">
            <li className="stage">
              <span className="stage-name">Rule</span>
              <span className="stage-num sym">{pattern.length > 22 ? `${pattern.slice(0, 20)}…` : pattern}</span>
              <span className="stage-note">parsed to a syntax tree</span>
            </li>
            <li className="stage">
              <span className="stage-name">Thompson NFA</span>
              <span className="stage-num">{st.nfaStates}</span>
              <span className="stage-note">states, {st.nfaEpsEdges} ε-moves, {st.nfaSymEdges} event moves</span>
            </li>
            <li className="stage">
              <span className="stage-name">Subset construction</span>
              <span className="stage-num">{st.dfaStates}</span>
              <span className="stage-note">DFA states, each a set of NFA states</span>
            </li>
            <li className="stage stage-final">
              <span className="stage-name">Hopcroft minimization</span>
              <span className="stage-num">{st.minStates}</span>
              <span className="stage-note">states in the minimal monitor, {st.hopcroftSplits} block splits</span>
            </li>
          </ol>

          <section className="compare panel" aria-labelledby="cmp-h">
            <h3 id="cmp-h">Check against a hand-built monitor</h3>
            <div className="compare-controls">
              <label>
                Compare with{' '}
                <select value={cmp.kind} onChange={(e) => {
                  const kind = e.target.value;
                  setCmp(kind === 'threshold' ? { kind, k: 3 } : kind === 'window' ? { kind, m: 3, w: 5 } : { kind });
                }}>
                  <option value="none">None</option>
                  <option value="threshold">consecutive-drop DFA</option>
                  <option value="window">window DFA</option>
                </select>
              </label>
              {cmp.kind === 'threshold' && (
                <label>k <input type="number" min="1" max="8" value={cmp.k}
                  onChange={(e) => setCmp({ ...cmp, k: Math.max(1, Math.min(8, +e.target.value || 1)) })} /></label>
              )}
              {cmp.kind === 'window' && (
                <>
                  <label>m <input type="number" min="1" max={cmp.w} value={cmp.m}
                    onChange={(e) => setCmp({ ...cmp, m: Math.max(1, Math.min(cmp.w, +e.target.value || 1)) })} /></label>
                  <label>w <input type="number" min="1" max="10" value={cmp.w}
                    onChange={(e) => { const w = Math.max(1, Math.min(10, +e.target.value || 1)); setCmp({ ...cmp, w, m: Math.min(cmp.m, w) }); }} /></label>
                </>
              )}
            </div>
            {hand && verdict && (verdict.equal ? (
              <div className="verdict-box verdict-box-ok">
                <p><strong>Equivalent.</strong> The compiled monitor accepts exactly the same traces as the {hand.label}.</p>
                <p>
                  Hand-built: {hand.dfa.states.length} states{hand.min !== hand.dfa ? `, ${hand.min.states.length} after minimization` : ''}.
                  Compiled: {st.minStates} states.{' '}
                  {verdict.iso ? 'They match state for state:' : 'No state-for-state match was found.'}
                </p>
                {verdict.iso && (
                  <p className="sym iso">
                    {Object.entries(verdict.iso).map(([a, b]) => `${a}↔${b}`).join('  ')}
                  </p>
                )}
              </div>
            ) : (
              <div className="verdict-box verdict-box-bad">
                <p><strong>Not equivalent.</strong> Shortest trace where they disagree:{' '}
                  <span className="sym">{verdict.diff.word || 'ε (the empty trace)'}</span>.</p>
                <p>It alarms under the {verdict.diff.acceptedBy === 'first' ? hand.label : 'compiled rule'} but not under the other.</p>
              </div>
            ))}
            {!hand && <p className="muted">Pick a hand-built monitor to check this rule against.</p>}
          </section>

          <div className="compiler-grid">
            <div className="paper">
              <GenericDiagram dfa={out.result.monitor} current={null} lastStep={null} />
            </div>
            <div className="panel">
              <TransitionTable dfa={out.result.monitor} current={null} lastStep={null} caption="Minimal monitor" />
              <button type="button" className="use-rule" onClick={() => onUse(pattern, out.result)}>
                Run this rule on the monitor
              </button>
              {out.result.monitor.start === 'A' && (
                <p className="error">This rule matches the empty trace, so the monitor raises the alarm before any reading.</p>
              )}
            </div>
          </div>

          <details className="stage-detail">
            <summary>Subset construction: {st.dfaStates} DFA states and the NFA states inside each</summary>
            <table className="ttable small">
              <thead>
                <tr><th scope="col">DFA state</th><th scope="col">NFA states</th>
                  {out.result.dfa.alphabet.map((a) => <th scope="col" key={a}><span className="sym">{a}</span></th>)}
                  <th scope="col">alarm</th></tr>
              </thead>
              <tbody>
                {out.result.dfa.states.slice(0, 60).map((q) => (
                  <tr key={q}>
                    <th scope="row" className="sym">{q}</th>
                    <td className="sym nfa-set">{'{'}{out.result.dfa.nfaSets[q].join(',') || '∅'}{'}'}</td>
                    {out.result.dfa.alphabet.map((a) => <td key={a} className="sym">{out.result.dfa.delta[q][a]}</td>)}
                    <td>{out.result.dfa.accepting.includes(q) ? 'yes' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {st.dfaStates > 60 && <p className="help">Showing the first 60 of {st.dfaStates} states.</p>}
          </details>

          <details className="stage-detail">
            <summary>Hopcroft minimization: which DFA states were merged</summary>
            <table className="ttable small">
              <thead><tr><th scope="col">Monitor state</th><th scope="col">Merged DFA states</th></tr></thead>
              <tbody>
                {out.result.monitor.states.map((q) => (
                  <tr key={q}>
                    <th scope="row" className="sym">{q}</th>
                    <td className="sym nfa-set">{out.result.min.blocks[out.result.monitor.renamedFrom[q]].join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </div>
  );
}
