// Parser for alarm rules written as regular expressions over {d, r, s, p}.
//
// What it accepts (spaces are ignored):
//   d r s p        single events
//   .  or  Σ       any event
//   [rsp]          any event in the set
//   ε              empty string
//   ( … )          grouping
//   AB             concatenation
//   A|B            union
//   A*  A+  A?     star, one-or-more, optional
//   A{n} A{n,} A{n,m}   repeat a set number of times (we just copy A that many times)
//
// Node types in the parse tree:
//   { type: 'sym', set: ['d', ...] } | { type: 'eps' } | { type: 'empty' }
//   { type: 'cat', parts: [...] } | { type: 'alt', parts: [...] } | { type: 'star', x }

export const SIGMA = ['d', 'r', 's', 'p'];
const MAX_REPEAT = 24;

export class RegexError extends Error {
  constructor(message, pos) {
    super(pos === undefined ? message : `${message} (at position ${pos + 1})`);
    this.pos = pos;
  }
}

export function parseRegex(src) {
  const text = src;
  let i = 0;

  const skip = () => { while (i < text.length && /\s/.test(text[i])) i++; };
  const peek = () => { skip(); return text[i]; };
  const eat = (ch) => {
    skip();
    if (text[i] !== ch) throw new RegexError(`Expected "${ch}"`, i);
    i++;
  };

  function parseAlt() {
    const parts = [parseCat()];
    while (peek() === '|') { i++; parts.push(parseCat()); }
    return parts.length === 1 ? parts[0] : { type: 'alt', parts };
  }

  function parseCat() {
    const parts = [];
    for (;;) {
      const c = peek();
      if (c === undefined || c === '|' || c === ')') break;
      parts.push(parsePostfix());
    }
    if (parts.length === 0) return { type: 'eps' };
    return parts.length === 1 ? parts[0] : { type: 'cat', parts };
  }

  function parseInt10() {
    skip();
    const start = i;
    while (i < text.length && /[0-9]/.test(text[i])) i++;
    if (start === i) throw new RegexError('Expected a number', i);
    return Number(text.slice(start, i));
  }

  function parsePostfix() {
    let x = parseAtom();
    for (;;) {
      const c = peek();
      if (c === '*') { i++; x = { type: 'star', x }; }
      else if (c === '+') { i++; x = { type: 'cat', parts: [x, { type: 'star', x }] }; }
      else if (c === '?') { i++; x = { type: 'alt', parts: [x, { type: 'eps' }] }; }
      else if (c === '{') {
        const at = i;
        i++;
        const lo = parseInt10();
        let hi = lo;
        if (peek() === ',') {
          i++;
          hi = peek() === '}' ? Infinity : parseInt10();
        }
        eat('}');
        if (hi < lo) throw new RegexError(`Bad repetition {${lo},${hi}}`, at);
        if (lo > MAX_REPEAT || (hi !== Infinity && hi > MAX_REPEAT)) {
          throw new RegexError(`Repetition counts above ${MAX_REPEAT} are not supported`, at);
        }
        x = repeat(x, lo, hi);
      } else break;
    }
    return x;
  }

  function parseAtom() {
    const c = peek();
    if (c === undefined) throw new RegexError('Unexpected end of rule', i);
    if (c === '(') {
      i++;
      const inner = parseAlt();
      eat(')');
      return inner;
    }
    if (c === '[') {
      const at = i;
      i++;
      const set = new Set();
      while (peek() !== ']') {
        const ch = peek();
        if (ch === undefined) throw new RegexError('Unclosed "["', at);
        if (!SIGMA.includes(ch)) throw new RegexError(`Unknown event "${ch}" in set`, i);
        set.add(ch);
        i++;
      }
      i++;
      if (set.size === 0) throw new RegexError('Empty set "[]"', at);
      return { type: 'sym', set: SIGMA.filter((a) => set.has(a)) };
    }
    if (c === '.' || c === 'Σ') { i++; return { type: 'sym', set: [...SIGMA] }; }
    if (c === 'ε') { i++; return { type: 'eps' }; }
    if (SIGMA.includes(c)) { i++; return { type: 'sym', set: [c] }; }
    throw new RegexError(`Unexpected "${c}". Use d, r, s, p, ., [ ], ( ), |, *, +, ?, {n,m}`, i);
  }

  skip();
  if (i >= text.length) throw new RegexError('The rule is empty');
  const ast = parseAlt();
  skip();
  if (i < text.length) throw new RegexError(`Unexpected "${text[i]}"`, i);
  return ast;
}

function repeat(x, lo, hi) {
  const parts = [];
  for (let k = 0; k < lo; k++) parts.push(x);
  if (hi === Infinity) parts.push({ type: 'star', x });
  else for (let k = lo; k < hi; k++) parts.push({ type: 'alt', parts: [x, { type: 'eps' }] });
  if (parts.length === 0) return { type: 'eps' };
  return parts.length === 1 ? parts[0] : { type: 'cat', parts };
}
