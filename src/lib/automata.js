// Rule compiler: regex -> NFA -> DFA -> minimal DFA.
//
//   thompson(ast)           builds an NFA from the parsed regex (Thompson's construction)
//   subsetConstruction(nfa) turns the NFA into a DFA, the empty set becomes a dead state
//   hopcroft(dfa)           minimizes the DFA (Hopcroft-style partition refinement,
//                           but it loops over every block so it isn't the full n log n version)
//   canonicalize(dfa)       renames states in BFS order as q0, q1, ... and calls the alarm A
//   equivalent(a, b)        returns null if the two DFAs match, otherwise the shortest trace
//                           where they disagree
//   isomorphism(a, b)       matches up the states of two equivalent minimal DFAs
//   compileMonitor(pattern) makes a monitor that alarms once the pattern shows up anywhere
//                           in the trace (so the language is Σ* pattern Σ*)

import { parseRegex, SIGMA } from './regex.js';

// ---------- Thompson NFA ----------

export function thompson(ast) {
  const edges = []; // edges[q] = [{ on: symbol | null, to }]
  const newState = () => { edges.push([]); return edges.length - 1; };
  const add = (from, on, to) => edges[from].push({ on, to });

  function build(node) {
    switch (node.type) {
      case 'sym': {
        const s = newState();
        const t = newState();
        for (const a of node.set) add(s, a, t);
        return [s, t];
      }
      case 'eps': {
        const s = newState();
        const t = newState();
        add(s, null, t);
        return [s, t];
      }
      case 'empty': {
        return [newState(), newState()];
      }
      case 'cat': {
        let [s, t] = build(node.parts[0]);
        for (const part of node.parts.slice(1)) {
          const [s2, t2] = build(part);
          add(t, null, s2);
          t = t2;
        }
        return [s, t];
      }
      case 'alt': {
        const s = newState();
        const t = newState();
        for (const part of node.parts) {
          const [s2, t2] = build(part);
          add(s, null, s2);
          add(t2, null, t);
        }
        return [s, t];
      }
      case 'star': {
        const s = newState();
        const t = newState();
        const [s2, t2] = build(node.x);
        add(s, null, s2);
        add(s, null, t);
        add(t2, null, s2);
        add(t2, null, t);
        return [s, t];
      }
      default:
        throw new Error(`unknown node ${node.type}`);
    }
  }

  const [start, accept] = build(ast);
  const epsEdges = edges.reduce((n, es) => n + es.filter((e) => e.on === null).length, 0);
  const symEdges = edges.reduce((n, es) => n + es.filter((e) => e.on !== null).length, 0);
  return { size: edges.length, start, accept, edges, epsEdges, symEdges };
}

function epsClosure(nfa, set) {
  const out = new Set(set);
  const stack = [...set];
  while (stack.length) {
    const q = stack.pop();
    for (const e of nfa.edges[q]) {
      if (e.on === null && !out.has(e.to)) { out.add(e.to); stack.push(e.to); }
    }
  }
  return out;
}

export function nfaAccepts(nfa, word) {
  let cur = epsClosure(nfa, [nfa.start]);
  for (const a of word) {
    const next = new Set();
    for (const q of cur) for (const e of nfa.edges[q]) if (e.on === a) next.add(e.to);
    cur = epsClosure(nfa, next);
  }
  return cur.has(nfa.accept);
}

// ---------- subset construction ----------

export function subsetConstruction(nfa, alphabet = SIGMA) {
  const key = (set) => [...set].sort((a, b) => a - b).join(',');
  const start = epsClosure(nfa, [nfa.start]);
  const names = new Map([[key(start), 0]]);
  const sets = [start];
  const delta = [];
  for (let i = 0; i < sets.length; i++) {
    const row = {};
    for (const a of alphabet) {
      const move = new Set();
      for (const q of sets[i]) for (const e of nfa.edges[q]) if (e.on === a) move.add(e.to);
      const next = epsClosure(nfa, move);
      const k = key(next);
      if (!names.has(k)) { names.set(k, sets.length); sets.push(next); }
      row[a] = names.get(k);
    }
    delta.push(row);
  }
  const states = sets.map((_, i) => `S${i}`);
  return {
    states,
    alphabet: [...alphabet],
    start: 'S0',
    accepting: sets.map((s, i) => (s.has(nfa.accept) ? `S${i}` : null)).filter(Boolean),
    delta: Object.fromEntries(delta.map((row, i) => [
      `S${i}`, Object.fromEntries(Object.entries(row).map(([a, j]) => [a, `S${j}`])),
    ])),
    nfaSets: Object.fromEntries(sets.map((s, i) => [`S${i}`, [...s].sort((a, b) => a - b)])),
  };
}

