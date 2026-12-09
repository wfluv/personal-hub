const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const window = {};
const elements = new Map();
const element = () => ({textContent:'',value:'',hidden:false,addEventListener(type, handler){this[type]=handler;},replaceChildren(){},setAttribute(){},removeAttribute(){}});
const document = {getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id);},createElement:element};
const store = new Map();
window.HubState={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
vm.runInNewContext(fs.readFileSync('table-v2/ledger.js','utf8'),{window,document});
const ledger=window.HubLedger;
test('amounts accept signed euros and exact cents, malformed amounts do not count',()=>{
  assert.equal(ledger.parseCents('−1\u202f234,56 €'),-123456);
  assert.equal(ledger.parseCents('+500.01'),50001);
  assert.equal(ledger.parseCents('0'),0);
  assert.equal(ledger.parseCents('1,001'),null);
  assert.equal(ledger.parseCents('12e2'),null);
  assert.equal(ledger.parseCents(''),null);
});
test('transaction dates validate both existing local text and ISO',()=>{
  assert.equal(ledger.isoDate('9.12.2026'),'2026-12-09');
  assert.equal(ledger.isoDate('2026-12-09'),'2026-12-09');
  assert.equal(ledger.isoDate('2026-02-29'),null);
  assert.equal(ledger.isoDate('2024-02-29'),'2024-02-29');
});
test('opening balance plus valid rows, pending rows are excluded',()=>{
  const rows=[['2026-12-09','+80,00','Salary'],['2026-12-10','-12,50','Groceries'],['','-2','Other'],['2026-12-09','bad','Other'],[]];
  const result=ledger.summarize(rows);
  assert.equal(result.incoming,8000);assert.equal(result.outgoing,1250);assert.equal(result.pending,2);
  ledger.initialize(rows);
  assert.equal(elements.get('account-total').textContent,'—');
  elements.get('opening-amount').value='250,00';
  elements.get('opening-form').submit({preventDefault(){}});
  assert.equal(store.get('hub2.table.opening-balance.v1'),'25000');
  assert.match(elements.get('account-total').textContent,/317,50/);
  assert.equal(elements.get('ledger-pending').hidden,false);
});
