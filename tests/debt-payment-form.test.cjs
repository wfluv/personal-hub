const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('only the Debts payment form owns the account selector', () => {
  const html = fs.readFileSync('legacy.html', 'utf8');
  assert.equal((html.match(/\bid="debt-payment-account"/g) || []).length, 1);
  const debtForm = html.match(/<form\b[^>]*\bid="debt-payment-form"[^>]*>([\s\S]*?)<\/form>/);
  assert.ok(debtForm);
  assert.match(debtForm[1], /<select\b[^>]*\bid="debt-payment-account"/);
  const salaryForm = html.match(/<form\b[^>]*\bid="payment-form"[^>]*>([\s\S]*?)<\/form>/);
  assert.ok(salaryForm);
  assert.doesNotMatch(salaryForm[1], /debt-payment-account/);
  assert.match(salaryForm[1], /<button\b[^>]*\btype="submit"/);
});
