import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createDishBatch, dishComponents, eatMeal, eatenTotals, emptyWorkspace,
  getMeal, mealTotals, setDishPortion, setPortion, useSharedDishPortion,
} from '../src/nutrition-model.js';

const day = '2026-12-05';
const raw = (name, stock, kcal, protein) => ({ name, stock, kcal, protein, fat: 0, carbs: 0 });
const setup = () => ({ ...emptyWorkspace(), products: {
  rice: raw('Dry rice', 600, 350, 7),
  mince: raw('Mince', 1000, 200, 21),
  veg: raw('Vegetables', 500, 35, 2),
  bread: raw('Bread', 250, 240, 8),
} });
const example = {
  id: 'dec-03', name: 'Rice and mince', cookedOn: '2026-12-03',
  components: [
    { label: 'Rice', yieldGrams: 1600, servingGrams: 207, ingredients: [{ id: 'rice', grams: 600 }] },
    { label: 'Mince and vegetables', yieldGrams: 1983, servingGrams: 256,
      ingredients: [{ id: 'mince', grams: 800 }, { id: 'veg', grams: 400 }] },
  ],
};
test('real batch weights, mixed serving nutrition, shared stock and immutable eaten totals', () => {
  const w = setup();
  setPortion(w, day, 'breakfast', 'bread', 50);
  eatMeal(w, day, 'breakfast');
  const historical = structuredClone(getMeal(w, day, 'breakfast'));
  createDishBatch(w, example);
  assert.deepEqual([w.products.rice.stock, w.products.mince.stock, w.products.veg.stock], [0, 200, 100]);
  const stock = () => dishComponents(w, example.id).map(([, p]) => p.stock);
  const amounts = (rice, mince) => Object.fromEntries(dishComponents(w, example.id).map(([id], i) => [id, [rice, mince][i]]));
  setDishPortion(w, day, 'lunch', example.id, amounts(207, 256));
  assert.deepEqual(stock(), [1600, 1983]);
  const meal = getMeal(w, day, 'lunch');
  assert.ok(Math.abs(mealTotals(w, meal).kcal - (2100 * 207/1600 + 1740 * 256/1983)) < 1e-8);
  assert.ok(Math.abs(mealTotals(w, meal).protein - (42 * 207/1600 + 176 * 256/1983)) < 1e-8);
  eatMeal(w, day, 'lunch');
  assert.deepEqual(stock(), [1393, 1727]);
  const logged = eatenTotals(w, day);
  useSharedDishPortion(w, example.id, amounts(119, 149));
  assert.deepEqual(stock(), [1274, 1578]);
  assert.deepEqual(eatenTotals(w, day), logged);
  assert.deepEqual(getMeal(w, day, 'breakfast'), historical);
  w.products[dishComponents(w, example.id)[0][0]].kcal = 999;
  assert.deepEqual(eatenTotals(w, day), logged);
  assert.throws(() => setDishPortion(w, day, 'lunch', example.id, amounts(1, 1)), /already marked/);
});
test('failed aggregate ingredient deduction and shared deduction leave the workspace unchanged', () => {
  const w = setup();
  const invalid = structuredClone(example);
  invalid.components[1].ingredients.push({ id: 'rice', grams: 1 });
  const clean = structuredClone(w);
  assert.throws(() => createDishBatch(w, invalid), /Not enough/);
  assert.deepEqual(w, clean);
  createDishBatch(w, example);
  const saved = structuredClone(w);
  const [[rice], [mince]] = dishComponents(w, example.id);
  assert.throws(() => useSharedDishPortion(w, example.id, { [rice]: 1, [mince]: 1984 }), /available stock/);
  assert.deepEqual(w, saved);
  setDishPortion(w, day, 'dinner', example.id, { [rice]: 5, [mince]: 0 });
  assert.deepEqual(getMeal(w, day, 'dinner').items, { [rice]: 5 });
  setDishPortion(w, day, 'dinner', example.id, { [rice]: 0, [mince]: 0 });
  assert.deepEqual(getMeal(w, day, 'dinner').items, {});
});
