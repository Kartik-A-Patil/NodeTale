import { describe, expect, it } from 'vitest';
import { defaultValue, freshName, keyProblem, moveEntry, moveItem, newKey, renameKey, retypeItems, retypeKey, wouldClear } from '../../src/core/variables/collections';
import { ObjectValue, VariableType, matchesType } from '../../src/models/story';

const stats: ObjectValue = { keys: { hp: { type: VariableType.NUMBER, value: 3 }, name: { type: VariableType.STRING, value: 'x' }, alive: { type: VariableType.BOOLEAN, value: true } } };

describe('lists and objects', () => {
  it('moves items up and down, staying inside the list', () => {
    expect(moveItem([1, 2, 3], 2, -1)).toEqual([1, 3, 2]);
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(moveItem([1, 2, 3], 2, 1)).toEqual([1, 2, 3]);
  });

  it('reorders keys', () => {
    expect(Object.keys(moveEntry(stats, 'alive', -1).keys)).toEqual(['hp', 'alive', 'name']);
  });

  it('renames a key where it is', () => {
    const next = renameKey(stats, 'name', 'title');
    expect(Object.keys(next.keys)).toEqual(['hp', 'title', 'alive']);
    expect(next.keys.title.value).toBe('x');
  });

  it('refuses empty, taken and unusable keys', () => {
    expect(keyProblem(stats, 'hp', '')).toBe('empty');
    expect(keyProblem(stats, 'hp', 'name')).toBe('duplicate');
    expect(keyProblem(stats, 'hp', '__proto__')).toBe('reserved');
    expect(keyProblem(stats, 'hp', 'hp')).toBeNull();
  });

  it('makes a key no other has', () => {
    expect(newKey({ keys: { key1: stats.keys.hp } })).toBe('key2');
  });

  it('converts items to a new type, reading "false" as false', () => {
    expect(retypeItems({ elementType: VariableType.STRING, elements: ['false', 'true', ''] }, VariableType.BOOLEAN).elements).toEqual([false, true, false]);
    expect(retypeItems({ elementType: VariableType.STRING, elements: ['4', 'four'] }, VariableType.NUMBER).elements).toEqual([4, 0]);
    expect(retypeKey(stats, 'hp', VariableType.STRING).keys.hp).toEqual({ type: VariableType.STRING, value: '3' });
  });

  it('gives each type a starting value that fits it, which clears nothing', () => {
    for (const type of Object.values(VariableType)) {
      const variable = { type, value: defaultValue(type) };
      expect(matchesType(variable, variable.value)).toBe(true);
      expect(wouldClear(variable)).toBe(false);
    }
    expect(wouldClear({ type: VariableType.BOOLEAN, value: true })).toBe(true);
    expect(wouldClear({ type: VariableType.OBJECT, value: stats })).toBe(true);
  });

  it('numbers new variable names', () => {
    expect(freshName([])).toBe('new_variable');
    expect(freshName(['new_variable', 'new_variable_2'])).toBe('new_variable_3');
  });
});
