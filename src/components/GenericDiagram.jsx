import { ALARM } from '../lib/dfa.js';
import { shortestTraces, formatTrace } from '../lib/monitor.js';

const R = 21;
const COL = 128;
const ROW = 76;
const MAX_STATES = 16;

// Draws any monitor DFA. Each state's column is its BFS distance from the start,
// and A always goes in the last column.
export default function GenericDiagram({ dfa, current, lastStep }) {
  if (dfa.states.length > MAX_STATES) {
    return (
      <p className="diagram-note">
        This monitor has {dfa.states.length} states, too many to draw clearly. The transition table shows all of them.
      </p>
    );
  }

  const reached = shortestTraces(dfa);
  const depth = new Map([[dfa.start, 0]]);
  const queue = [dfa.start];
  while (queue.length) {
    const q = queue.shift();
    for (const a of dfa.alphabet) {
      const t = dfa.delta[q][a];
      if (!depth.has(t)) { depth.set(t, depth.get(q) + 1); queue.push(t); }
    }
  }
  const hasA = dfa.states.includes(ALARM);
  const maxD = Math.max(0, ...dfa.states.filter((q) => q !== ALARM).map((q) => depth.get(q) ?? 0));
  if (hasA) depth.set(ALARM, maxD + 1);
  const cols = new Map();
  for (const q of dfa.states) {
    const d = depth.get(q) ?? 0;
    if (!cols.has(d)) cols.set(d, []);
    cols.get(d).push(q);
  }
  const maxRows = Math.max(...[...cols.values()].map((c) => c.length));
  const nCols = Math.max(...cols.keys()) + 1;
  const width = 90 + (nCols - 1) * COL + 70;
  const height = 70 + (maxRows - 1) * ROW + 70;
  const pos = new Map();
  for (const [d, qs] of cols) {
    const top = height / 2 - ((qs.length - 1) * ROW) / 2;
    qs.forEach((q, i) => pos.set(q, { x: 70 + d * COL, y: top + i * ROW }));
  }

  // combine edges that go between the same two states
  const groups = new Map();
  for (const q of dfa.states) {
    for (const a of dfa.alphabet) {
      const t = dfa.delta[q][a];
      const k = `${q}>${t}`;
      if (!groups.has(k)) groups.set(k, { from: q, to: t, syms: [] });
      groups.get(k).syms.push(a);
    }
  }

  const taken = (from, to) => lastStep && lastStep.from === from && lastStep.to === to;
  const edges = [];
  for (const { from, to, syms } of groups.values()) {
    const cls = `edge${taken(from, to) ? ' edge-taken' : ''}${to === ALARM && from !== ALARM ? ' edge-to-alarm' : ''}`;
    const marker = `url(#${taken(from, to) ? 'g-arrow-taken' : 'g-arrow'})`;
    const label = syms.join(',');
    const p = pos.get(from);
    if (from === to) {
      edges.push(
        <g key={`${from}>${to}`}>
          <path className={cls} markerEnd={marker}
            d={`M ${p.x - 10} ${p.y - R + 2} C ${p.x - 34} ${p.y - R - 42}, ${p.x + 34} ${p.y - R - 42}, ${p.x + 11} ${p.y - R + 1}`} />
          <text className="edge-label edge-label-small" x={p.x} y={p.y - R - 36}>{label}</text>
        </g>,
      );
      continue;
    }
    const q = pos.get(to);
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const len = Math.hypot(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    const reverse = groups.has(`${to}>${from}`);
    const back = dx < 0 || (dx === 0 && dy < 0);
    let bend = 0;
    if (reverse) bend = 22;
    if (back) bend = Math.max(bend, 26 + Math.min(60, Math.abs(dx) / 4));
    // curve edges so ones going backwards don't overlap the forward ones
    const nx = -uy;
    const ny = ux;
    const mx = (p.x + q.x) / 2 + nx * bend;
    const my = (p.y + q.y) / 2 + ny * bend;
    const sx = p.x + ux * R;
    const sy = p.y + uy * R;
    const ex = q.x - ux * (R + 4);
    const ey = q.y - uy * (R + 4);
    const lx = 0.25 * sx + 0.5 * mx + 0.25 * ex;
    const ly = 0.25 * sy + 0.5 * my + 0.25 * ey;
    edges.push(
      <g key={`${from}>${to}`}>
        <path className={cls} markerEnd={marker} d={`M ${sx} ${sy} Q ${mx} ${my}, ${ex} ${ey}`} />
        <text className="edge-label edge-label-small" x={lx + nx * 9} y={ly + ny * 9 + 4}>{label}</text>
      </g>,
    );
  }

  return (
    <svg className="diagram" viewBox={`0 0 ${width} ${height}`} role="img"
      aria-label={`Monitor with ${dfa.states.length} states. Current state ${current}.`}>
      <defs>
        <marker id="g-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" className="arrowhead" />
        </marker>
        <marker id="g-arrow-taken" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" className="arrowhead-taken" />
        </marker>
      </defs>
      <line className="edge" x1={pos.get(dfa.start).x - 58} y1={pos.get(dfa.start).y} x2={pos.get(dfa.start).x - R - 3}
        y2={pos.get(dfa.start).y} markerEnd="url(#g-arrow)" />
      {edges}
      {dfa.states.map((q) => {
        const { x, y } = pos.get(q);
        const alarm = q === ALARM;
        const active = q === current;
        const cls = alarm ? `node node-alarm${active ? ' node-alarm-active' : ''}` : `node${active ? ' node-active' : ''}`;
        return (
          <g key={q} className={cls}>
            <title>{`${q}: reached by ${formatTrace(reached[q] ?? '')}`}</title>
            <circle cx={x} cy={y} r={R} />
            {alarm && <circle cx={x} cy={y} r={R - 5} className="inner" />}
            <text className="node-label" x={x} y={y + 5}>{q}</text>
          </g>
        );
      })}
    </svg>
  );
}
