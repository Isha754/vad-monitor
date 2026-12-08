import { useMemo, useState } from 'react';
import { buildWindowDFA } from '../lib/window.js';
import { minimize } from '../lib/automata.js';

// Plots how many states the minimal window DFA needs as w grows.
// Computed live (build the DFA, then minimize). Also shows the "m drops in a row"
// rule for comparison.

const W_MAX = 12;
const cache = new Map();
function minimalSize(m, w) {
  const key = `${m},${w}`;
  if (!cache.has(key)) cache.set(key, minimize(buildWindowDFA(m, w)).states.length);
  return cache.get(key);
}
function binom(n, r) {
  if (r < 0 || r > n) return 0;
  let x = 1;
  for (let i = 1; i <= r; i++) x = (x * (n - r + i)) / i;
  return Math.round(x);
}
function niceMax(v) {
  const steps = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  for (const s of steps) if (v <= s * 5) return { max: Math.ceil(v / s) * s, step: s };
  return { max: v, step: v / 5 };
}

const COLOR_WIN = '#2f6bf0';
const COLOR_RUN = '#d9661f';

const VW = 720;
const VH = 340;
const PAD = { l: 52, r: 132, t: 16, b: 46 };

export default function SizeChart() {
  const [m, setM] = useState(3);
  const [hover, setHover] = useState(null);

  const rows = useMemo(() => {
    const out = [];
    for (let w = m; w <= W_MAX; w++) {
      out.push({ w, windowStates: minimalSize(m, w), runStates: minimalSize(m, m), formula: binom(w, m - 1) + 1 });
    }
    return out;
  }, [m]);

  const matches = rows.filter((r) => r.windowStates === r.formula).length;
  const last = rows[rows.length - 1];
  const { max: yMax, step: yStep } = niceMax(Math.max(...rows.map((r) => r.windowStates)));

  const plotW = VW - PAD.l - PAD.r;
  const plotH = VH - PAD.t - PAD.b;
  const x = (w) => PAD.l + ((w - 1) / (W_MAX - 1)) * plotW;
  const y = (v) => PAD.t + plotH - (v / yMax) * plotH;
  const ticks = [];
  for (let t = 0; t <= yMax; t += yStep) ticks.push(t);

  const pathOf = (key) => rows.map((r, i) => `${i ? 'L' : 'M'} ${x(r.w)} ${y(r[key])}`).join(' ');
  const hoverRow = hover === null ? null : rows.find((r) => r.w === hover);

  function onMove(e) {
    const svg = e.currentTarget.ownerSVGElement || e.currentTarget;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const w = Math.round(1 + ((p.x - PAD.l) / plotW) * (W_MAX - 1));
    setHover(w >= m && w <= W_MAX ? w : null);
  }

  // stop the labels at the end from overlapping
  let labWin = y(last.windowStates);
  let labRun = y(last.runStates);
  if (Math.abs(labWin - labRun) < 30) {
    const mid = (labWin + labRun) / 2;
    labWin = mid - 15;
    labRun = mid + 15;
  }

  return (
    <div className="sizechart">
      <section aria-labelledby="size-h">
        <h2 id="size-h">Minimal monitor size by rule</h2>
        <p className="lede">
          Both rules count m flow drops. The consecutive rule requires them in a row (the consecutive rule with
          k = m − 1); the window rule requires at least m within the last w readings. Each point is the number of states in the minimal DFA for that rule,
          computed live by constructing the monitor and minimizing it.
        </p>
      </section>

      <div className="panel size-panel">
        <div className="size-controls">
          <label>
            Flow drops needed, m
            <input type="range" min="1" max="6" value={m} onChange={(e) => { setM(+e.target.value); setHover(null); }} />
            <output className="k-value">{m}</output>
          </label>
          <div className="size-legend" aria-hidden="true">
            <span><i style={{ background: COLOR_WIN }} /> at least {m} in the last w readings</span>
            <span><i style={{ background: COLOR_RUN }} /> {m} in a row</span>
          </div>
        </div>

        <div className="size-plot">
          <svg viewBox={`0 0 ${VW} ${VH}`} role="img"
            aria-label={`Minimal monitor size for m = ${m}. The window rule grows from ${rows[0].windowStates} to ${last.windowStates} states as w goes from ${m} to ${W_MAX}; the consecutive rule stays at ${last.runStates} states.`}>
            {ticks.map((t) => (
              <g key={t}>
                <line className="grid" x1={PAD.l} x2={PAD.l + plotW} y1={y(t)} y2={y(t)} />
                <text className="tick" x={PAD.l - 8} y={y(t) + 4} textAnchor="end">{t}</text>
              </g>
            ))}
            {Array.from({ length: W_MAX }, (_, i) => i + 1).map((w) => (
              <text key={w} className={`tick${w < m ? ' tick-off' : ''}`} x={x(w)} y={PAD.t + plotH + 18} textAnchor="middle">{w}</text>
            ))}
            <text className="axis-title" x={PAD.l + plotW / 2} y={VH - 6} textAnchor="middle">window length w (readings)</text>
            <text className="axis-title" x={14} y={PAD.t + plotH / 2} textAnchor="middle"
              transform={`rotate(-90 14 ${PAD.t + plotH / 2})`}>states in minimal DFA</text>

            {hoverRow && (
              <line className="crosshair" x1={x(hoverRow.w)} x2={x(hoverRow.w)} y1={PAD.t} y2={PAD.t + plotH} />
            )}

            <path d={pathOf('runStates')} fill="none" stroke={COLOR_RUN} strokeWidth="2" />
            <path d={pathOf('windowStates')} fill="none" stroke={COLOR_WIN} strokeWidth="2" />
            {rows.map((r) => (
              <g key={r.w}>
                <circle cx={x(r.w)} cy={y(r.runStates)} r={hover === r.w ? 5 : 4} fill={COLOR_RUN} stroke="#fff" strokeWidth="2" />
                <circle cx={x(r.w)} cy={y(r.windowStates)} r={hover === r.w ? 5 : 4} fill={COLOR_WIN} stroke="#fff" strokeWidth="2" />
              </g>
            ))}

            <text className="end-label" x={x(W_MAX) + 10} y={labWin + 4}>
              <tspan className="end-value">{last.windowStates}</tspan> in last w
            </text>
            <text className="end-label" x={x(W_MAX) + 10} y={labRun + 4}>
              <tspan className="end-value">{last.runStates}</tspan> in a row
            </text>

            <rect x={PAD.l} y={PAD.t} width={plotW} height={plotH} fill="transparent"
              onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
          </svg>

          {hoverRow && (
            <div className="size-tip" style={{ left: `${(x(hoverRow.w) / VW) * 100}%` }} role="status">
              <div className="tip-head">w = {hoverRow.w}</div>
              <div><i style={{ background: COLOR_WIN }} /><strong>{hoverRow.windowStates}</strong> states, at least {m} in last {hoverRow.w}</div>
              <div><i style={{ background: COLOR_RUN }} /><strong>{hoverRow.runStates}</strong> states, {m} in a row</div>
              <div className="tip-note">C({hoverRow.w}, {m - 1}) + 1 = {hoverRow.formula}</div>
            </div>
          )}
        </div>

        <p className={`size-check${matches === rows.length ? '' : ' size-check-bad'}`}>
          {matches === rows.length
            ? `Every point shown matches C(w, m − 1) + 1 (${matches} of ${rows.length}). This is an observed pattern, checked by computation up to w = 14, not a proof.`
            : `Only ${matches} of ${rows.length} points match C(w, m − 1) + 1.`}
        </p>

        <details className="stage-detail size-table">
          <summary>Show the numbers as a table</summary>
          <table className="ttable small">
            <thead>
              <tr><th scope="col">w</th><th scope="col">at least {m} in last w</th><th scope="col">{m} in a row</th><th scope="col">C(w, {m - 1}) + 1</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.w}><th scope="row">{r.w}</th><td>{r.windowStates}</td><td>{r.runStates}</td><td>{r.formula}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
      </div>
    </div>
  );
}
