import { cloudSession } from "./cloud.js?v=nutrition-1";
import { createDishBatch, dishComponents, setDishPortion, useSharedDishPortion, eatMeal, eatenTotals, emptyWorkspace, getMeal, mealNames, mealTotals, nutrients, remaining, setPortion } from "./nutrition-model.js?v=dishes-1";

const byId = (id) => document.getElementById("nutrition-" + id);
const page = document.querySelector(".page-nutrition");
const status = byId("status");
const dialog = byId("dialog");
const cart = byId("cart");
const form = byId("form");
const date = byId("date");
const save = byId("save");
const table = "personal_hub_nutrition";
const bucket = "nutrition-photos";
const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const display = (value) => format.format(value);
const labels = { kcal: "Calories (kcal)", protein: "Protein (g)", fat: "Fat (g)", carbs: "Carbs (g)" };
let account, row, loading = false, writing = false, submit;
let photos = new Map();
let screen = "overview";
let catalogReturn = "overview";
let mealKind = "breakfast";
const dateFormatter = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Riga" });
const today = () => dateFormatter.format(new Date());
const compactTotals = ({ kcal, protein }) => display(kcal) + " kcal · " + display(protein) + " g protein";

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function button(label, action) {
  const node = element("button", label);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function usePhoto(img, path) {
  if (!photos.has(path)) {
    const cache = photos;
    const promise = cloudSession().client.storage.from(bucket).download(path).then(({ data, error }) => {
      if (error || cache !== photos) {
        cache.delete(path);
        return "";
      }
      return URL.createObjectURL(data);
    }).catch(() => {
      cache.delete(path);
      return "";
    });
    photos.set(path, promise);
  }
  void photos.get(path).then((url) => {
    if (url && img.isConnected) {
      img.src = url;
      img.hidden = false;
    }
  });
}

function renderOverview(workspace) {
  const day = date.value;
  byId("day-title").textContent = day === today() ? "Today" : "Daily meals";
  byId("day-total").textContent = compactTotals(eatenTotals(workspace, day));
  const meals = byId("day-meals");
  meals.replaceChildren();
  for (const [kind, name] of Object.entries(mealNames)) {
    const meal = getMeal(workspace, day, kind);
    const planned = Object.keys(meal.items).length > 0;
    const card = button("", () => {
      mealKind = kind;
      showScreen("builder");
    });
    card.className = "nutrition-meal-card";
    card.dataset.meal = kind;
    const heading = element("span", "", "nutrition-meal-heading");
    heading.append(element("strong", name),
      element("small", meal.eaten ? "Eaten" : planned ? "Planned" : "Empty", meal.eaten ? "nutrition-eaten" : ""));
    card.append(heading);
    if (planned) card.append(element("span", compactTotals(mealTotals(workspace, meal)), "nutrition-meal-totals"));
    meals.append(card);
  }
}

function productInfo(product, secondary) {
  const info = element("div", "", "nutrition-product");
  if (product.photo) {
    const img = element("img");
    img.alt = "";
    img.hidden = true;
    info.append(img);
    usePhoto(img, product.photo);
  }
  info.append(element("strong", product.name), element("small", secondary));
  return info;
}

function renderCatalog(workspace) {
  const products = byId("products");
  products.replaceChildren();
  for (const [id, product] of Object.entries(workspace.products)) {
    if (product.cookedBatch) continue;
    const card = element("article", "", "nutrition-product-card");
    card.append(productInfo(product, display(product.kcal) + " kcal / 100 g · In stock " + display(product.stock) + " g"));
    const actions = element("div", "", "nutrition-actions");
    const restock = button("Restock", () => stockDialog(id));
    const edit = button("Edit", () => productDialog(id));
    restock.setAttribute("aria-label", "Restock " + product.name);
    edit.setAttribute("aria-label", "Edit " + product.name);
    actions.append(restock, edit);
    card.append(actions);
    products.append(card);
  }
  if (!products.children.length) products.append(element("p", "Add your first product from its label."));
}

function renderBuilder(workspace) {
  const meal = getMeal(workspace, date.value, mealKind);
  const items = Object.keys(meal.items);
  const picker = byId("picker");
  const focusedProduct = document.activeElement?.dataset.product;
  picker.replaceChildren();
  byId("meal-title").textContent = mealNames[mealKind];
  if (!meal.eaten) {
    for (const [id, batch] of dishEntries(workspace)) {
      const components = dishComponents(workspace, id);
      const hasPortion = components.some(([key]) => meal.items[key]);
      const inStock = components.every(([, product]) => product.stock >= product.pack);
      // Keep planned portions editable even when stock is no longer sufficient.
      if (!hasPortion && components.every(([, product]) => !product.stock)) continue;
      const card = button("", () => {
        if (hasPortion || !inStock) return dishPortionDialog(id, false);
        return addDishPortion(id, card);
      });
      card.className = "nutrition-picker-card";
      card.dataset.product = "dish:" + id;
      card.append(productInfo(batch, "Cooked " + batch.cookedOn + " · " + componentAmounts(components)));
      card.append(element("span", hasPortion ? "Edit portion" : inStock ? "+ Add serving" : "Choose grams", "nutrition-portion"));
      picker.append(card);
      if (focusedProduct === card.dataset.product) card.focus({ preventScroll: true });
    }
    for (const [id, product] of Object.entries(workspace.products)) {
      if (product.cookedBatch) continue;
      const portion = meal.items[id];
      const card = button("", () => portion ? portionDialog(id) : addPortion(id, card));
      card.className = "nutrition-picker-card";
      card.dataset.product = id;
      card.append(productInfo(product, "In stock " + display(product.stock) + " g"));
      card.append(element("span", portion ? display(portion) + " g · Edit" : "+ " + display(product.pack || 100) + " g", "nutrition-portion"));
      picker.append(card);
      if (focusedProduct === id) card.focus({ preventScroll: true });
    }
    if (!picker.children.length) picker.append(element("p", "Add a product to start building this meal."));
  }
  byId("cart-bar").hidden = !items.length;
  const count = new Set(items.map((id) => workspace.products[id].cookedBatch ?? id)).size;
  byId("cart-label").textContent = meal.eaten ? "View eaten meal" : "View meal · " + count;
  byId("cart-total").textContent = compactTotals(mealTotals(workspace, meal));
  if (cart.open) renderCart(workspace, meal);
}

function renderCart(workspace, meal) {
  byId("cart-title").textContent = mealNames[mealKind];
  const list = byId("meal");
  list.replaceChildren();
  let short = false;
  const shownBatches = new Set();
  for (const [id, grams] of Object.entries(meal.items)) {
    const product = workspace.products[id];
    const batch = workspace.dishes?.[product.cookedBatch];
    if (batch) {
      if (shownBatches.has(product.cookedBatch)) continue;
      shownBatches.add(product.cookedBatch);
      const components = dishComponents(workspace, product.cookedBatch).filter(([key]) => meal.items[key]);
      const line = element("div", "", "nutrition-row");
      const info = element("div", "", "nutrition-product");
      info.append(element("strong", batch.name), element("small", "Cooked " + batch.cookedOn));
      for (const [key, cooked] of components) {
        const used = meal.items[key];
        const left = remaining(cooked, used);
        short ||= !meal.eaten && left < 0;
        const stock = left < 0 ? " · Missing " + display(-left) + " g" : " · After this meal " + display(left) + " g";
        info.append(element("small", display(used) + " g " + cooked.componentLabel + (meal.eaten ? "" : stock)));
      }
      line.append(info);
      if (!meal.eaten) line.append(button("Edit portion", () => dishPortionDialog(product.cookedBatch, false)));
      list.append(line);
      continue;
    }
    const line = element("div", "", "nutrition-row");
    const info = element("div", "", "nutrition-product");
    info.append(element("strong", product.name + " · " + display(grams) + " g"));
    if (!meal.eaten) {
      const left = remaining(product, grams);
      short ||= left < 0;
      const stock = left < 0 ? "Missing " + display(-left) + " g" : "After this meal " + display(left) + " g";
      info.append(element("small", "In stock " + display(product.stock) + " g · " + stock));
      const edit = button("Edit portion", () => portionDialog(id));
      edit.setAttribute("aria-label", "Edit portion of " + product.name);
      line.append(info, edit);
    } else {
      line.append(info);
    }
    list.append(line);
  }
  const totals = mealTotals(workspace, meal);
  const summary = element("strong", compactTotals(totals), "nutrition-total");
  const extra = element("details");
  extra.open = byId("totals").querySelector("details")?.open ?? false;
  extra.append(element("summary", "Fat and carbs"),
    element("p", display(totals.fat) + " g fat · " + display(totals.carbs) + " g carbs"));
  byId("totals").replaceChildren(summary, extra);
  if (meal.eaten) byId("totals").append(element("p", "Eaten", "nutrition-eaten"));
  const eaten = byId("eaten");
  eaten.hidden = meal.eaten || !list.children.length;
  eaten.disabled = writing || short;
}

function render() {
  byId("content").hidden = !row;
  for (const name of ["overview", "catalog", "dishes", "builder"]) byId(name).hidden = name !== screen;
  if (!row) {
    for (const name of ["products", "dish-list", "picker", "meal", "totals", "day-meals"]) byId(name).replaceChildren();
    byId("day-total").textContent = "";
    byId("cart-total").textContent = "";
    return;
  }
  const workspace = row.workspace;
  if (screen === "overview") renderOverview(workspace);
  if (screen === "catalog") renderCatalog(workspace);
  if (screen === "builder") renderBuilder(workspace);
  if (screen === "dishes") renderDishes(workspace);
}

function showScreen(next, focus = true) {
  screen = next;
  byId("action-error").textContent = "";
  render();
  if (!row) return;
  const title = { overview: "day-title", catalog: "catalog-title", dishes: "dishes-title", builder: "meal-title" }[next];
  page.closest(".main-content").scrollTop = 0;
  if (focus) byId(title).focus({ preventScroll: true });
}

function openCatalog() {
  catalogReturn = screen;
  showScreen("catalog");
}

async function addPortion(id, card) {
  if (writing) return;
  const day = date.value;
  const kind = mealKind;
  const amount = row.workspace.products[id].pack || 100;
  const errorOutput = byId("action-error");
  errorOutput.textContent = "";
  card.setAttribute("aria-busy", "true");
  try {
    await commit((workspace) => setPortion(workspace, day, kind, id, amount));
  } catch (error) {
    errorOutput.textContent = error.message;
  } finally {
    card.removeAttribute("aria-busy");
  }
}

async function refresh(force = false) {
  const { client, user } = cloudSession();
  if (account !== user?.id) {
    account = user?.id;
    row = null;
    const previousPhotos = photos;
    photos = new Map();
    for (const url of previousPhotos.values()) void url.then((value) => URL.revokeObjectURL(value));
    if (dialog.open) dialog.close();
    if (cart.open) cart.close();
    screen = "overview";
    date.value = today();
    status.textContent = account ? "Loading Nutrition…" : "";
    render();
  }
  if (!user) {
    status.textContent = "Sign in using the cloud icon in the navigation.";
    return;
  }
  if (loading || writing || (page.hidden && !force)) return;
  const previousRow = row;
  loading = true;
  try {
    const { data, error } = await client.from(table).select("revision,workspace").eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    if (account !== user.id || writing || row !== previousRow) return;
    if (!row || row.revision !== (data?.revision ?? null)) {
      row = data ?? { revision: null, workspace: emptyWorkspace() };
      render();
    }
    status.textContent = "";
  } catch {
    if (account === user.id) status.textContent = "Could not load Nutrition. Use Cloud sync to check your connection.";
  } finally {
    loading = false;
    if (account && account !== user.id) void refresh();
  }
}

async function commit(change) {
  if (!row || writing) return;
  const { client, user } = cloudSession();
  if (user?.id !== account || !user) throw new Error("Sign in again.");
  const { revision } = row;
  const workspace = structuredClone(row.workspace);
  let uploadedPhoto;
  writing = true;
  save.disabled = true;
  byId("eaten").disabled = true;
  try {
    await change(workspace, { client, user, trackPhoto: (path) => { uploadedPhoto = path; } });
    if (cloudSession().user?.id !== user.id) throw new Error("Your session changed.");
    const next = { revision: crypto.randomUUID(), workspace };
    const query = revision
      ? client.from(table).update(next).eq("user_id", user.id).eq("revision", revision)
      : client.from(table).insert({ ...next, user_id: user.id });
    const { data, error } = await query.select("revision,workspace").maybeSingle();
    if (error && error.code !== "23505") throw error;
    if (!data) {
      if (uploadedPhoto) await client.storage.from(bucket).remove([uploadedPhoto]);
      throw new Error("Nutrition changed on another device. Close and reopen this form to try again.");
    }
    if (account === user.id) {
      row = data;
      status.textContent = "";
    }
  } finally {
    writing = false;
    save.disabled = false;
    render();
    void refresh();
  }
}

function field(name, label, options = {}) {
  const wrapper = element("div");
  const input = element("input", "", "shift-input");
  input.id = "nutrition-field-" + name;
  input.name = name;
  Object.assign(input, options);
  const caption = element("label", label, "field-label");
  caption.htmlFor = input.id;
  wrapper.append(caption, input);
  return wrapper;
}

function quantity(name, label, value = "") {
  return field(name, label, { type: "number", min: 0, max: 1000000, step: 0.01,
    inputMode: "decimal", value, required: true });
}

function showForm(title, fields, action) {
  if (writing) return;
  const revision = row.revision;
  byId("dialog-title").textContent = title;
  byId("fields").replaceChildren(...fields);
  byId("error").textContent = "";
  submit = (values) => {
    if (row?.revision !== revision) throw new Error("Nutrition changed on another device. Close and reopen this form to try again.");
    return action(values);
  };
  dialog.showModal();
}

async function compress(file) {
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const scale = Math.min(1, 768 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = element("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d", { alpha: false });
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.78));
    if (!blob || blob.size > 524288) throw new Error("Try a smaller photo.");
    return blob;
  } catch {
    throw new Error("Could not read the photo. Try a JPEG or PNG.");
  } finally {
    URL.revokeObjectURL(source);
  }
}

