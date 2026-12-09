'use strict';
(() => {
  const openingKey='hub2.table.opening-balance.v1';
  const baseSuggestions=['Groceries','Salary','Transport','Bills','Other'];
  const formatter=new Intl.NumberFormat('ru-LV',{style:'currency',currency:'EUR'});
  const el=id=>document.getElementById(id);
  const mark=el('ledger-pending'), form=el('opening-form'), input=el('opening-amount');
  const openingStatus=el('opening-status'), choices=el('ledger-categories');
  let ledgerRows=[], opening=null;
  function parseCents(value) {
    const str=String(value??'').trim().replace(/\u2212/g,'-').replace(/\s*€$/,'').replace(/\u00a0|\u202f/g,' ');
    const match=/^([+-]?)(\d{1,9}|\d{1,3}(?: \d{3}){1,2})(?:[,.](\d{1,2}))?$/.exec(str);
    if(!match)return null;
    const cents=Number(match[2].replace(/ /g,''))*100+Number((match[3]||'').padEnd(2,'0'));
    return match[1]==='-'?-cents:cents;
  }
  function isoDate(raw) {
    const input=String(raw??'').trim();
    let iso=input;
    const local=/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(input);
    if(local)iso=local[3]+'-'+local[2].padStart(2,'0')+'-'+local[1].padStart(2,'0');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return null;
    const date=new Date(iso+'T00:00:00Z');
    return Number.isNaN(date.getTime()) || date.toISOString().slice(0,10)!==iso ? null : iso;
  }
  function summarize(rows) {
    let incoming=0, outgoing=0, pending=0;
    for(const row of rows) {
      if(![row?.[0],row?.[1],row?.[2]].some(v=>String(v??'').trim()))continue;
      const amount=parseCents(row[1]);
      if(!isoDate(row[0])||amount===null){pending++;continue;}
      if(amount>=0)incoming+=amount;
      else outgoing-=amount;
    }
    return {incoming,outgoing,pending};
  }
  function update(rows) {
    ledgerRows=rows;
    const {incoming,outgoing,pending}=summarize(rows);
    el('account-total').textContent=opening===null?'—':formatter.format((opening+incoming-outgoing)/100);
    el('ledger-in').textContent=formatter.format(incoming/100);
    el('ledger-out').textContent=formatter.format(outgoing/100);
    mark.textContent=pending?'Не учтено: '+pending+' (проверь дату и сумму).':'';
    mark.hidden=!pending;
  }
  function updateCategories(rows) {
    const values=new Map();
    for(const label of [...baseSuggestions,...rows.map(row=>String(row?.[2]??'').trim())]) {
      if(label)values.set(label.toLowerCase(),label);
    }
    choices.replaceChildren(...[...values.values()].map(value=>{
      const opt=document.createElement('option'); opt.value=value; return opt;
    }));
  }
  function initialize(rows) {
    const stored=window.HubState.getItem(openingKey);
    if(typeof stored==='string' && /^-?\d{1,11}$/.test(stored))opening=Number(stored);
    input.value=opening===null?'':(opening/100).toFixed(2).replace('.',',');
    updateCategories(rows);
    update(rows);
  }
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const cents=parseCents(input.value);
    if(cents===null){
      openingStatus.textContent='Введи сумму, например 250,00.';
      openingStatus.hidden=false;
      input.setAttribute('aria-invalid','true');
      return;
    }
    input.removeAttribute('aria-invalid');
    openingStatus.hidden=true;
    opening=cents;
    window.HubState.setItem(openingKey,String(cents));
    update(ledgerRows);
  });
  window.HubLedger=Object.freeze({parseCents,isoDate,summarize,initialize,update,updateCategories});
})();
