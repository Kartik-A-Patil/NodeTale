import { describe, expect, it } from 'vitest';
import { capturesName, renameInCode } from '../../src/core/variables/renameInCode';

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

  it('renames the object of a member access, never the property', () => {
    expect(rename('gold.hp + stats.gold + stats . gold')).toBe('coins.hp + stats.gold + stats . gold');
  });

  it('renames inside brackets but not quoted keys', () => {
    expect(rename('gold[0] + items[gold] + stats["gold"]')).toBe('coins[0] + items[coins] + stats["gold"]');
  });

  it('renames every part of a ternary, before a colon too', () => {
    expect(rename('gold > 1 ? gold : -gold % gold')).toBe('coins > 1 ? coins : -coins % coins');
    expect(rename('has(bag, "k") ? f(1, gold) : 0')).toBe('has(bag, "k") ? f(1, coins) : 0');
  });

  it('renames through if / else if / else blocks', () => {
    expect(rename('if (gold > 1) {\n  gold = 0\n} else if (gold) { gold += 1 } else { x = gold }'))
      .toBe('if (coins > 1) {\n  coins = 0\n} else if (coins) { coins += 1 } else { x = coins }');
  });

  it('keeps keys of an object literal inside a ternary', () => {
    expect(rename('a ? { gold: 1 } : { b: 2, gold: gold }')).toBe('a ? { gold: 1 } : { b: 2, gold: coins }');
  });

  it('treats a non-breaking space as space', () => {
    expect(rename('gold += 1')).toBe('coins += 1');
  });

  it('knows when the new name would be captured by an arrow parameter', () => {
    expect(capturesName('arrayMap(list, x => x + gold)', 'gold', 'x')).toBe(true);
    expect(capturesName('arrayMap(list, x => x + 1) + gold', 'gold', 'x')).toBe(false);
  });

  it('returns code it cannot tokenize unchanged', () => {
    expect(rename('gold + "open')).toBe('gold + "open');
  });
});