// ---------- remove unreachable states ----------

export function reachable(dfa) {
  const seen = new Set([dfa.start]);
  const queue = [dfa.start];
  while (queue.length) {
    const q = queue.shift();
    for (const a of dfa.alphabet) {
      const t = dfa.delta[q][a];
      if (!seen.has(t)) { seen.add(t); queue.push(t); }
    }
  }
  return {
    ...dfa,
    states: dfa.states.filter((q) => seen.has(q)),
    accepting: dfa.accepting.filter((q) => seen.has(q)),
    delta: Object.fromEntries(Object.entries(dfa.delta).filter(([q]) => seen.has(q))),
  };
}

// ---------- Hopcroft minimization ----------

export function hopcroft(input) {
  const dfa = reachable(input);
  const n = dfa.states.length;
  const idx = new Map(dfa.states.map((q, i) => [q, i]));
  const acc = new Set(dfa.accepting.map((q) => idx.get(q)));
  const inv = dfa.alphabet.map(() => Array.from({ length: n }, () => []));
  dfa.alphabet.forEach((a, ai) => {
    dfa.states.forEach((q, i) => inv[ai][idx.get(dfa.delta[q][a])].push(i));
  });

  const F = [...acc];
  const NF = [...Array(n).keys()].filter((i) => !acc.has(i));
  let partition = [F, NF].filter((b) => b.length).map((b) => new Set(b));
  const work = [];
  if (F.length && NF.length) work.push(new Set(F.length <= NF.length ? F : NF));
  else if (partition.length) work.push(partition[0]);
  let splits = 0;

  while (work.length) {
    const A = work.pop();
    for (let ai = 0; ai < dfa.alphabet.length; ai++) {
      const X = new Set();
      for (const t of A) for (const s of inv[ai][t]) X.add(s);
      if (!X.size) continue;
      const next = [];
      for (const Y of partition) {
        const inter = [];
        const diff = [];
        for (const y of Y) (X.has(y) ? inter : diff).push(y);
        if (inter.length && diff.length) {
          splits++;
          const I = new Set(inter);
          const D = new Set(diff);
          next.push(I, D);
          const wi = work.indexOf(Y);
          if (wi >= 0) work.splice(wi, 1, I, D);
          else work.push(I.size <= D.size ? I : D);
        } else next.push(Y);
      }
      partition = next;
    }
  }

  const blockOf = new Array(n);
  partition.forEach((B, bi) => { for (const q of B) blockOf[q] = bi; });
  const name = (bi) => `B${bi}`;
  const delta = {};
  partition.forEach((B, bi) => {
    const rep = dfa.states[[...B][0]];
    delta[name(bi)] = Object.fromEntries(
      dfa.alphabet.map((a) => [a, name(blockOf[idx.get(dfa.delta[rep][a])])]),
    );
  });
  const blocks = Object.fromEntries(partition.map((B, bi) => [name(bi), [...B].map((i) => dfa.states[i])]));
  return {
    states: partition.map((_, bi) => name(bi)),
    alphabet: [...dfa.alphabet],
    start: name(blockOf[idx.get(dfa.start)]),
    accepting: partition.map((B, bi) => (acc.has([...B][0]) ? name(bi) : null)).filter(Boolean),
    delta,
    blocks,
    splits,
  };
}

// ---------- renaming states ----------

export function isAbsorbingAccept(dfa, q) {
  return dfa.accepting.includes(q) && dfa.alphabet.every((a) => dfa.delta[q][a] === q);
}

