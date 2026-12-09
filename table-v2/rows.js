'use strict';
(() => {
  const d = document, grid = d.querySelector('#column-grid'), button = d.querySelector('#add-row');
  if (!grid || !button || !grid.tBodies[0]) return;
  const body = grid.tBodies[0], error = d.querySelector('#row-save-error');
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
      input.type='text'; input.maxLength=maxLength; input.autocomplete='off'; input.className='grid-cell-input';
      input.setAttribute('aria-label','Строка '+(r+1)+', столбец '+(c+1));
      input.value = rows[r]?.[c] ?? '';
      cell.append(input);
      input.addEventListener('input', () => {
        rows[r][c] = input.value; persist();
      });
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
})();
