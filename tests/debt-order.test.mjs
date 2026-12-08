import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null };
const { orderedDebtIds, moveDebtId } = await import('../src/debts.js');

test('custom card order tolerates added, removed and duplicated IDs', () => {
  assert.deepEqual(orderedDebtIds(new Map([['a',1],['b',2],['c',3]]).keys(),
    ['b','missing','b','a']), ['b','a','c']);
});
test('moving a card inserts it at the target without changing the source order', () => {
  const ids = ['a','b','c'];
  assert.deepEqual(moveDebtId(ids,'a',2), ['b','c','a']);
  assert.deepEqual(moveDebtId(ids,'c',0), ['c','a','b']);
  assert.equal(moveDebtId(ids,'a',-1), ids);
  assert.equal(moveDebtId(ids,'unknown',0), ids);
  assert.deepEqual(ids, ['a','b','c']);
});
