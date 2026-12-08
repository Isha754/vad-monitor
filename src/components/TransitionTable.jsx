import { ALARM, EVENTS } from '../lib/dfa.js';
import { shortestTraces, formatTrace } from '../lib/monitor.js';

export default function TransitionTable({ dfa, current, lastStep, caption, showReached = true }) {
  const reached = showReached ? shortestTraces(dfa) : null;
  return (
    <table className="ttable">
      <caption>{caption || (dfa.k ? `Transition table δ for k = ${dfa.k}` : 'Transition table δ')}</caption>
      <thead>
        <tr>
          <th scope="col">State</th>
          {dfa.alphabet.map((a) => (
            <th scope="col" key={a} title={EVENTS[a].name}>
              <span className="sym">{a}</span>
              <span className="th-name">{EVENTS[a].short}</span>
            </th>
          ))}
          {reached && (
            <th scope="col" className="reached-h" title="The shortest trace that leaves the monitor in this state">
              <span className="th-name">shortest input to reach</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {dfa.states.map((q) => {
          const rowCls = [q === current ? 'row-current' : '', q === ALARM ? 'row-alarm' : ''].join(' ');
          return (
            <tr key={q} className={rowCls}>
              <th scope="row">
                {q === dfa.start && <span className="mark" title="start state">→</span>}
                <span className="sym">{q}</span>
                {q === ALARM && <span className="mark" title="accepting (alarm) state">*</span>}
              </th>
              {dfa.alphabet.map((a) => {
                const to = dfa.delta[q][a];
                const hit = lastStep && lastStep.from === q && lastStep.symbol === a;
                return (
                  <td key={a} className={`${hit ? 'cell-taken' : ''}${to === ALARM ? ' cell-alarm' : ''}`}>
                    <span className="sym">{to}</span>
                  </td>
                );
              })}
              {reached && <td className="reached sym">{q in reached ? formatTrace(reached[q]) : 'unreachable'}</td>}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
