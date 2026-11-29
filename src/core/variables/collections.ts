import { ArrayValue, ObjectValue, Variable, VariableType, isArrayValue, isObjectValue } from '../../models/story';

// Edits to starting values: lists, objects and type changes.

export type ItemType = ArrayValue['elementType'];
export type Primitive = string | number | boolean;

export const defaultValue = (type: VariableType): Variable['value'] => {
  switch (type) {
    case VariableType.NUMBER: return 0;
    case VariableType.STRING: return '';
    case VariableType.ARRAY: return { elementType: VariableType.STRING, elements: [] };
    case VariableType.OBJECT: return { keys: {} };
    default: return false;
  }
};

/** Does the variable hold a value that changing its type would throw away? */
export const wouldClear = ({ value }: Pick<Variable, 'type' | 'value'>): boolean =>
  isArrayValue(value) ? value.elements.length > 0 : isObjectValue(value) ? Object.keys(value.keys).length > 0 : !!value;

export const convert = (value: Primitive, type: ItemType): Primitive =>
  type === VariableType.STRING ? String(value)
    : type === VariableType.NUMBER ? Number(value) || 0
      : value === true || value === 'true' || (typeof value === 'number' && value !== 0);

export const retypeItems = (list: ArrayValue, elementType: ItemType): ArrayValue =>
  ({ elementType, elements: list.elements.map((e) => convert(e, elementType)) });

export const retypeKey = (object: ObjectValue, key: string, type: ItemType): ObjectValue =>
  ({ keys: { ...object.keys, [key]: { type, value: convert(object.keys[key].value, type) } } });

/** `list` with the item at `index` moved one place up (-1) or down (1). */
export const moveItem = <T,>(list: T[], index: number, delta: -1 | 1): T[] => {
  const to = index + delta;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
};

// ponytail: keys that are whole numbers always sort first in a JS object, so
// they can't be moved; an ordered key list would need a new saved format.
export const moveEntry = (object: ObjectValue, key: string, delta: -1 | 1): ObjectValue => {
  const entries = Object.entries(object.keys);
  return { keys: Object.fromEntries(moveItem(entries, entries.findIndex(([k]) => k === key), delta)) };
};

export const renameKey = (object: ObjectValue, from: string, to: string): ObjectValue =>
  ({ keys: Object.fromEntries(Object.entries(object.keys).map(([k, v]) => [k === from ? to : k, v])) });

export const keyProblem = (object: ObjectValue, current: string, next: string): 'empty' | 'duplicate' | 'reserved' | null =>
  next === current ? null : !next.trim() ? 'empty' : next === '__proto__' ? 'reserved' : Object.prototype.hasOwnProperty.call(object.keys, next) ? 'duplicate' : null;

export const newKey = (object: ObjectValue): string => {
  let n = 1;
  while (`key${n}` in object.keys) n++;
  return `key${n}`;
};

export const freshName = (names: string[], base = 'new_variable'): string => {
  let name = base;
  for (let n = 2; names.includes(name); n++) name = `${base}_${n}`;
  return name;
};