function productDialog(id) {
  const product = row.workspace.products[id] ?? {};
  const name = field("name", "Product name", { value: product.name ?? "", maxLength: 80, required: true });
  const pack = quantity("pack", "Pack size in grams (optional)", product.pack || "");
  pack.querySelector("input").required = false;
  const macros = nutrients.map((key) => quantity(key, labels[key] + " per 100 g", product[key] ?? ""));
  const fields = [name, ...macros, pack];
  if (!id) fields.push(quantity("stock", "Stock in grams", 0));
  if (!product.photo) fields.push(field("photo", "Product photo (optional)", { type: "file", accept: "image/*" }));
  showForm(id ? "Edit product" : "Add product", fields, (values) => commit(async (workspace, { client, user, trackPhoto }) => {
    const name = values.get("name").trim();
    if (!name) throw new Error("Enter a product name.");
    const current = workspace.products[id];
    const next = { ...current, name, pack: Number(values.get("pack")),
      stock: current?.stock ?? Number(values.get("stock")) };
    for (const key of nutrients) next[key] = Number(values.get(key));
    const file = values.get("photo");
    if (file?.size) {
      const photo = await compress(file);
      if (cloudSession().user?.id !== user.id) throw new Error("Your session changed.");
      next.photo = user.id + "/" + crypto.randomUUID() + ".jpg";
      const { error } = await client.storage.from(bucket).upload(next.photo, photo, { contentType: "image/jpeg" });
      if (error) throw error;
      trackPhoto(next.photo);
    }
    workspace.products[id ?? crypto.randomUUID()] = next;
  }));
}

