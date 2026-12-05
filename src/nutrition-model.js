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

// A cooked component is also stored as a regular product, so older versions
// can still open, total and consume meals without knowing about batch metadata.
const has = (map, id) => Object.hasOwn(map ?? {}, id);
const validQuantity = (value, allowZero = false) => typeof value === "number" &&
  Number.isFinite(value) && value <= 1000000 && (allowZero ? value >= 0 : value >= 0.01) &&
  Math.abs(Math.round(value * 100) - value * 100) < 1e-6;
const cleanLabel = (label) => typeof label === "string" ? label.trim().slice(0, 80) : "";

export function createDishBatch(workspace, { id, name, cookedOn, components }) {
  const title = cleanLabel(name);
  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(cookedOn) || !Array.isArray(components) ||
      !components.length || components.length > 8 || has(workspace.dishes, id))
    throw new Error("Enter a dish name, cooking date and at least one component.");
  const day = new Date(cookedOn + "T00:00:00Z");
  if (!Number.isFinite(+day) || day.toISOString().slice(0, 10) !== cookedOn)
    throw new Error("Enter a valid cooking date.");
  const draw = new Map(), cooked = new Map();
  for (const [index, component] of components.entries()) {
    const label = cleanLabel(component.label);
    const key = "cooked:" + id + ":" + index;
    if (!label || !validQuantity(component.yieldGrams) || !validQuantity(component.servingGrams) ||
        component.servingGrams > component.yieldGrams || !component.ingredients?.length ||
        has(workspace.products, key))
      throw new Error("Each component needs ingredients, a cooked weight and a serving that fits.");
    const product = { name: title + " (" + cookedOn + ") · " + label,
      stock: component.yieldGrams, pack: component.servingGrams, cookedBatch: id, componentLabel: label };
    const totals = Object.fromEntries(nutrients.map((nutrient) => [nutrient, 0]));
    for (const ingredient of component.ingredients) {
      const raw = has(workspace.products, ingredient.id) && workspace.products[ingredient.id];
      if (!raw || raw.cookedBatch || !validQuantity(ingredient.grams))
        throw new Error("Choose a raw product and enter its weight.");
      draw.set(ingredient.id, round((draw.get(ingredient.id) || 0) + ingredient.grams));
      for (const nutrient of nutrients) totals[nutrient] += raw[nutrient] * ingredient.grams / 100;
    }
    for (const nutrient of nutrients) {
      product[nutrient] = totals[nutrient] * 100 / component.yieldGrams;
      if (!Number.isFinite(product[nutrient]) || product[nutrient] < 0)
        throw new Error("Check the ingredient nutrition values first.");
    }
    cooked.set(key, product);
  }
  for (const [rawId, grams] of draw) {
    const raw = workspace.products[rawId];
    if (remaining(raw, grams) < 0) throw new Error("Not enough " + raw.name + " in Products. Restock it first.");
  }
  // No writes until every component and the combined raw-stock draw are valid.
  for (const [rawId, grams] of draw) {
    const raw = workspace.products[rawId];
    raw.stock = remaining(raw, grams);
  }
  for (const [key, product] of cooked) workspace.products[key] = product;
  workspace.dishes ??= {};
  workspace.dishes[id] = { name: title, cookedOn, componentIds: [...cooked.keys()] };
}

export function dishComponents(workspace, id) {
  const batch = has(workspace.dishes, id) && workspace.dishes[id];
  if (!batch?.componentIds?.length) throw new Error("This batch is no longer available.");
  return batch.componentIds.map((key) => {
    const product = has(workspace.products, key) && workspace.products[key];
    if (!product || product.cookedBatch !== id) throw new Error("A component is missing from this batch.");
    return [key, product];
  });
}

export function setDishPortion(workspace, date, kind, id, amounts) {
  if (getMeal(workspace, date, kind).eaten) throw new Error("This meal is already marked as eaten.");
  const components = dishComponents(workspace, id);
  for (const [key] of components) if (!validQuantity(amounts[key], true))
    throw new Error("Enter a valid weight for each component.");
  for (const [key] of components) setPortion(workspace, date, kind, key, amounts[key]);
}

export function useSharedDishPortion(workspace, id, amounts) {
  const components = dishComponents(workspace, id);
  if (!components.some(([key]) => amounts[key] > 0)) throw new Error("Enter a portion to deduct.");
  for (const [key, product] of components) {
    const grams = amounts[key];
    if (!validQuantity(grams, true) || remaining(product, grams) < 0)
      throw new Error("Check the available stock for " + product.componentLabel + ".");
  }
  for (const [key, product] of components) product.stock = remaining(product, amounts[key]);
}
