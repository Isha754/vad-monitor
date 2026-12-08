// Fake pump readings for the demo. The numbers and limits are made up so the
// rules are easy to see, they are not from a real device.

export const LIMITS = {
  lowFlow: 3.0, // L/min, below this counts as a flow drop (d)
  highPressure: 120, // mmHg, above this counts as a pressure event (p)
};

export const FLOW_RANGE = [0, 7];
export const PRESSURE_RANGE = [40, 160];

// Turn a reading into an event letter.
// Check suction first, then pressure, then flow drop, otherwise it's a recovery.
export function classify(reading) {
  if (reading.suction) return 's';
  if (reading.pressure > LIMITS.highPressure) return 'p';
  if (reading.flow < LIMITS.lowFlow) return 'd';
  return 'r';
}

const round1 = (x) => Math.round(x * 10) / 10;

// Make a reading of a certain kind. You can pass in rand so tests get the same numbers.
export function makeReading(kind, rand = Math.random) {
  const j = (lo, span) => lo + rand() * span;
  let r;
  switch (kind) {
    case 'low':
      r = { flow: j(1.8, 0.9), pressure: j(70, 10) };
      break;
    case 'suction':
      r = { flow: j(0.5, 0.6), pressure: j(66, 10), suction: true };
      break;
    case 'pressure':
      r = { flow: j(4.0, 0.6), pressure: j(128, 16) };
      break;
    default:
      r = { flow: j(4.6, 0.9), pressure: j(78, 14) };
  }
  const reading = { kind, flow: round1(r.flow), pressure: Math.round(r.pressure), suction: !!r.suction };
  return { ...reading, event: classify(reading) };
}

// Buttons for events the user can trigger. Each one adds readings to a queue,
// and once the queue is empty the pump goes back to normal.
export const SCENARIOS = [
  { id: 'dip', label: 'Brief flow dip', detail: '2 flow drops, then recovery', kinds: ['low', 'low'] },
  { id: 'sustained', label: 'Sustained low flow', detail: '6 flow drops in a row', kinds: Array(6).fill('low') },
  { id: 'suction', label: 'Suction', detail: 'One suction reading', kinds: ['suction'] },
  { id: 'spike', label: 'Pressure spike', detail: 'One pressure event', kinds: ['pressure'] },
];

export function formatReading(r) {
  return `${r.flow.toFixed(1)} L/min, ${r.pressure} mmHg${r.suction ? ', suction' : ''}`;
}
