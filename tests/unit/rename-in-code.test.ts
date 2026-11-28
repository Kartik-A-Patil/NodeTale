import { describe, expect, it } from 'vitest';
import { renameInCode } from '../../src/core/variables/renameInCode';

const rename = (code: string) => renameInCode(code, 'gold', 'coins');

describe('renameInCode', () => {
  it('renames reads and assignment targets, keeping the formatting', () => {
    expect(rename('gold += 1\n  total = gold*2; // gold stays')).toBe('coins += 1\n  total = coins*2; // gold stays');
  });

  it('leaves strings and longer names alone', () => {
    expect(rename('golden + "gold" + \'a \\\' gold\' + my_gold + gold')).toBe('golden + "gold" + \'a \\\' gold\' + my_gold + coins');
  });

  it('leaves object keys alone but renames their values', () => {
    expect(rename('x = objectSpread(bag, { gold: gold, "gold": 1 })')).toBe('x = objectSpread(bag, { gold: coins, "gold": 1 })');
    expect(rename('x = { a: 1, gold: 2 }')).toBe('x = { a: 1, gold: 2 }');
  });

  it('leaves function names alone', () => {
    expect(rename('gold(gold)')).toBe('gold(coins)');
  });

  it('leaves arrow parameters and their uses alone, only inside that arrow', () => {
    expect(rename('arrayMap(gold, gold => gold + 1) + gold')).toBe('arrayMap(coins, gold => gold + 1) + coins');
    expect(rename('arrayReduce(list, (sum, gold) => sum + gold, gold)')).toBe('arrayReduce(list, (sum, gold) => sum + gold, coins)');
    expect(rename('arrayMap(list, x => x + gold)')).toBe('arrayMap(list, x => x + coins)');
  });

  it('returns code it cannot tokenize unchanged', () => {
    expect(rename('gold + "open')).toBe('gold + "open');
  });
});