function stockDialog(id) {
  const product = row.workspace.products[id];
  const fields = [quantity("grams", "Grams to add", 0)];
  if (product.pack) fields.push(quantity("packs", "Packs to add (" + display(product.pack) + " g each)", 0));
  showForm("Restock " + product.name, fields, (values) => commit((workspace) => {
    const current = workspace.products[id];
    const added = Number(values.get("grams")) + Number(values.get("packs")) * current.pack;
    if (added <= 0) throw new Error("Enter how much you bought.");
    current.stock = remaining(current, -added);
  }));
}

function portionDialog(id) {
  const day = date.value;
  const kind = mealKind;
  const workspace = row.workspace;
  const product = workspace.products[id];
  const portion = getMeal(workspace, day, kind).items[id];
  showForm(product.name, [quantity("grams", "Portion in grams (0 removes it)", portion ?? (product.pack || 100))],
    (values) => commit((current) => setPortion(current, day, kind, id, Number(values.get("grams")))));
}

function moveDay(offset) {
  const next = new Date(date.value + "T00:00:00Z");
  next.setUTCDate(next.getUTCDate() + offset);
  date.value = next.toISOString().slice(0, 10);
  render();
}

date.value = today();
date.addEventListener("change", () => {
  if (!date.value) date.value = today();
  render();
});
byId("prev").addEventListener("click", () => moveDay(-1));
byId("next").addEventListener("click", () => moveDay(1));
byId("catalog-link").addEventListener("click", openCatalog);
byId("dishes-link").addEventListener("click", () => showScreen("dishes"));
byId("dishes-back").addEventListener("click", () => showScreen("overview"));
byId("add-dish").addEventListener("click", cookDialog);
byId("builder-catalog").addEventListener("click", openCatalog);
byId("catalog-back").addEventListener("click", () => showScreen(catalogReturn));
byId("day-back").addEventListener("click", () => {
  showScreen("overview", false);
  byId("day-meals").querySelector('[data-meal="' + mealKind + '"]').focus({ preventScroll: true });
});
byId("open-cart").addEventListener("click", () => {
  const workspace = row.workspace;
  byId("cart-error").textContent = "";
  byId("totals").replaceChildren();
  renderCart(workspace, getMeal(workspace, date.value, mealKind));
  cart.showModal();
});
byId("close-cart").addEventListener("click", () => { if (!writing) cart.close(); });
cart.addEventListener("cancel", (event) => { if (writing) event.preventDefault(); });
byId("add").addEventListener("click", () => productDialog());
byId("close").addEventListener("click", () => { if (!writing) dialog.close(); });
dialog.addEventListener("cancel", (event) => { if (writing) event.preventDefault(); });
byId("eaten").addEventListener("click", async () => {
  const day = date.value;
  const kind = mealKind;
  const errorOutput = byId("cart-error");
  errorOutput.textContent = "";
  try { await commit((workspace) => eatMeal(workspace, day, kind)); }
  catch (error) { errorOutput.textContent = error.message; }
});
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (writing) return;
  byId("error").textContent = "";
  try {
    await submit(new FormData(form));
    dialog.close();
  } catch (error) {
    byId("error").textContent = error.message;
  }
});

