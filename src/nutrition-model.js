export const nutrients = ["kcal", "protein", "fat", "carbs"];
export const emptyWorkspace = () => ({ products: {}, breakfasts: {} });
const round = (value) => Math.round(value * 100) / 100;

export function remaining(product, grams) {
  return round(product.stock - grams);
}

export function breakfastTotals(workspace, breakfast) {
  return Object.fromEntries(nutrients.map((key) => [
    key,
    Object.entries(breakfast.items).reduce((sum, [id, grams]) => {
      const per100 = breakfast.eaten ? breakfast.nutrition[id] : workspace.products[id];
      return sum + per100[key] * grams / 100;
    }, 0)
  ]));
}

export function eatBreakfast(workspace, date) {
  const breakfast = workspace.breakfasts[date];
  if (!breakfast || breakfast.eaten || !Object.keys(breakfast.items).length) {
    throw new Error("This breakfast cannot be marked as eaten.");
  }

  for (const [id, grams] of Object.entries(breakfast.items)) {
    const product = workspace.products[id];
    if (remaining(product, grams) < 0) throw new Error("Update the stock for " + product.name + " first.");
  }

  breakfast.nutrition = {};
  for (const [id, grams] of Object.entries(breakfast.items)) {
    const product = workspace.products[id];
    breakfast.nutrition[id] = Object.fromEntries(nutrients.map((key) => [key, product[key]]));
    product.stock = remaining(product, grams);
  }
  breakfast.eaten = true;
}