export function canonicalize(dfa) {
  const sink = dfa.accepting.length === 1 && isAbsorbingAccept(dfa, dfa.accepting[0]) ? dfa.accepting[0] : null;
  const order = [];
  const seen = new Set([dfa.start]);
  const queue = [dfa.start];
  while (queue.length) {
    const q = queue.shift();
    order.push(q);
    for (const a of dfa.alphabet) {
      const t = dfa.delta[q][a];
      if (!seen.has(t)) { seen.add(t); queue.push(t); }
    }
  }
  const rename = new Map();
  let i = 0;
  for (const q of order) rename.set(q, q === sink ? 'A' : `q${i++}`);
  const states = order.filter((q) => q !== sink).map((q) => rename.get(q));
  if (sink) states.push('A');
  return {
    states,
    alphabet: [...dfa.alphabet],
    start: rename.get(dfa.start),
    accepting: dfa.accepting.map((q) => rename.get(q)),
    delta: Object.fromEntries(order.map((q) => [
      rename.get(q),
      Object.fromEntries(dfa.alphabet.map((a) => [a, rename.get(dfa.delta[q][a])])),
    ])),
    renamedFrom: Object.fromEntries(order.map((q) => [rename.get(q), q])),
  };
}

// ---------- equivalence and isomorphism ----------

// BFS over pairs of states (product automaton). If we never find a pair where one
// accepts and the other doesn't, the DFAs are equivalent and we return null.
// Otherwise we return the trace that got us there, which is the shortest one.
export function equivalent(A, B) {
  const alphabet = A.alphabet;
  const accA = new Set(A.accepting);
  const accB = new Set(B.accepting);
  const startKey = `${A.start}|${B.start}`;
  const parent = new Map([[startKey, null]]);
  const queue = [[A.start, B.start]];
  while (queue.length) {
    const [p, q] = queue.shift();
    const k = `${p}|${q}`;
    if (accA.has(p) !== accB.has(q)) {
      const word = [];
      let cur = k;
      while (parent.get(cur)) { const [prev, a] = parent.get(cur); word.push(a); cur = prev; }
      return { word: word.reverse().join(''), acceptedBy: accA.has(p) ? 'first' : 'second' };
    }
    for (const a of alphabet) {
      const np = A.delta[p][a];
      const nq = B.delta[q][a];
      const nk = `${np}|${nq}`;
      if (!parent.has(nk)) { parent.set(nk, [k, a]); queue.push([np, nq]); }
    }
  }
  return null;
}

export function isomorphism(A, B) {
  if (equivalent(A, B)) return null;
  const map = new Map([[A.start, B.start]]);
  const queue = [A.start];
  while (queue.length) {
    const p = queue.shift();
    for (const a of A.alphabet) {
      const np = A.delta[p][a];
      const nq = B.delta[map.get(p)][a];
      if (map.has(np)) { if (map.get(np) !== nq) return null; }
      else { map.set(np, nq); queue.push(np); }
    }
  }
  const image = new Set(map.values());
  if (map.size !== reachable(A).states.length || image.size !== map.size) return null;
  if (image.size !== reachable(B).states.length) return null;
  return Object.fromEntries(map);
}

export function acceptsDFA(dfa, word) {
  let q = dfa.start;
  for (const a of word) q = dfa.delta[q][a];
  return dfa.accepting.includes(q);
}

// ---------- compile a rule into a monitor ----------

export function compileMonitor(pattern) {
  const inner = parseRegex(pattern); // errors say where in the user's pattern the problem is
  const any = { type: 'star', x: { type: 'sym', set: [...SIGMA] } };
  const ast = { type: 'cat', parts: [any, inner, any] };
  const nfa = thompson(ast);
  const dfa = subsetConstruction(nfa);
  const min = hopcroft(dfa);
  const monitor = canonicalize(min);
  return {
    pattern,
    nfa,
    dfa,
    min,
    monitor,
    stats: {
      nfaStates: nfa.size,
      nfaEpsEdges: nfa.epsEdges,
      nfaSymEdges: nfa.symEdges,
      dfaStates: dfa.states.length,
      minStates: min.states.length,
      hopcroftSplits: min.splits,
    },
  };
}

// Minimize a DFA and give the states clean names.
export function minimize(dfa) {
  return canonicalize(hopcroft(dfa));
}