window.addEventListener("hub-cloud-session", () => void refresh(true));
document.querySelector('[data-page="nutrition"]').addEventListener("click", () => {
  date.value = today();
  showScreen("overview", false);
  void refresh(true);
});
document.addEventListener("visibilitychange", () => { if (!document.hidden) void refresh(); });
window.addEventListener("online", () => void refresh());
window.setInterval(() => { if (!document.hidden) void refresh(); }, 12000);
void refresh();

function dishEntries(workspace) {
  return Object.entries(workspace.dishes ?? {}).sort(([, a], [, b]) => b.cookedOn.localeCompare(a.cookedOn));
}

function componentAmounts(components) {
  return components.map(([, p]) => p.componentLabel + " " + display(p.stock) + " g left").join(" · ");
}

function renderDishes(workspace) {
  const list = byId("dish-list");
  list.replaceChildren();
  for (const [id, batch] of dishEntries(workspace)) {
    const components = dishComponents(workspace, id);
    const card = element("article", "", "nutrition-product-card");
    card.append(productInfo(batch, "Cooked " + batch.cookedOn + " · " + componentAmounts(components)));
    const actions = element("div", "", "nutrition-actions");
    const shared = button("Deduct shared portion", () => dishPortionDialog(id, true));
    shared.disabled = components.every(([, p]) => !p.stock);
    actions.append(shared);
    card.append(actions);
    list.append(card);
  }
  if (!list.children.length) list.append(element("p", "Cook a batch once, then add a serving to any meal."));
}

