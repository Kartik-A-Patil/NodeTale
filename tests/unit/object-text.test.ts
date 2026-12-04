// Lists and objects in text and logic read as their contents, never "[object Object]".
import { expect, it } from 'vitest';
import { runScript } from '../../src/core/runtime/scriptInterpreter';
import { formatValue } from '../../src/core/sim/simulate';

const bag = { elementType: 'string', elements: ['rope', 'map'] };
const hero = { keys: { hp: { type: 'number', value: 3 } } };
const run = (code: string) => runScript(code, { bag, hero, text: '' }).changes;

it('joining a list or object to text writes out what it holds', () => {
  expect(run('text = "You have " + bag').text).toBe('You have rope, map');
  expect(run('text = "Stats: " + hero').text).toBe('Stats: hp: 3');
});

it('adding to a list with += adds an item, and the list stays a list', () => {
  expect(run('bag += "key"').bag).toEqual({ ...bag, elements: ['rope', 'map', 'key'] });
  expect(run('bag += bag').bag).toEqual({ ...bag, elements: ['rope', 'map', 'rope', 'map'] });
});

it('values inside values are shown too', () => {
  const nested = run('hero = objectSpread(hero, { bag: bag, at: { x: 1 } })').hero;
  expect(formatValue(nested, 200)).toBe('{hp: 3, bag: [“rope”, “map”], at: {"x":1}}');
  expect(formatValue(run('bag = push(bag, hero)').bag, 200)).toBe('[“rope”, “map”, {hp: 3}]');
});
