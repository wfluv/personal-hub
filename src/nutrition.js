import { cloudSession } from "./cloud.js?v=nutrition-1";
import { breakfastTotals, eatBreakfast, emptyWorkspace, nutrients, remaining } from "./nutrition-model.js?v=1";

const byId = (id) => document.getElementById("nutrition-" + id);
const page = document.querySelector(".page-nutrition");
const status = byId("status");
const dialog = byId("dialog");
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

function render() {
  const content = byId("content");
  content.hidden = !row;
  byId("sign-in").hidden = !!account;
  if (!row) {
    byId("products").replaceChildren();
    byId("meal").replaceChildren();
    byId("totals").replaceChildren();
    return;
  }
  const workspace = row.workspace;
  const breakfast = workspace.breakfasts[date.value] ?? { items: {} };
  const products = byId("products");
  products.replaceChildren();
  for (const [id, product] of Object.entries(workspace.products)) {
    const card = element("article", "", "nutrition-row");
    if (product.photo) {
      const img = element("img");
      img.alt = "";
      img.hidden = true;
      card.append(img);
      usePhoto(img, product.photo);
    }
    const info = element("div", "", "nutrition-product");
    info.append(element("strong", product.name), element("small",
      display(product.kcal) + " kcal / 100 g · In stock " + display(product.stock) + " g"));
    const actions = element("div", "", "nutrition-actions");
    if (!breakfast.eaten) {
      actions.append(button(breakfast.items[id] ? "Change portion" : "+ Breakfast", () => portionDialog(id)));
    }
    actions.append(button("Restock", () => stockDialog(id)), button("Edit", () => productDialog(id)));
    card.append(info, actions);
    products.append(card);
  }
  if (!products.children.length) products.append(element("p", "Add your first product from its label."));

  const meal = byId("meal");
  meal.replaceChildren();
  let short = false;
  for (const [id, grams] of Object.entries(breakfast.items)) {
    const product = workspace.products[id];
    const line = element("div", "", "nutrition-row");
    const info = element("div", "", "nutrition-product");
    info.append(element("strong", product.name + " · " + display(grams) + " g"));
    if (!breakfast.eaten) {
      const left = remaining(product, grams);
      short ||= left < 0;
      const stock = left < 0 ? "Missing " + display(-left) + " g" : "After breakfast " + display(left) + " g";
      info.append(element("small", "In stock " + display(product.stock) + " g · " + stock));
    }
    line.append(info);
    if (!breakfast.eaten) line.append(button("Edit portion", () => portionDialog(id)));
    meal.append(line);
  }
  if (!meal.children.length) meal.append(element("p", "Choose products to build your breakfast."));
  const totals = breakfastTotals(workspace, breakfast);
  const summary = element("strong", display(totals.kcal) + " kcal · " + display(totals.protein) + " g protein");
  const extra = element("details");
  extra.append(element("summary", "Fat and carbs"),
    element("p", display(totals.fat) + " g fat · " + display(totals.carbs) + " g carbs"));
  byId("totals").replaceChildren(element("div", "", "nutrition-total"), extra);
  byId("totals").firstChild.append(summary);
  if (breakfast.eaten) byId("totals").append(element("p", "Breakfast eaten"));
  const eaten = byId("eaten");
  eaten.hidden = breakfast.eaten || !Object.keys(breakfast.items).length;
  eaten.disabled = writing || short;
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
    status.textContent = account ? "Loading Nutrition…" : "Sign in to sync your products and meals.";
    render();
  }
  if (!user || loading || writing || (page.hidden && !force)) return;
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
  const product = row.workspace.products[id];
  const portion = row.workspace.breakfasts[day]?.items[id];
  if (!day) {
    date.reportValidity();
    return;
  }
  showForm(product.name, [quantity("grams", "Portion in grams (0 removes it)", portion ?? (product.pack || 100))],
    (values) => commit((workspace) => {
      const breakfast = workspace.breakfasts[day] ?? { items: {} };
      if (breakfast.eaten) throw new Error("This breakfast is already marked as eaten.");
      const grams = Number(values.get("grams"));
      if (grams) breakfast.items[id] = grams;
      else delete breakfast.items[id];
      if (Object.keys(breakfast.items).length) workspace.breakfasts[day] = breakfast;
      else delete workspace.breakfasts[day];
    }));
}

const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Riga" }).format(new Date());
date.value = today();
date.required = true;
date.addEventListener("change", () => {
  if (!date.value) date.value = today();
  render();
});
byId("add").addEventListener("click", () => productDialog());
byId("close").addEventListener("click", () => { if (!writing) dialog.close(); });
dialog.addEventListener("cancel", (event) => { if (writing) event.preventDefault(); });
byId("sign-in").addEventListener("click", () => document.getElementById("cloud-access").click());
byId("eaten").addEventListener("click", async () => {
  const day = date.value;
  try { await commit((workspace) => eatBreakfast(workspace, day)); }
  catch (error) { status.textContent = error.message; }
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
document.querySelector('[data-page="nutrition"]').addEventListener("click", () => void refresh(true));
document.addEventListener("visibilitychange", () => { if (!document.hidden) void refresh(); });
window.addEventListener("online", () => void refresh());
window.setInterval(() => { if (!document.hidden) void refresh(); }, 12000);
void refresh();