function addDishPortion(id, card) {
  const day = date.value, kind = mealKind;
  const output = byId("action-error");
  output.textContent = "";
  card.setAttribute("aria-busy", "true");
  void commit((workspace) => {
    const components = dishComponents(workspace, id);
    setDishPortion(workspace, day, kind, id, Object.fromEntries(components.map(([key, p]) => [key, p.pack])));
  }).catch((error) => { output.textContent = error.message; })
    .finally(() => card.removeAttribute("aria-busy"));
}

function dishPortionDialog(id, shared) {
  const day = date.value, kind = mealKind;
  const workspace = row.workspace;
  const components = dishComponents(workspace, id);
  const items = getMeal(workspace, day, kind).items;
  const editing = components.some(([key]) => items[key]);
  const fields = [element("p", shared
    ? "For someone else: deduct from shared stock without adding to your daily totals."
    : "Set grams per component. Zero removes that component from this meal.")];
  for (const [index, [key, product]] of components.entries()) {
    fields.push(quantity("component-" + index, product.componentLabel + " (g) · " + display(product.stock) + " g left",
      shared ? 0 : editing ? items[key] ?? 0 : Math.min(product.pack, product.stock)));
  }
  showForm(workspace.dishes[id].name, fields, (values) => commit((current) => {
    const amounts = Object.fromEntries(components.map(([key], i) => [key, Number(values.get("component-" + i))]));
    if (shared) useSharedDishPortion(current, id, amounts);
    else setDishPortion(current, day, kind, id, amounts);
  }));
}

