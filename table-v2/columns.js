'use strict';
(() => {
  const d = document, grid = d.querySelector('#column-grid'), dialog = d.querySelector('#column-picker');
  if (!grid || !dialog) return;
  const scroll = grid.parentElement, cols = [...grid.querySelectorAll('col:not(.grid-extension)')], headers = [...grid.querySelectorAll('th:not(.grid-extension)')];
  const preview = d.querySelector('#icon-preview'), palette = d.querySelector('#column-colors'), options = d.querySelector('#column-icons'), widthField = d.querySelector('#column-width');
  const storageKey = 'hub2.table.column-layout.v1', min = 60, max = 760;
  const clamp = value => Math.max(min, Math.min(max, Math.round(value)));
  const colors = [['Графитовый','#272727'],['Красный','#c73632'],['Оранжевый','#bc550f'],['Жёлтый','#976900'],['Зелёный','#087943'],['Синий','#1368c1'],['Фиолетовый','#7843bb']];
  const icons = {
    plus:['Без значка','M12 5v14M5 12h14'],
    folder:['Папка','M3 8a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
    coin:['Монета','M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20zm3-14h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9m3-10v12'],
    book:['Книга','M6 4h12v16H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm-2 13a2 2 0 0 1 2-2h12'],
    cap:['Учёба','M2 9l10-5 10 5-10 5zM6 11v5a9 9 0 0 0 12 0v-5m4-2v6'],
    pencil:['Карандаш','M4 20l5-1 11-11a2 2 0 0 0-4-4L5 15zM14 6l4 4'],
    code:['Код','M8 5H6v4l-2 3 2 3v4h2m8-14h2v4l2 3-2 3v4h-2'],
    terminal:['Терминал','M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm2 5l3 3-3 3m6 0h3'],
    music:['Музыка','M9 17V6l10-2v11M9 8l10-2M9 17a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0zm10-2a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0z'],
    bag:['Портфель','M4 8h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zm4 0V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'],
    chart:['График','M3 20h18V9h-5V4h-5v12H7v-4H3zm4-4v4m4-4v4m5-11v11'],
    weight:['Гиря','M7 10L4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2l-3 5M8 21a7 7 0 1 1 8 0z'],
    dumbbell:['Гантель','M3 8v8m3-10v12m12-12v12m3-10v8M6 12h12'],
    list:['Блокнот','M7 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm-4 4h4m-4 4h4m-4 4h4m3-7h6m-6 4h4'],
    plane:['Самолёт','M3 10l7 2 4-4-6-4 2-2 7 3 3-2a1 1 0 0 1 2 2l-3 3 3 7-2 2-4-6-4 4 2 7-2 1-3-6-6-3z'],
    globe:['Глобус','M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20zm-10-10h20M12 2c5 5 5 15 0 20-5-5-5-15 0-20z'],
    tool:['Инструмент','M21 5l-4 4-3-3 4-4a6 6 0 0 0-7 8l-8 8a2 2 0 0 0 3 3l8-8a6 6 0 0 0 7-8z'],
    heart:['Сердце','M12 21S2 15 2 8a5 5 0 0 1 10-1A5 5 0 0 1 22 8c0 7-10 13-10 13z'],
    plant:['Растение','M5 12h14l-2 8H7zm7 0V6m0 4C7 10 5 7 5 3c4 0 7 2 7 7zm0 0c0-5 3-7 7-7 0 4-2 7-7 7z'],
    tag:['Ярлык','M3 4h8l10 10-7 7L4 11zM8 8h.1'],
    calendar:['Календарь','M4 6h16v15H4zM4 10h16M8 3v5m8-5v5m-8 6h3m3 0h2'],
    home:['Дом','M2 11l10-8 10 8M5 10v10h5v-6h4v6h5V10'],
    basket:['Корзина','M3 10h18l-2 10H5zm4 0 4-6m6 6-4-6m-5 9v4m4-4v4m4-4v4'],
    card:['Карта','M3 5h18v14H3zm0 5h18M7 15h4'],
    fork:['Еда','M5 3v5a3 3 0 0 0 6 0V3M8 3v18m10-18c-2 2-3 5-3 9h4v9m0-18v9'],
    star:['Звезда','M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z']
  };
  const makeIcon = key => {
    const svg = d.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
    const path = d.createElementNS(svg.namespaceURI,'path'); path.setAttribute('d',icons[key][1]); svg.append(path);
    return svg;
  };
  const keys = Object.keys(icons);
  let saved; try { saved = JSON.parse(window.HubState.getItem(storageKey)); } catch {}
  const available = Math.max(510,scroll.clientWidth);
  const maxColumns = 64, newWidth = 144;
  const addButton = d.querySelector('#add-column'), status = d.querySelector('#column-status');
  const layout = [];
  function readColumn(i, fallback) {
    const item = Array.isArray(saved) && saved[i] && typeof saved[i] === 'object' ? saved[i] : {};
    return {width:clamp(Number.isFinite(item.width) ? item.width : fallback), icon:keys.includes(item.icon) ? item.icon : (['calendar','coin','tag'][i] || 'plus'), color:Number.isInteger(item.color) && colors[item.color] ? item.color : 0};
  }
  function appendCells() {
    const col = d.createElement('col'), header = d.createElement('th');
    cols[0].parentElement.insertBefore(col,cols[0].parentElement.lastElementChild);
    header.scope = 'col';
    headers[0].parentElement.insertBefore(header,headers[0].parentElement.lastElementChild);
    cols.push(col);
    headers.push(header);
    for (const body of grid.tBodies) for (const row of body.rows) row.insertCell(row.cells.length-1);
    return header;
  }
  const defaults = [.16,.23,.23,.38];
  const count = Math.max(headers.length, Array.isArray(saved) ? Math.min(saved.length,maxColumns) : 0);
  for (let i=0; i<count; i++) {
    if (i>=headers.length) appendCells();
    layout.push(readColumn(i,defaults[i] ? Math.max(i===0 ? 120 : min,available*defaults[i]) : newWidth));
  }
  const persist = () => { try { window.HubState.setItem(storageKey,JSON.stringify(layout)); } catch {} };
  const buttons = [], grips = [];
  let active, draft;
  const applySizes = () => {
    grid.style.setProperty('--column-width-total',layout.reduce((sum,c) => sum + c.width,0) + 'px');
    cols.forEach((col,i) => { col.style.width = layout[i].width + 'px'; grips[i].setAttribute('aria-valuenow',layout[i].width); });
  };
  const renderHeader = i => {
    const item = layout[i], btn = buttons[i];
    btn.classList.toggle('is-empty',item.icon === 'plus');
    btn.style.color = item.icon === 'plus' ? '' : colors[item.color][1];
    btn.replaceChildren(makeIcon(item.icon));
    btn.setAttribute('aria-label','Значок столбца '+(i+1)+(item.icon === 'plus' ? '' : ': '+icons[item.icon][0]));
    btn.title=['Дата · выбрать значок','Сумма · выбрать значок','Категория · выбрать значок'][i] || 'Выбрать значок';
  };
  const renderPicker = () => {
    preview.replaceChildren(makeIcon(draft.icon)); preview.style.color = colors[draft.color][1];
    [...palette.children].forEach((el,i) => el.setAttribute('aria-pressed',String(i === draft.color)));
    [...options.children].forEach((el,i) => el.setAttribute('aria-pressed',String(keys[i] === draft.icon)));
  };
  const createOption = (parent,classname,label,visual,action) => {
    const button = d.createElement('button'); button.type = 'button'; button.className = classname;
    button.title = label; button.setAttribute('aria-label',label); button.append(visual);
    button.addEventListener('click',action); parent.append(button); return button;
  };
  colors.forEach(([label,value],i) => {
    const swatch = d.createElement('span');
    const btn = createOption(palette,'color-option',label,swatch,() => { draft.color = i; renderPicker(); });
    btn.style.color = value;
  });
  keys.forEach(key => createOption(options,'icon-option',icons[key][0],makeIcon(key),() => { draft.icon = key; renderPicker(); }));
  function mountColumn(header,i) {
    const button = d.createElement('button'); button.type = 'button'; button.className = 'column-icon';
    button.title = 'Выбрать значок'; button.setAttribute('aria-haspopup','dialog');
    buttons.push(button); header.append(button); renderHeader(i);
    button.addEventListener('click',() => {
      active = i; draft = {...layout[i]}; widthField.value = String(draft.width);
      renderPicker(); dialog.showModal();
    });
    const grip = d.createElement('div'); grip.className = 'column-grip'; grip.tabIndex = 0;
    grip.setAttribute('role','separator'); grip.setAttribute('aria-label','Ширина столбца '+(i+1));
    grip.setAttribute('aria-orientation','vertical'); grip.setAttribute('aria-valuemin',min); grip.setAttribute('aria-valuemax',max);
    grip.title = 'Потяните, чтобы изменить ширину'; header.append(grip); grips.push(grip);
    let drag;
    const setWidth = width => { layout[i].width = clamp(width); applySizes(); };
    grip.addEventListener('pointerdown',event => {
      if (!event.isPrimary || event.button !== 0) return;
      drag = {id:event.pointerId,x:event.clientX,width:layout[i].width,scroll:scroll.scrollLeft};
      grip.setPointerCapture(event.pointerId); grip.classList.add('dragging'); scroll.classList.add('is-resizing');
      event.preventDefault();
    });
    grip.addEventListener('pointermove',event => {
      if (drag?.id === event.pointerId) setWidth(drag.width + event.clientX - drag.x + scroll.scrollLeft - drag.scroll);
    });
    const finish = event => {
      if (drag?.id !== event.pointerId) return;
      drag = null; grip.classList.remove('dragging'); scroll.classList.remove('is-resizing'); persist();
    };
    grip.addEventListener('pointerup',finish); grip.addEventListener('pointercancel',finish); grip.addEventListener('lostpointercapture',finish);
    grip.addEventListener('keydown',event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const direction = event.key === 'ArrowLeft' ? -1 : 1;
      setWidth(event.key === 'Home' ? min : event.key === 'End' ? max : layout[i].width + direction * (event.shiftKey ? 30 : 10)); persist();
    });
  }
  headers.forEach(mountColumn);
  applySizes();
  addButton.hidden = false;
  addButton.disabled = layout.length >= maxColumns;
  addButton.addEventListener('click',() => {
    if (layout.length >= maxColumns) return;
    const i = layout.length;
    layout.push({width:newWidth,icon:'plus',color:0});
    mountColumn(appendCells(),i);
    applySizes();
    persist();
    grid.dispatchEvent(new Event('hub:column-added'));
    status.textContent = 'Добавлен столбец '+(i+1);
    addButton.disabled = layout.length >= maxColumns;
    headers[i].scrollIntoView({block:'nearest',inline:'end'});
    buttons[i].focus({preventScroll:true});
  });
  d.querySelector('#picker-save').addEventListener('click',() => {
    if (!widthField.reportValidity()) return;
    if (Number.isFinite(widthField.valueAsNumber)) draft.width = clamp(widthField.valueAsNumber);
    layout[active] = draft; applySizes(); renderHeader(active); persist(); dialog.close();
  });
  dialog.addEventListener('click',event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
})();
