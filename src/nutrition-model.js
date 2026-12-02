export const nutrients = ["kcal", "protein", "fat", "carbs"];
export const mealNames = {
  breakfast: "Breakfast",
  morningSnack: "Morning snack",
  lunch: "Lunch",
  afternoonSnack: "Afternoon snack",
  dinner: "Dinner"
};
export const emptyWorkspace = () => ({ products: {}, breakfasts: {} });
const round = (value) => Math.round(value * 100) / 100;

export function remaining(product, grams) {
  return round(product.stock - grams);
}

function mealRecords(workspace, kind) {
  // Keep the original breakfast records readable on devices running the previous release.
  if (kind === "breakfast") return workspace.breakfasts;
  return workspace.meals?.[kind];
}

export function getMeal(workspace, date, kind) {
  return mealRecords(workspace, kind)?.[date] ?? { items: {} };
}

export function setPortion(workspace, date, kind, id, grams) {
  const meal = getMeal(workspace, date, kind);
  if (meal.eaten) throw new Error("This meal is already marked as eaten.");
  if (grams) meal.items[id] = grams;
  else delete meal.items[id];

  let records = mealRecords(workspace, kind);
  if (Object.keys(meal.items).length) {
    if (!records) {
      workspace.meals ??= {};
      records = workspace.meals[kind] = {};
    }
    records[date] = meal;
  } else if (records) {
    delete records[date];
  }
}

export function mealTotals(workspace, meal) {
  const totals = { kcal: 0, protein: 0, fat: 0, carbs: 0 };
  for (const [id, grams] of Object.entries(meal.items)) {
    const per100 = meal.eaten ? meal.nutrition[id] : workspace.products[id];
    for (const key of nutrients) totals[key] += per100[key] * grams / 100;
  }
  return totals;
}

export function eatenTotals(workspace, date) {
  const totals = { kcal: 0, protein: 0, fat: 0, carbs: 0 };
  for (const kind of Object.keys(mealNames)) {
    const meal = getMeal(workspace, date, kind);
    if (!meal.eaten) continue;
    const subtotal = mealTotals(workspace, meal);
    for (const key of nutrients) totals[key] += subtotal[key];
  }
  return totals;
}

export function eatMeal(workspace, date, kind) {
  const meal = getMeal(workspace, date, kind);
  if (meal.eaten || !Object.keys(meal.items).length) {
    throw new Error("This meal cannot be marked as eaten.");
  }
  for (const [id, grams] of Object.entries(meal.items)) {
    const product = workspace.products[id];
    if (remaining(product, grams) < 0) throw new Error("Update the stock for " + product.name + " first.");
  }

  meal.nutrition = {};
  for (const [id, grams] of Object.entries(meal.items)) {
    const product = workspace.products[id];
    meal.nutrition[id] = Object.fromEntries(nutrients.map((key) => [key, product[key]]));
    product.stock = remaining(product, grams);
  }
  meal.eaten = true;
}
