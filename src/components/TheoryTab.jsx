import { useState } from 'react';
import { ALPHABET, EVENTS, alarmRegex, parseTrace } from '../lib/dfa.js';
import { LIMITS } from '../lib/pump.js';
import BoundaryPanel from './BoundaryPanel.jsx';

const READING_RULE = {
  d: `flow below ${LIMITS.lowFlow.toFixed(1)} L/min`,
  r: `flow at or above ${LIMITS.lowFlow.toFixed(1)} L/min, no other event (normal flow)`,
  s: 'pump reports suction',
  p: `pressure above ${LIMITS.highPressure} mmHg`,
};

export default function TheoryTab({ dfa, minimal, onLoadTrace, activeRule }) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const k = dfa.k;

  function submit(e) {
    e.preventDefault();
    const parsed = parseTrace(draft);
    if (!parsed.ok) { setError(parsed.error); return; }
    if (!parsed.word) { setError('Enter at least one event.'); return; }
    setError('');
    onLoadTrace(parsed.word);
  }

  return (
    <div className="theory">
      <section className="spec-block" aria-labelledby="spec-h">
        <h2 id="spec-h">The monitor as a DFA</h2>
        <p className="lede">
          The formal definition of the monitor for the current threshold, k = {k}.
        </p>
        {activeRule && activeRule.kind !== 'threshold' && (
          <p className="rule-note">
            The Monitor tab is currently running a different rule ({activeRule.title.toLowerCase()}). This page
            describes the consecutive-drop rule with k = {k}.
          </p>
        )}

        <div className="spec-grid">
          <div>
            <h3>Alphabet</h3>
            <table className="alpha">
              <tbody>
                {ALPHABET.map((a) => (
                  <tr key={a}>
                    <th scope="row" className="sym">{a}</th>
                    <td>{EVENTS[a].name}</td>
                    <td className="muted">{READING_RULE[a]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="help">Each pump reading maps to exactly one symbol, checked in the order s, p, d, r.</p>
          </div>

          <div>
            <h3>Machine</h3>
            <dl className="spec">
              <div><dt>States</dt><dd className="sym">Q = {'{'}q0, …, q{k}, A{'}'}, |Q| = {k + 2}</dd></div>
              <div><dt>Start</dt><dd className="sym">q0</dd></div>
              <div><dt>Accepting</dt><dd><span className="sym">F = {'{'}A{'}'}</span> (the alarm)</dd></div>
              <div><dt>Language</dt><dd className="sym">{alarmRegex(k)}</dd></div>
              <div><dt>Minimal</dt><dd>{minimal
                ? <>Yes. For i &lt; j ≤ {k}, the suffix d<sup>{k + 1}−j</sup> sends q<sub>j</sub> to A but not q<sub>i</sub>, and A is the only accepting state, so no two states can be merged (Myhill-Nerode).</>
                : 'No'}</dd></div>
            </dl>
            <h3>Transitions</h3>
            <ul className="rules sym">
              <li>δ(q<sub>i</sub>, d) = q<sub>i+1</sub> for 0 ≤ i &lt; {k}, and δ(q<sub>{k}</sub>, d) = A</li>
              <li>δ(q<sub>i</sub>, r) = q<sub>0</sub> for 0 ≤ i ≤ {k}</li>
              <li>δ(q<sub>i</sub>, s) = δ(q<sub>i</sub>, p) = A for 0 ≤ i ≤ {k}</li>
              <li>δ(A, x) = A for every x in Σ</li>
            </ul>
          </div>

          <div>
            <h3>Invariant</h3>
            <p>
              Claim: if δ*(q<sub>0</sub>, w) ≠ A, then δ*(q<sub>0</sub>, w) = q<sub>j</sub>, where j is the length of the
              run of d's at the end of w.
            </p>
            <p>
              Proof by induction on |w|. Base: the empty trace is in q<sub>0</sub> and ends with no d's. Step: suppose w
              leaves the DFA in q<sub>j</sub> with a trailing run of j. Reading d gives q<sub>j+1</sub> and a run of j + 1
              when j &lt; {k}, or A when j = {k}. Reading r gives q<sub>0</sub> and a run of 0. Reading s or p gives A, where
              the claim says nothing. The Monitor tab checks this at every step.
            </p>
            <h3>Why the alarm state is absorbing</h3>
            <p>
              The alarm rule is a safety property: every trace that violates it has a finite bad prefix, a prefix
              that no continuation can repair. The DFA accepts exactly the bad prefixes, and every extension of a bad
              prefix is also bad, so A needs no transition to any other state.
            </p>
            <p className="cite">
              B. Alpern and F. B. Schneider, "Recognizing Safety and Liveness," <em>Distributed Computing</em> 2(3):117–126, 1987.
            </p>
          </div>
        </div>

        <form className="trace-form" onSubmit={submit}>
          <label htmlFor="trace-input">Test a symbolic trace on the monitor</label>
          <div className="trace-row">
            <input id="trace-input" className="sym" value={draft} placeholder="d d r d d d"
              onChange={(e) => setDraft(e.target.value)} aria-invalid={!!error} aria-describedby="trace-err" />
            <button type="submit">Load on monitor</button>
          </div>
          {error && <p id="trace-err" className="error">{error}</p>}
          <p className="help">Each symbol becomes a matching simulated reading, and the monitor tab opens at the start of the trace.</p>
        </form>
      </section>

      <BoundaryPanel dfa={dfa} />
    </div>
  );
}
