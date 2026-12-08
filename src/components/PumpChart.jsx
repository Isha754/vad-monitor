import { useEffect, useRef, useState } from 'react';
import { LIMITS, FLOW_RANGE, PRESSURE_RANGE } from '../lib/pump.js';
import { EVENTS } from '../lib/dfa.js';

const STEP = 16;
const PAD_L = 56;
const PAD_R = 24;
const H = 268;
const FLOW_LANE = [22, 122];
const PRES_LANE = [158, 248];

const scale = ([lo, hi], [top, bottom]) => (v) =>
  bottom - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (bottom - top);

// Chart of flow and pressure, one column per reading.
export default function PumpChart({ readings, cursor, alarmAt, onSeek }) {
  const wrap = useRef(null);
  const [boxW, setBoxW] = useState(680);
  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => setBoxW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const n = readings.length;
  const width = Math.max(boxW, PAD_L + PAD_R + Math.max(n, 1) * STEP);
  const x = (i) => PAD_L + i * STEP + STEP / 2;
  const fy = scale(FLOW_RANGE, FLOW_LANE);
  const py = scale(PRESSURE_RANGE, PRES_LANE);
  const fyr = (r) => fy(r.flow);
  const pyr = (r) => py(r.pressure);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const target = PAD_L + cursor * STEP - el.clientWidth * 0.75;
    el.scrollLeft = Math.max(0, target);
  }, [cursor, n]);

  const line = (ys, from, to) =>
    readings.slice(from, to).map((r, j) => `${x(from + j)},${ys(r)}`).join(' ');

  const past = cursor;
  const alarmOn = alarmAt !== null && alarmAt < cursor;

  return (
    <div className="chart-wrap" ref={wrap}>
      <svg className="chart" width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="img"
        aria-label={`Flow and pressure strip chart, ${n} readings, showing reading ${cursor}.`}>
        {/* red band once the alarm is on (it stays on) */}
        {alarmOn && (
          <rect className="alarm-band" x={x(alarmAt) - STEP / 2} y={8}
            width={Math.max(STEP, (cursor - alarmAt) * STEP)} height={H - 16} />
        )}

        <text className="lane-label" x={8} y={FLOW_LANE[0] + 4}>Flow</text>
        <text className="lane-unit" x={8} y={FLOW_LANE[0] + 18}>L/min</text>
        <text className="lane-label" x={8} y={PRES_LANE[0] + 4}>Pressure</text>
        <text className="lane-unit" x={8} y={PRES_LANE[0] + 18}>mmHg</text>

        <line className="limit" x1={PAD_L} x2={width - PAD_R} y1={fy(LIMITS.lowFlow)} y2={fy(LIMITS.lowFlow)} />
        <text className="limit-label" x={PAD_L + 4} y={fy(LIMITS.lowFlow) + 14}>low-flow limit {LIMITS.lowFlow.toFixed(1)}</text>
        <line className="limit" x1={PAD_L} x2={width - PAD_R} y1={py(LIMITS.highPressure)} y2={py(LIMITS.highPressure)} />
        <text className="limit-label" x={PAD_L + 4} y={py(LIMITS.highPressure) - 6}>pressure limit {LIMITS.highPressure}</text>

        {n > 0 && (
          <>
            <polyline className="trace trace-flow" points={line(fyr, 0, past)} />
            <polyline className="trace trace-pres" points={line(pyr, 0, past)} />
            <polyline className="trace trace-future" points={line(fyr, Math.max(0, past - 1), n)} />
            <polyline className="trace trace-future" points={line(pyr, Math.max(0, past - 1), n)} />
          </>
        )}

        {readings.map((r, i) => {
          const future = i >= cursor;
          const cls = `pt pt-${r.event}${future ? ' pt-future' : ''}`;
          const hl = r.event === 'p' ? 'pres' : 'flow';
          return (
            <g key={i}>
              <circle className={`${cls}${hl === 'flow' ? ' pt-hl' : ''}`} cx={x(i)} cy={fyr(r)} r={r.event === 'r' ? 2.5 : 4} />
              <circle className={`${cls}${hl === 'pres' ? ' pt-hl' : ''}`} cx={x(i)} cy={pyr(r)} r={r.event === 'p' ? 4 : 2.5} />
              <rect className="hit" x={x(i) - STEP / 2} y={0} width={STEP} height={H}
                onClick={() => onSeek(i + 1)}>
                <title>{`Reading ${i + 1}: ${r.flow.toFixed(1)} L/min, ${r.pressure} mmHg (${EVENTS[r.event].name.toLowerCase()})`}</title>
              </rect>
            </g>
          );
        })}

        {cursor > 0 && (
          <line className="cursor" x1={x(cursor - 1)} x2={x(cursor - 1)} y1={10} y2={H - 10} />
        )}
      </svg>
    </div>
  );
}
