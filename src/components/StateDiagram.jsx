import { ALARM } from '../lib/dfa.js';

const R = 24;
const GAP = 112;
const X0 = 78;

// Layout: q0..qk in a row with A in the middle underneath.
// d edges go left to right, r edges curve back to q0 over the top,
// and s/p edges go down to A.
export default function StateDiagram({ dfa, current, lastStep }) {
  const k = dfa.k;
  const n = k + 1;
  const rowY = 34 + 30 + 16 * k + R;
  const width = X0 * 2 + (n - 1) * GAP;
  const x = (i) => X0 + i * GAP;
  const ax = (x(0) + x(k)) / 2;
  const ay = rowY + 150;
  const height = ay + R + 70;

  const taken = (from, to) => lastStep && lastStep.from === from && lastStep.to === to;
  const edgeCls = (from, to) => `edge${taken(from, to) ? ' edge-taken' : ''}`;
  const marker = (from, to) => `url(#${taken(from, to) ? 'arrow-taken' : 'arrow'})`;

  const nodes = [];
  const edges = [];

  for (let i = 0; i <= k; i++) {
    const q = `q${i}`;
    const cx = x(i);

    // d edge
    if (i < k) {
      edges.push(
        <g key={`d${i}`}>
          <line className={edgeCls(q, `q${i + 1}`)} x1={cx + R} y1={rowY} x2={x(i + 1) - R - 3} y2={rowY}
            markerEnd={marker(q, `q${i + 1}`)} />
          <text className="edge-label" x={(cx + x(i + 1)) / 2} y={rowY - 8}>d</text>
        </g>,
      );
    }

    // r edge back to q0
    if (i === 0) {
      edges.push(
        <g key="r0">
          <path className={edgeCls('q0', 'q0')}
            d={`M ${cx - 14} ${rowY - R + 4} C ${cx - 62} ${rowY - 70}, ${cx - 70} ${rowY + 10}, ${cx - R - 2} ${rowY + 6}`}
            markerEnd={marker('q0', 'q0')} />
          <text className="edge-label" x={cx - 58} y={rowY - 34}>r</text>
        </g>,
      );
    } else {
      const h = 30 + 16 * i;
      const ex = x(0) + 14;
      edges.push(
        <g key={`r${i}`}>
          <path className={edgeCls(q, 'q0')}
            d={`M ${cx} ${rowY - R} C ${cx} ${rowY - R - h}, ${ex} ${rowY - R - h}, ${ex} ${rowY - R - 5}`}
            markerEnd={marker(q, 'q0')} />
          <text className="edge-label" x={(cx + ex) / 2} y={rowY - R - h * 0.75 - 4}>r</text>
        </g>,
      );
    }

    // edge to alarm
    const dx = ax - cx;
    const dy = ay - rowY;
    const len = Math.hypot(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    const sx = cx + ux * R;
    const sy = rowY + uy * R;
    const tx = ax - ux * (R + 7);
    const ty = ay - uy * (R + 7);
    edges.push(
      <g key={`a${i}`}>
        <line className={`${edgeCls(q, ALARM)} edge-to-alarm`} x1={sx} y1={sy} x2={tx} y2={ty}
          markerEnd={marker(q, ALARM)} />
        <text className="edge-label edge-label-small"
          x={sx + dx * 0.32 + (ux > 0.05 ? -8 : 8)} y={sy + dy * 0.32}
          style={{ textAnchor: ux > 0.05 ? 'end' : 'start' }}>
          {i === k ? 'd,s,p' : 's,p'}
        </text>
      </g>,
    );

    const active = current === q;
    nodes.push(
      <g key={q} className={`node${active ? ' node-active' : ''}`}>
        <circle cx={cx} cy={rowY} r={R} />
        <text className="node-label" x={cx} y={rowY + 5}>{q}</text>
        <text className="node-caption" x={cx} y={rowY + R + 18}>
          {i === 0 ? 'no drops' : `${i} drop${i > 1 ? 's' : ''}`}
        </text>
      </g>,
    );
  }

  // start arrow
  edges.push(
    <g key="start">
      <line className="edge" x1={X0 - 70} y1={rowY + 30} x2={X0 - R + 2} y2={rowY + 8} markerEnd="url(#arrow)" />
      <text className="edge-label edge-label-small" x={X0 - 70} y={rowY + 46} style={{ textAnchor: 'start' }}>start</text>
    </g>,
  );

  // alarm self-loop
  edges.push(
    <g key="aloop">
      <path className={edgeCls(ALARM, ALARM)}
        d={`M ${ax - 14} ${ay + R - 4} C ${ax - 40} ${ay + R + 46}, ${ax + 40} ${ay + R + 46}, ${ax + 16} ${ay + R}`}
        markerEnd={marker(ALARM, ALARM)} />
      <text className="edge-label" x={ax} y={ay + R + 52}>d, r, s, p</text>
    </g>,
  );

  const alarmActive = current === ALARM;

  return (
    <svg className="diagram" viewBox={`0 0 ${width} ${height}`} role="img"
      aria-label={`DFA for threshold ${k}: states q0 to q${k} and alarm state A. Current state ${current}.`}>
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" className="arrowhead" />
        </marker>
        <marker id="arrow-taken" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" className="arrowhead-taken" />
        </marker>
      </defs>
      {edges}
      {nodes}
      <g className={`node node-alarm${alarmActive ? ' node-alarm-active' : ''}`}>
        <circle cx={ax} cy={ay} r={R} />
        <circle cx={ax} cy={ay} r={R - 5} className="inner" />
        <text className="node-label" x={ax} y={ay + 5}>A</text>
        <text className="node-caption" x={ax + R + 10} y={ay + 5} style={{ textAnchor: 'start' }}>alarm (absorbing)</text>
      </g>
    </svg>
  );
}