function cookDialog() {
  const products = Object.entries(row.workspace.products).filter(([, p]) => !p.cookedBatch);
  if (!products.length) {
    showScreen("catalog");
    catalogReturn = "dishes";
    return;
  }
  const groups = element("div", "", "nutrition-cook-groups");
  const addGroup = button("Add separately weighed component", () => addComponent(""));
  addGroup.className = "nutrition-button";
  let serial = 0;
  function addComponent(defaultLabel) {
    if (groups.children.length >= 8) return;
    const i = serial++;
    const group = element("fieldset", "", "nutrition-cook-component");
    const ingredients = element("div", "", "nutrition-cook-ingredients");
    ingredients.dataset.ingredients = "";
    group.dataset.component = i;
    let ingredientSerial = 0;
    const addIngredient = button("Add ingredient", () => appendIngredient());
    addIngredient.className = "nutrition-button";
    function appendIngredient() {
      if (ingredients.children.length >= 20) return;
      const key = "raw-" + i + "-" + ingredientSerial++;
      const line = element("div", "", "nutrition-cook-ingredient");
      line.dataset.ingredient = key;
      const label = element("label", "Product from stock", "field-label");
      const picker = element("select", "", "shift-input");
      picker.name = key; picker.id = "nutrition-field-" + key; picker.required = true;
      label.htmlFor = picker.id;
      picker.append(new Option("Choose a product", ""));
      for (const [id, product] of products)
        picker.append(new Option(product.name + " · " + display(product.stock) + " g", id));
      line.append(label, picker, quantity(key + "-grams", "Ingredient weight (g)"));
      const remove = button("Remove ingredient", () => {
        if (ingredients.children.length > 1) line.remove();
        addIngredient.disabled = false;
      });
      remove.className = "nutrition-button";
      line.append(remove);
      ingredients.append(line);
      addIngredient.disabled = ingredients.children.length >= 20;
    }
    const removeGroup = button("Remove component", () => {
      if (groups.children.length > 1) group.remove();
      addGroup.disabled = false;
    });
    removeGroup.className = "nutrition-button";
    group.append(element("legend", "Cooked component"),
      field("label-" + i, "Component name", { value: defaultLabel, maxLength: 80, required: true }),
      quantity("yield-" + i, "Total weight after cooking (g)"),
      quantity("serving-" + i, "Your usual portion (g)"),
      ingredients, addIngredient, removeGroup);
    groups.append(group);
    appendIngredient();
    addGroup.disabled = groups.children.length >= 8;
  }
  addComponent("Whole dish");
  showForm("Cook a batch", [
    element("p", "Use one component for a mixed dish. Add a separate component if you weigh it separately, such as rice. Saving uses the ingredients from Products."),
    field("name", "Dish name", { required: true, maxLength: 80 }),
    field("cooked", "Cooking date", { type: "date", required: true, value: today() }), groups, addGroup
  ], (values) => commit((workspace) => {
    const components = [...groups.children].map((group) => {
      const i = group.dataset.component;
      const ingredients = [...group.querySelectorAll("[data-ingredient]")].map((line) => ({
        id: values.get(line.dataset.ingredient), grams: Number(values.get(line.dataset.ingredient + "-grams"))
      }));
      return { label: values.get("label-" + i), yieldGrams: Number(values.get("yield-" + i)),
        servingGrams: Number(values.get("serving-" + i)), ingredients };
    });
    createDishBatch(workspace, { id: crypto.randomUUID(), name: values.get("name"), cookedOn: values.get("cooked"), components });
  }));
}
