import { Token, tokenize } from '../expression/tokenizer';

// Token types as strings: some (DOT, the bracket pairs) only exist in newer grammars.
const OPEN = new Set(['LPAREN', 'LBRACE', 'LBRACKET']);
const CLOSE = new Set(['RPAREN', 'RBRACE', 'RBRACKET']);
const typeAt = (tokens: Token[], i: number): string | undefined => tokens[i]?.type;

/** Index just past the body of the arrow whose `=>` is at `arrow`. */
function arrowEnd(tokens: Token[], arrow: number): number {
  let depth = 0;
  for (let i = arrow + 1; i < tokens.length; i++) {
    const type = typeAt(tokens, i)!;
    if (OPEN.has(type)) depth++;
    else if (CLOSE.has(type)) {
      if (depth === 0) return i;
      depth--;
    } else if (depth === 0 && (type === 'COMMA' || type === 'STATEMENT_END' || type === 'EOF')) return i;
  }
  return tokens.length;
}

/** Token ranges where an arrow parameter called `name` hides the variable. */
function shadowedRanges(tokens: Token[], name: string): [number, number][] {
  const ranges: [number, number][] = [];
  tokens.forEach((token, arrow) => {
    if (token.type !== 'ARROW') return;
    let start = arrow - 1;
    if (typeAt(tokens, start) === 'RPAREN') while (start > 0 && typeAt(tokens, start) !== 'LPAREN') start--;
    if (tokens.slice(start, arrow).some((t) => t.type === 'IDENT' && t.value === name)) {
      ranges.push([start, arrowEnd(tokens, arrow)]);
    }
  });
  return ranges;
}

/**
 * `source` (a script, condition or `{{ }}` expression) with every use of the
 * variable `from` renamed to `to`. Only identifier tokens change, so strings,
 * comments and formatting stay as typed; object keys, `.property` names,
 * function names and arrow parameters are not variables. Code that doesn't
 * tokenize is returned unchanged.
 */
export function renameInCode(source: string, from: string, to: string): string {
  let tokens: Token[];
  try {
    tokens = tokenize(source);
  } catch {
    return source;
  }
  const shadowed = shadowedRanges(tokens, from);
  let result = source;
  // Back to front, so earlier positions stay valid.
  for (let i = tokens.length - 1; i >= 0; i--) {
    const token = tokens[i];
    if (token.type !== 'IDENT' || token.value !== from) continue;
    const prev = typeAt(tokens, i - 1);
    const next = typeAt(tokens, i + 1);
    if (next === 'LPAREN' || prev === 'DOT') continue;
    if (next === 'COLON' && (prev === 'LBRACE' || prev === 'COMMA')) continue;
    if (shadowed.some(([start, end]) => i >= start && i < end)) continue;
    result = result.slice(0, token.pos) + to + result.slice(token.pos + from.length);
  }
  return result;
}
