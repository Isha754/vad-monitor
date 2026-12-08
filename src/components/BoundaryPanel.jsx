import { useState } from 'react';
import { accepts } from '../lib/dfa.js';
import {
  inMatchingLanguage, pumpingSplit, pump, pigeonholeWitness, compress,
} from '../lib/pumping.js';

function Verdict({ ok }) {
  return <span className={`verdict ${ok ? 'verdict-in' : 'verdict-out'}`}>{ok ? 'in L' : 'not in L'}</span>;
}

export default function BoundaryPanel({ dfa }) {
  const [p, setP] = useState(4);
  const [a, setA] = useState(1);
  const [b, setB] = useState(2);
  const [i, setI] = useState(2);

  const bb = Math.max(1, Math.min(b, p - Math.min(a, p - 1)));
  const aa = Math.min(a, p - bb);
  const split = pumpingSplit(p, aa, bb);
  const pumped = pump(split, i);

  const w = pigeonholeWitness(dfa);
  const wi = 'd'.repeat(w.i) + 'r'.repeat(w.i);
  const wj = 'd'.repeat(w.j) + 'r'.repeat(w.i);

  return (
    <section className="boundary" aria-labelledby="boundary-h">
      <h2 id="boundary-h">A language no DFA recognizes</h2>
      <p className="lede">
        For each fixed k, the alarm language is regular: the {dfa.states.length}-state DFA above recognizes it.
        The language <span className="nowrap">L = {'{'} dⁿrⁿ : n ≥ 1 {'}'}</span> is not regular: recognizing it requires
        matching the number of d's against the number of r's with no upper bound. This result concerns the
        language L only. L reuses the monitor's symbols but makes no claim about pump behavior, and it is not a
        documented pump failure mode.
      </p>

      <div className="boundary-grid">
        <div className="boundary-block">
          <h3>Pumping lemma, step by step</h3>
          <p>
            Suppose L is regular, with pumping length ℓ (usually written p; renamed here because p is the
            pressure event). Take s = d<sup>ℓ</sup>r<sup>ℓ</sup>, which is in L. The lemma says s = xyz with
            |xy| ≤ ℓ and |y| ≥ 1, and xy<sup>i</sup>z is in L for every i ≥ 0. Since |xy| ≤ ℓ, y consists only of d's.
            Pick any split allowed by the lemma and pump it.
          </p>

          <div className="sliders">
            <label>
              <span>ℓ (pumping length)</span>
              <input type="range" min="1" max="8" value={p}
                onChange={(e) => { const v = +e.target.value; setP(v); setA(Math.min(a, v - 1)); setB(Math.min(b, v)); }} />
              <output>{p}</output>
            </label>
            <label>
              <span>|x|</span>
              <input type="range" min="0" max={p - 1} value={aa}
                onChange={(e) => { const v = +e.target.value; setA(v); setB(Math.min(bb, p - v)); }} />
              <output>{aa}</output>
            </label>
            <label>
              <span>|y|</span>
              <input type="range" min="1" max={p - aa} value={bb} onChange={(e) => setB(+e.target.value)} />
              <output>{bb}</output>
            </label>
            <label>
              <span>i (copies of y)</span>
              <input type="range" min="0" max="3" value={i} onChange={(e) => setI(+e.target.value)} />
              <output>{i}</output>
            </label>
          </div>

          <div className="split" aria-label="split of s into x, y, z">
            {split.x && <span className="part part-x">{split.x}</span>}
            <span className="part part-y">{split.y}</span>
            <span className="part part-z">{split.z}</span>
          </div>
          <div className="split-key">
            <span><i className="sw sw-x" /> x</span>
            <span><i className="sw sw-y" /> y</span>
            <span><i className="sw sw-z" /> z</span>
          </div>

          <dl className="facts">
            <div><dt>s</dt><dd><code>{compress(split.s)}</code> <Verdict ok={inMatchingLanguage(split.s)} /></dd></div>
            <div><dt>xy<sup>{i}</sup>z</dt><dd><code>{compress(pumped)}</code> <Verdict ok={inMatchingLanguage(pumped)} /></dd></div>
          </dl>
          <p className="conclusion">
            {i === 1
              ? 'With i = 1 nothing changes. Try i = 0 or i = 2.'
              : `Pumping changes the number of d's to ${p + (i - 1) * bb} but leaves ${p} r's, so the string is not in L. Every split allowed by the lemma fails the same way, which contradicts the lemma. So L is not regular, and no DFA recognizes it.`}
          </p>
        </div>

        <div className="boundary-block">
          <h3>The same argument on this DFA</h3>
          <p>
            This DFA was built for the alarm language, not for L. Still, the argument applies to it as it does to any DFA.
            Feed it a run of d's. It has only {dfa.states.length} states, so among the {dfa.states.length + 1} prefixes
            ε, d, …, d<sup>{dfa.states.length}</sup>, two must end in the same state (pigeonhole). Here d<sup>{w.i}</sup> and
            d<sup>{w.j}</sup> both reach <code>{w.state}</code>.
          </p>
          <dl className="facts">
            <div>
              <dt><code>{compress(wi)}</code></dt>
              <dd><Verdict ok={inMatchingLanguage(wi)} /> DFA: {accepts(dfa, wi) ? 'alarm' : 'no alarm'}</dd>
            </div>
            <div>
              <dt><code>{compress(wj)}</code></dt>
              <dd><Verdict ok={inMatchingLanguage(wj)} /> DFA: {accepts(dfa, wj) ? 'alarm' : 'no alarm'}</dd>
            </div>
          </dl>
          <p className="conclusion">
            The DFA must give both strings the same answer, because it is in the same state when the r's begin.
            But one string is in L and the other is not, so this DFA does not recognize L. The same pigeonhole
            argument applies to every DFA, whatever its number of states.
          </p>
        </div>
      </div>
    </section>
  );
}
