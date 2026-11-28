import { Token, tokenize } from '../expression/tokenizer';

/** A place in a piece of code that names a variable. */
export interface CodeRef {
  name: string;
  pos: number;
  /** Arrow parameters in scope here. */
  params: string[];
  /** The code doesn't tokenize, so this is only a mention of the name. */
  unreadable?: boolean;
}

const OPEN = new Set(['LPAREN', 'LBRACE', 'LBRACKET']);
const CLOSE = new Set(['RPAREN', 'RBRACE', 'RBRACKET']);

/** Index just past the body of the arrow whose `=>` is at `arrow`. */
function arrowEnd(tokens: Token[], arrow: number): number {
  let depth = 0;
  for (let i = arrow + 1; i < tokens.length; i++) {
    const { type } = tokens[i];
    if (OPEN.has(type)) depth++;
    else if (CLOSE.has(type)) {
      if (depth === 0) return i;
      depth--;
    } else if (depth === 0 && (type === 'COMMA' || type === 'STATEMENT_END' || type === 'EOF')) return i;
  }
  return tokens.length;
}

function arrowScopes(tokens: Token[]) {
  const scopes: { start: number; end: number; params: string[] }[] = [];
  tokens.forEach((token, arrow) => {
    if (token.type !== 'ARROW') return;
    let start = arrow - 1;
    if (tokens[start]?.type === 'RPAREN') while (start > 0 && tokens[start].type !== 'LPAREN') start--;
    const params = tokens.slice(Math.max(0, start), arrow).filter((t) => t.type === 'IDENT').map((t) => t.value);
    scopes.push({ start, end: arrowEnd(tokens, arrow), params });
  });
  return scopes;
}

// The same code is looked at again on every render of the panel.
// ponytail: cleared wholesale when full, like the parser's cache.
const cache = new Map<string, CodeRef[]>();
const CACHE_LIMIT = 2000;

function readRefs(source: string): CodeRef[] {
  let tokens: Token[];
  try {
    tokens = tokenize(source);
  } catch {
    return Array.from(source.matchAll(/(?<![\w$.])[A-Za-z_$][\w$]*/g), (m) => ({ name: m[0], pos: m.index, params: [], unreadable: true }));
  }
  const scopes = arrowScopes(tokens);
  const refs: CodeRef[] = [];
  tokens.forEach((token, i) => {
    if (token.type !== 'IDENT') return;
    const prev = tokens[i - 1]?.type;
    const next = tokens[i + 1]?.type;
    // A function's name (or `if (`), a `.property`, an object literal's key.
    if (next === 'LPAREN' || prev === 'DOT' || (next === 'COLON' && (prev === 'LBRACE' || prev === 'COMMA'))) return;
    const params = scopes.filter((s) => i >= s.start && i < s.end).flatMap((s) => s.params);
    if (!params.includes(token.value)) refs.push({ name: token.value, pos: token.pos, params });
  });
  return refs;
}

/** Every variable named by a script, condition or `{{ }}` expression. */
export function codeRefs(source: string): CodeRef[] {
  let refs = cache.get(source);
  if (!refs) {
    if (cache.size >= CACHE_LIMIT) cache.clear();
    cache.set(source, (refs = readRefs(source)));
  }
  return refs;
}

/** Would renaming `from` to `to` here turn a variable into an arrow parameter? */
export const capturesName = (source: string, from: string, to: string): boolean =>
  codeRefs(source).some((r) => r.name === from && r.params.includes(to));

/**
 * `source` with every use of the variable `from` renamed to `to`. Only
 * identifier tokens change, so strings, comments and formatting stay as typed;
 * object keys, `.property` names, function names and arrow parameters are not
 * variables. Code that doesn't tokenize is returned unchanged.
 */
export function renameInCode(source: string, from: string, to: string): string {
  let result = source;
  // Back to front, so earlier positions stay valid.
  for (const ref of [...codeRefs(source)].reverse()) {
    if (ref.name !== from || ref.unreadable) continue;
    result = result.slice(0, ref.pos) + to + result.slice(ref.pos + from.length);
  }
  return result;
}
