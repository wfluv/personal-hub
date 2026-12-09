// Personal Hub — Debts & Credits.
// Every debt, including its payment history, is a single cloud-synced record.
import { queueCloudDiff } from "./cloud.js?v=nutrition-1";

import { ACCOUNTS, DEBTS_KEY as KEY, getStoredDebts, sumPayments, paidCents, debtRemaining as remaining } from "./finance-model.js?v=debt-balance-1";
const $ = (selector) => document.querySelector(selector);
const money = (amount) => new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" }).format(amount);
const cents = (amount) => Math.round((amount + Number.EPSILON) * 100);
const decimalAmount = (value) => { const raw = value.trim(); return /^\d{1,9}(?:[.,]\d{1,2})?$/.test(raw) ? Number(raw.replace(",", ".")) : NaN; };
const uid = () => "debt-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const validDate = (str) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const date = new Date(str + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === str;
};
function rigaTodayString() {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Riga", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type).value;
  return [get("year"), get("month"), get("day")].join("-");
}
const formatDate = (str) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(str + "T00:00:00Z"));
let debts = getStoredDebts();
let currentId = null;
let editingId = null;
let ready = false;
let reordering = false;
const ORDER_KEY = "personal-hub:debt-card-order:v1";
function readOrder() {
  try {
    const saved = JSON.parse(localStorage.getItem(ORDER_KEY));
    return Array.isArray(saved) ? saved.filter((id) => typeof id === "string") : [];
  } catch { return []; }
}
let order = readOrder();

export function orderedDebtIds(ids, preferred) {
  const available = new Set(ids);
  return [...preferred.filter((id) => available.delete(id)), ...available];
}
export function moveDebtId(ids, id, target) {
  const from = ids.indexOf(id);
  if (from < 0 || target < 0 || target >= ids.length || target === from) return ids;
  const next = [...ids];
  next.splice(from, 1);
  next.splice(target, 0, id);
  return next;
}
function applyOrder(ids, id, target, focusAction) {
  const next = moveDebtId(ids, id, target);
  if (next === ids) return;
  order = next;
  let stored = true;
  try { localStorage.setItem(ORDER_KEY, JSON.stringify(order)); }
  catch { stored = false; }
  renderDebts();
  const tile = [...$("#debts-list").children].find((item) => item.dataset.debtId === id);
  if (focusAction) {
    const control = tile?.querySelector('[data-move="' + focusAction + '"]:not(:disabled)')
      ?? tile?.querySelector("button[data-move]:not(:disabled)");
    control?.focus();
  }
  const name = debts.find((debt) => debt.id === id)?.name ?? "Card";
  $("#debt-order-status").textContent = name + " moved to " + (target + 1) + " of " + ids.length
    + (stored ? "." : ". This device couldn't save the order.");
}

