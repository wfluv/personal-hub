'use strict';
(() => {
  const d = document, grid = d.querySelector('#column-grid'), button = d.querySelector('#add-row');
  if (!grid || !button || !grid.tBodies[0]) return;
  const body = grid.tBodies[0], error = d.querySelector('#row-save-error'), ledger = window.HubLedger;
  const key = 'hub2.table.entries.v1', minRows = body.rows.length, maxRows = 250, maxLength = 500;
  function read() {
    try {
      const value = JSON.parse(window.HubState.getItem(key));
      return Array.isArray(value) ? value.slice(0,maxRows).map(row => Array.isArray(row) ? row.slice(0,64).map(cell => typeof cell === 'string' ? cell.slice(0,maxLength) : '') : []) : [];
    } catch { return []; }
  }
  let rows = read();
  while (rows.length<minRows) rows.push([]);
  function persist() {
    try {
      window.HubState.setItem(key,JSON.stringify(rows)); error.hidden = true;
    } catch {
      error.textContent = 'Браузер не смог сохранить записи. Не закрывай страницу, если они нужны.';
      error.hidden = false;
    }
  }
  function appendEmptyRow() {
    const row = body.insertRow(), count = grid.tHead.rows[0].cells.length - 1;
    for (let i=0;i<count;i++) row.insertCell();
    const extension = row.insertCell(); extension.className = 'grid-extension'; extension.setAttribute('aria-hidden','true');
    return row;
  }
  function mountInputs(row,r) {
    Array.from(row.cells).forEach((cell,c) => {
      if (cell.classList.contains('grid-extension') || cell.firstElementChild) return;
      const input = d.createElement('input');
      const value=rows[r]?.[c] ?? '';
      const normalizedDate=c===0 ? ledger.isoDate(value) : null;
      input.type=c===0 && (!value || normalizedDate) ? 'date' : 'text';
      input.maxLength=c===1 ? 25 : maxLength;
      input.autocomplete='off';
      input.className='grid-cell-input';
      const headings=['Дата','Сумма','Категория'];
      input.setAttribute('aria-label',(headings[c] || 'Столбец '+(c+1))+', строка '+(r+1));
      if(c===1){input.inputMode='text';input.title='Доход: 50; расход: -12,50';input.placeholder='±0,00';input.classList.add('ledger-amount');}
      if(c===2)input.setAttribute('list','ledger-categories');
      if(c===0){input.classList.add('ledger-date');input.title='Дата операции';}
      input.value = normalizedDate || value;
      cell.append(input);
      const markValidity=()=>{
        if(c>1)return;
        const valid=!input.value || (c===0 ? ledger.isoDate(input.value)!==null : ledger.parseCents(input.value)!==null);
        if(valid) input.removeAttribute('aria-invalid'); else input.setAttribute('aria-invalid','true');
      };
      markValidity();
      input.addEventListener('input', () => {
        rows[r][c] = input.value; markValidity(); persist(); ledger.update(rows);
      });
      if(c===0 && input.type==='text') input.addEventListener('change',()=>{
        const valid=ledger.isoDate(input.value);
        if(!input.value || valid){input.type='date';input.value=valid || '';rows[r][c]=input.value;persist();ledger.update(rows);}
      });
      if(c===2)input.addEventListener('change',()=>ledger.updateCategories(rows));
      input.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault();
        const next = body.rows[r + (event.shiftKey ? -1 : 1)]?.cells[c]?.firstElementChild;
        if (next) next.focus();
        else if (!event.shiftKey && r === body.rows.length-1) addRow(c);
      });
    });
  }
  function addRow(column = 0) {
    if (rows.length>=maxRows) return;
    const i=rows.length;
    rows.push([]);
    const row=appendEmptyRow();
    mountInputs(row,i); persist();
    button.disabled=rows.length>=maxRows;
    row.cells[column]?.firstElementChild?.focus();
  }
  while (body.rows.length<rows.length) appendEmptyRow();
  Array.from(body.rows).forEach(mountInputs);
  grid.addEventListener('hub:column-added', () => Array.from(body.rows).forEach(mountInputs));
  button.hidden=false;
  button.disabled=rows.length>=maxRows;
  button.addEventListener('click',()=>addRow());
  ledger.initialize(rows);
})();