function attachGrip(grip, tile, ids, id) {
  let drag;
  function clean() {
    drag?.over?.classList.remove("is-drop-target");
    tile.classList.remove("is-dragging");
    drag = null;
  }
  grip.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    grip.setPointerCapture(event.pointerId);
  });
  grip.addEventListener("pointermove", (event) => {
    if (!drag || drag.pointer !== event.pointerId) return;
    if (!drag.active && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
    drag.active = true;
    tile.classList.add("is-dragging");
    const over = document.elementFromPoint(event.clientX, event.clientY)?.closest(".debt-tile");
    drag.over?.classList.remove("is-drop-target");
    drag.over = over && over !== tile ? over : null;
    drag.over?.classList.add("is-drop-target");
  });
  grip.addEventListener("pointerup", (event) => {
    if (!drag || drag.pointer !== event.pointerId) return;
    const target = drag.over?.dataset.debtId;
    clean();
    if (target) applyOrder(ids, id, ids.indexOf(target));
  });
  grip.addEventListener("pointercancel", clean);
  grip.addEventListener("lostpointercapture", clean);
}
function persist(next) {
  const previous = debts;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    debts = next;
    queueCloudDiff(KEY, previous, next);
    renderDebts();
    window.dispatchEvent(new Event("hub-debts-changed"));
    return true;
  } catch {
    alert("Couldn't save debt data on this device.");
    return false;
  }
}
function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}
function fieldSummary(label, value) {
  const row = node("div", "debt-detail-info");
  row.append(node("span", "", label), node("strong", "", value));
  return row;
}
export function renderDebts() {
  if (!ready) return;
  const list = $("#debts-list");
  list.replaceChildren();
  const outstanding = debts.reduce((sum, debt) => sum + remaining(debt), 0);
  const monthly = debts.reduce((sum, debt) => sum + (remaining(debt) > 0 ? debt.monthlyCents : 0), 0);
  $("#debts-remaining").textContent = money(outstanding / 100);
  $("#debts-monthly").textContent = money(monthly / 100);
  $("#debts-empty").hidden = debts.length > 0;
  if (debts.length < 2) reordering = false;
  const reorder = $("#debt-reorder");
  reorder.hidden = debts.length < 2;
  reorder.textContent = reordering ? "Done" : "Reorder";
  reorder.setAttribute("aria-pressed", String(reordering));
  $("#debt-order-note").hidden = !reordering;
  const byId = new Map(debts.map((debt) => [debt.id, debt]));
  const ids = orderedDebtIds(byId.keys(), order);
  for (const [index, id] of ids.entries()) {
    const debt = byId.get(id);
    const balance = remaining(debt);
    const total = debt.totalCents;
    const repaid = Math.min(total, paidCents(debt));
    const progress = Math.min(100, Math.round((repaid / total) * 10000) / 100);
    const tile = node("div", "debt-tile");
    tile.dataset.debtId = id;
    const card = node(reordering ? "div" : "button", "debt-card");
    tile.append(card);
    if (!reordering) {
      card.type = "button";
      card.setAttribute("aria-label", debt.name + ", " + money(balance / 100) + " remaining. View details.");
    }
    const top = node("div", "debt-card-top");
    const title = node("div", "debt-card-title", debt.name);
    const type = node("span", "debt-type-label", debt.type === "credit" ? "Credit" : "Debt");
    const right = node("span", "debt-progress-values", money(repaid / 100) + " / " + money(total / 100));
    const nameGroup = node("div", "debt-name-group");
    nameGroup.append(title, type);
    top.append(nameGroup);
    const bar = node("div", "debt-progress-track");
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    bar.setAttribute("aria-valuenow", String(progress));
    bar.setAttribute("aria-label", "Repaid percent");
    const fill = node("div", "debt-progress-fill");
    fill.style.width = progress + "%";
    bar.append(fill);
    const amount = node("div", "debt-card-amount", money(balance / 100));
    amount.append(node("small", "", "remaining"));
    card.append(top, amount, bar, right);
    if (!reordering) {
      card.addEventListener("click", () => openDetails(debt.id));
    } else {
      const tools = node("div", "debt-move-tools");
      const grip = node("span", "debt-grip", "⠿");
      grip.setAttribute("aria-hidden", "true");
      attachGrip(grip, tile, ids, id);
      tools.append(grip);
      for (const [action, step, symbol] of [["earlier", -1, "↑"], ["later", 1, "↓"]]) {
        const control = node("button", "debt-move-button", symbol);
        control.type = "button";
        control.dataset.move = action;
        control.disabled = index + step < 0 || index + step >= ids.length;
        control.setAttribute("aria-label", "Move " + debt.name + " " + action);
        control.addEventListener("click", () => applyOrder(ids, id, index + step, action));
        tools.append(control);
      }
      tile.append(tools);
    }
    list.append(tile);
  }
}
function close(id) { const dialog = $("#" + id); if (dialog.open) dialog.close(); }
function show(id) { const dialog = $("#" + id); if (!dialog.open) dialog.showModal(); }
function clearErrors() {
  $("#debt-error").textContent = "";
  $("#debt-payment-error").textContent = "";
}
function openEditor(id = null) {
  editingId = id;
  const debt = debts.find((d) => d.id === id);
  $("#debt-editor-title").textContent = debt ? "Edit debt" : "Add debt";
  $("#debt-name").value = debt?.name || "";
  $("#debt-type").value = debt?.type || "credit";
  $("#debt-total").value = debt ? (debt.totalCents / 100).toFixed(2) : "";
  $("#debt-already-paid").value = debt ? (debt.initialPaidCents / 100).toFixed(2) : "0";
  $("#debt-monthly-payment").value = debt ? (debt.monthlyCents / 100).toFixed(2) : "0";
  $("#debt-delete").hidden = !debt;
  clearErrors();
  show("debt-editor");
}
function openDetails(id) {
  currentId = id;
  const debt = debts.find((d) => d.id === id);
  if (!debt) return;
  $("#debt-details-title").textContent = debt.name;
  const body = $("#debt-details-body");
  body.replaceChildren();
  body.append(fieldSummary("Remaining", money(remaining(debt) / 100)));
  body.append(fieldSummary("Originally", money(debt.totalCents / 100)));
  body.append(fieldSummary("Already paid before tracking", money(debt.initialPaidCents / 100)));
  body.append(fieldSummary("Monthly payment", money(debt.monthlyCents / 100)));
  const historyTitle = node("h3", "debt-history-title", "Payment history");
  body.append(historyTitle);
  if (!debt.payments.length) body.append(node("p", "debt-history-empty", "No payments recorded yet."));
  [...debt.payments].sort((a,b) => b.date.localeCompare(a.date)).forEach((payment) => {
    const row = node("div", "debt-history-row");
    const left = node("div", "debt-history-info");
    left.append(node("strong", "", money(payment.amountCents / 100)), node("small", "", formatDate(payment.date)));
    const remove = node("button", "debt-history-remove", "×");
    remove.type = "button";
    remove.title = "Delete payment";
    remove.setAttribute("aria-label", "Delete payment from " + formatDate(payment.date));
    remove.addEventListener("click", () => {
      const message = payment.account
        ? "Delete this payment and reverse its effect on the account balance?"
        : "Delete this payment?";
      if (!confirm(message)) return;
      const next = debts.map((d) => d.id === debt.id ? { ...d, payments: d.payments.filter(p => p.id !== payment.id) } : d);
      if (persist(next)) openDetails(id);
    });
    row.append(left, remove);
    body.append(row);
  });
  show("debt-details");
}
function openPayment(accountSelect) {
  const debt = debts.find((d) => d.id === currentId);
  if (!debt) return;
  $("#debt-payment-title").textContent = "Pay " + debt.name;
  $("#debt-payment-date").value = rigaTodayString();
  $("#debt-payment-amount").value = "";
  accountSelect.value = "bank";
  clearErrors();
  close("debt-details");
  show("debt-payment-dialog");
}
export function initDebts() {
  if (ready) return;
  ready = true;
  const paymentForm = $("#debt-payment-form");
  const accountSelect = paymentForm.querySelector("#debt-payment-account");
  for (const [id, label] of ACCOUNTS) accountSelect.add(new Option(label, id));
  accountSelect.add(new Option("Already reflected in balance", ""));
  $("#debt-reorder").addEventListener("click", () => {
    reordering = !reordering;
    $("#debt-order-status").textContent = "";
    renderDebts();
  });
  window.addEventListener("storage", (event) => {
    if (event.key === ORDER_KEY) { order = readOrder(); renderDebts(); }
  });
  $("#debt-add").addEventListener("click", () => openEditor());
  document.querySelectorAll("[data-close-debt]").forEach((button) =>
    button.addEventListener("click", () => close(button.dataset.closeDebt)));
  $("#debt-edit-action").addEventListener("click", () => { close("debt-details"); openEditor(currentId); });
  $("#debt-pay-action").addEventListener("click", () => openPayment(accountSelect));
  $("#debt-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = $("#debt-name").value.trim();
    const totalCents = cents(decimalAmount($("#debt-total").value));
    const initialPaidCents = cents(decimalAmount($("#debt-already-paid").value));
    const monthlyCents = cents(decimalAmount($("#debt-monthly-payment").value));
    const current = debts.find((d) => d.id === editingId);
    const existingPayments = current ? sumPayments(current) : 0;
    if (!name || !Number.isSafeInteger(totalCents) || totalCents < 1 ||
        !Number.isSafeInteger(initialPaidCents) || initialPaidCents < 0 ||
        !Number.isSafeInteger(monthlyCents) || monthlyCents < 0 ||
        initialPaidCents + existingPayments > totalCents) {
      $("#debt-error").textContent = "Check the amounts: total must cover all payments.";
      return;
    }
    const entry = {
      id: current?.id || uid(), name, type: $("#debt-type").value,
      totalCents, initialPaidCents, monthlyCents,
      payments: current?.payments || []
    };
    if (persist(current ? debts.map((d) => d.id === current.id ? entry : d) : [...debts, entry]))
      close("debt-editor");
  });
  $("#debt-delete").addEventListener("click", () => {
    const debt = debts.find((entry) => entry.id === editingId);
    if (!debt) return;
    const message = debt.payments.some((payment) => payment.account)
      ? "Delete this debt and its payment history? This also reverses its linked payments in Finance."
      : "Delete this debt and its payment history?";
    if (!confirm(message)) return;
    if (persist(debts.filter((d) => d.id !== editingId))) close("debt-editor");
  });
  paymentForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const debt = debts.find((d) => d.id === currentId);
    if (!debt) return;
    const date = $("#debt-payment-date").value;
    const amountCents = cents(decimalAmount($("#debt-payment-amount").value));
    if (!validDate(date) || !Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > remaining(debt)) {
      $("#debt-payment-error").textContent = "Enter a valid payment no larger than the remaining balance.";
      return;
    }
    const entry = { id: uid(), date, amountCents, account: accountSelect.value };
    const next = debts.map((d) => d.id === debt.id ? { ...d, payments: [...d.payments, entry] } : d);
    if (persist(next)) { close("debt-payment-dialog"); openDetails(debt.id); }
  });
  ["debt-editor","debt-details","debt-payment-dialog"].forEach((id) => {
    const dialog = $("#" + id);
    dialog.addEventListener("click", (event) => { if (event.target === dialog) close(id); });
  });
  renderDebts();
}
export function refreshDebts() {
  debts = getStoredDebts();
  renderDebts();
}
