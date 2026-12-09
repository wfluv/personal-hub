'use strict';
(() => {
'use strict';
(() => {
  const openingKey='hub2.table.opening-balance.v1', splitKey='hub2.table.account-split.v1';
  const methodsKey='hub2.table.payment-methods.v1';
  const accounts=['cash','card'];
  const isMethod=value=>accounts.includes(value);
  const baseSuggestions=['Groceries','Salary','Transport','Bills','Other'];
  const formatter=new Intl.NumberFormat('ru-LV',{style:'currency',currency:'EUR'});
  const el=id=>document.getElementById(id);
  const mark=el('ledger-pending'), form=el('opening-form'), input=el('opening-amount');
  const openingStatus=el('opening-status'), choices=el('ledger-categories');
  const splitForm=el('split-form'), splitStatus=el('split-status');
  const splitInputs={cash:el('split-cash-input'),card:el('split-card-input')};
  let ledgerRows=[], opening=null, split={cash:null,card:null};
  let methods=Object.create(null), anchor={cash:0,card:0};
  // Rows are append-only. Keep method metadata separate from user-defined cells.
  function loadMethods() {
    try {
      const loaded=JSON.parse(window.HubState.getItem(methodsKey));
      for(const [row,method] of Object.entries(loaded||{})){
        if(/^(0|[1-9]\d{0,2})$/.test(row) && Number(row)<250 && isMethod(method)) methods[row]=method;
      }
    } catch {}
  }
  function getMethod(row){return methods[row]||'';}
  function setMethod(row,method){
    if(isMethod(method))methods[row]=method;else delete methods[row];
    window.HubState.setItem(methodsKey,JSON.stringify(methods));
    update(ledgerRows);
  }
  const splitEditor=el('split-editor');
  splitEditor.addEventListener('toggle',()=>{
    if(!splitEditor.open)return;
    const {net}=summarize(ledgerRows);
    for(const k of accounts){
      const live=split[k]===null?null:split[k]+net[k]-anchor[k];
      splitInputs[k].value=live===null?'':(live/100).toFixed(2).replace('.',',');
      splitInputs[k].removeAttribute('aria-invalid');
    }
    splitStatus.hidden=true;
  });
  function renderSplit(total,net,counts) {
    const balance={};
    for(const k of accounts){
      balance[k]=split[k]===null?(counts[k]?net[k]:null):split[k]+net[k]-anchor[k];
      el('split-'+k).textContent=balance[k]===null?'—':formatter.format(balance[k]/100);
    }
    el('split-no-base').hidden=!accounts.some(k=>split[k]===null&&counts[k]>0);
    const diff=total===null?null:total-(balance.cash??0)-(balance.card??0);
    el('split-remainder-row').hidden=diff===null || diff===0 || (balance.cash===null && balance.card===null);
    el('split-remainder-label').textContent=diff<0?'Разница со счётом':'Без разбивки';
    el('split-remainder').textContent=diff===null?'—':formatter.format(diff/100);
  }
  splitForm.addEventListener('submit',event=>{
    event.preventDefault();
    let invalid=false;
    const next={};
    for(const k of accounts){
      const field=splitInputs[k], raw=field.value.trim(), value=raw?parseCents(raw):null;
      const bad=!!raw && (value===null || (k==='cash' && value<0));
      if(bad){field.setAttribute('aria-invalid','true');if(!invalid)field.focus();invalid=true;}
      else field.removeAttribute('aria-invalid');
      next[k]=value;
    }
    splitStatus.hidden=!invalid;
    if(invalid){splitStatus.textContent='Проверь суммы. Кэш не может быть отрицательным.';return;}
    split=next;
    // Manual figures are today's balances; assigned transactions already in them must not be added again.
    anchor=summarize(ledgerRows).net;
    window.HubState.setItem(splitKey,JSON.stringify({...split,anchor}));
    el('split-editor').open=false;
    el('split-editor').querySelector('summary').focus();
    update(ledgerRows);
  });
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
    const net={cash:0,card:0}, counts={cash:0,card:0};
    for(const [index,row] of rows.entries()) {
      if(![row?.[0],row?.[1],row?.[2]].some(v=>String(v??'').trim()))continue;
      const amount=parseCents(row[1]);
      if(!isoDate(row[0])||amount===null){pending++;continue;}
      if(amount>=0)incoming+=amount;
      else outgoing-=amount;
      const method=getMethod(index);
      if(isMethod(method)){net[method]+=amount;counts[method]++;}
    }
    return {incoming,outgoing,pending,net,counts};
  }
  function update(rows) {
    ledgerRows=rows;
    const {incoming,outgoing,pending,net,counts}=summarize(rows);
    const total=opening===null?null:opening+incoming-outgoing;
    el('account-total').textContent=total===null?'—':formatter.format(total/100);
    renderSplit(total,net,counts);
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
    try {
      const loaded=JSON.parse(window.HubState.getItem(splitKey));
      for(const k of accounts){
        const cents=loaded?.[k], recordedNet=loaded?.anchor?.[k];
        if(Number.isSafeInteger(cents)&&Math.abs(cents)<100000000000&&(k==='card'||cents>=0))split[k]=cents;
        if(Number.isSafeInteger(recordedNet)&&Math.abs(recordedNet)<25000000000000)anchor[k]=recordedNet;
      }
    } catch {}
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
  window.HubLedger=Object.freeze({parseCents,isoDate,summarize,initialize,update,updateCategories,loadMethods,getMethod,setMethod});
})();

function mountColumns() {
  const d = document, grid = d.querySelector('#column-grid'), dialog = d.querySelector('#column-picker');
  if (!grid || !dialog) return;
  const scroll = grid.parentElement, cols = [...grid.querySelectorAll('col:not(.grid-extension)')], headers = [...grid.querySelectorAll('th:not(.grid-extension)')];
  const preview = d.querySelector('#icon-preview'), palette = d.querySelector('#column-colors'), options = d.querySelector('#column-icons'), widthField = d.querySelector('#column-width');
  const nameField=d.querySelector('#column-name');
  const defaultNames=['Дата','Сумма','Категория'];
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
  const categoryEditor = mountCategories({icons,keys,makeIcon});
  window.HubCategories=categoryEditor;
  let saved; try { saved = JSON.parse(window.HubState.getItem(storageKey)); } catch {}
  const available = Math.max(510,scroll.clientWidth);
  const maxColumns = 64, newWidth = 144;
  const addButton = d.querySelector('#add-column'), status = d.querySelector('#column-status');
  const layout = [];
  function readColumn(i, fallback) {
    const item = Array.isArray(saved) && saved[i] && typeof saved[i] === 'object' ? saved[i] : {};
    return {name:typeof item.name==='string'?item.name.trim().slice(0,60):(defaultNames[i]||''),width:clamp(Number.isFinite(item.width) ? item.width : fallback), icon:keys.includes(item.icon) ? item.icon : (['calendar','coin','tag'][i] || 'plus'), color:Number.isInteger(item.color) && colors[item.color] ? item.color : 0};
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
    if(item.name){
      const label=d.createElement('span');
      label.className='column-name-label'; label.textContent=item.name;
      btn.append(label);
    }
    const label=item.name||'Столбец '+(i+1);
    btn.setAttribute('aria-label',label+' · Настроить столбец');
    btn.title=label+' · Настроить столбец';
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
      nameField.value=draft.name; renderPicker(); dialog.showModal();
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
    layout.push({width:newWidth,icon:'plus',color:0,name:''});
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
    draft.name=nameField.value.trim().slice(0,60);
    layout[active] = draft; applySizes(); renderHeader(active); persist(); dialog.close();
  });
  nameField.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&!event.isComposing){event.preventDefault();d.querySelector('#picker-save').click();}
  });
  dialog.addEventListener('click',event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
}
const dateCaption = new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
const amountCaption = new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'});
function formatShortDate(iso){
  const parts=dateCaption.formatToParts(new Date(iso+'T00:00:00Z'));
  return parts.find(part=>part.type==='month').value+' '+parts.find(part=>part.type==='day').value;
}
function mountCategories({icons,keys,makeIcon}){
  const d=document, dialog=d.querySelector('#category-picker'), form=d.querySelector('#category-form');
  const input=d.querySelector('#category-name'), preview=d.querySelector('#category-preview'), palette=d.querySelector('#category-colors'), iconGrid=d.querySelector('#category-icons');
  const storageKey='hub2.table.category-styles.v1';
  const colors=[
    ['Розовый','#f4ddda','#743632'],['Зелёный','#dbeddc','#245639'],
    ['Синий','#dce9fb','#244975'],['Фиолетовый','#e9e0f6','#54377e'],
    ['Жёлтый','#f8edc8','#624d12'],['Серый','#ecece9','#44443e'],
    ['Бирюзовый','#d8efea','#235a53']
  ];
  const defaultStyles={groceries:{color:0,icon:'basket'},salary:{color:1,icon:'coin'},transport:{color:2,icon:'plane'},bills:{color:3,icon:'card'}};
  const normalize=label=>String(label??'').trim().toLowerCase();
  const renders=[];
  let styles=Object.create(null), active, draft, labelKey;
  try{
    const parsed=JSON.parse(window.HubState.getItem(storageKey));
    if(parsed && typeof parsed==='object' && !Array.isArray(parsed))styles=Object.assign(Object.create(null),parsed);
  }catch{}
  function styleFor(label){
    const key=normalize(label);
    if(!key)return {color:5,icon:''};
    let hash=0;for(let i=0;i<key.length;i++)hash=(hash*33+key.charCodeAt(i))>>>0;
    const candidate=styles[key]||Object.prototype.hasOwnProperty.call(defaultStyles,key)&&defaultStyles[key]||{color:hash%colors.length,icon:''};
    return {color:Number.isInteger(candidate.color)&&colors[candidate.color]?candidate.color:5,icon:keys.includes(candidate.icon)&&candidate.icon!=='plus'?candidate.icon:''};
  }
  function chip(label,style){
    const span=d.createElement('span');span.className='category-chip';
    const color=colors[style.color];span.style.setProperty('--chip-bg',color[1]);span.style.setProperty('--chip-ink',color[2]);
    if(style.icon)span.append(makeIcon(style.icon));
    const text=d.createElement('span');text.textContent=label;span.append(text);
    return span;
  }
  function renderChoices(){
    preview.replaceChildren(chip(input.value.trim()||'Категория',draft));
    for(const [i,button] of [...palette.children].entries())button.setAttribute('aria-pressed',String(i===draft.color));
    for(const button of iconGrid.children)button.setAttribute('aria-pressed',String(button.dataset.icon===draft.icon));
  }
  function makeChoice(parent,label,className,visual,onClick){
    const button=d.createElement('button');button.type='button';button.title=label;button.setAttribute('aria-label',label);
    button.className=className;button.append(visual);button.addEventListener('click',onClick);parent.append(button);return button;
  }
  colors.forEach(([label,bg,ink],i)=>{
    const dot=d.createElement('span');
    const control=makeChoice(palette,label,'color-option',dot,()=>{draft.color=i;renderChoices();});
    control.style.color=ink;dot.style.background=bg;dot.style.border='1px solid '+ink;
  });
  for(const key of keys){
    const icon=key==='plus'?'':key;
    const button=makeChoice(iconGrid,key==='plus'?'Без значка':icons[key][0],'icon-option',makeIcon(key),()=>{draft.icon=icon;renderChoices();});
    button.dataset.icon=icon;
  }
  input.addEventListener('input',()=>{
    const label=normalize(input.value);
    if(label!==labelKey){labelKey=label;draft=styleFor(label);}
    renderChoices();
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if(!active)return;
    const label=input.value.trim();
    if(!label){input.focus();return;}
    styles[normalize(label)]={...draft};
    window.HubState.setItem(storageKey,JSON.stringify(styles));
    active.commit(label);
    for(const render of renders)render();
    dialog.close();
  });
  d.querySelector('#category-cancel').addEventListener('click',()=>dialog.close());
  const remove=d.querySelector('#category-remove');
  remove.addEventListener('click',()=>{
    if(!active)return;
    active.commit('');
    for(const render of renders)render();
    dialog.close();
  });
  return {mount(cell,row,get,commit){
    const button=d.createElement('button');button.type='button';button.className='category-cell';button.setAttribute('aria-haspopup','dialog');
    const render=()=>{
      const label=get();button.replaceChildren();
      button.setAttribute('aria-label','Категория, строка '+(row+1)+(label?': '+label:''));
      if(label)button.append(chip(label,styleFor(label)));
    };
    button.addEventListener('click',()=>{
      active={commit};input.value=get();labelKey=normalize(input.value);draft=styleFor(input.value);remove.hidden=!input.value;
      renderChoices();
      dialog.showModal();
    });
    cell.append(button);renders.push(render);render();
  }};
}

function mountRows() {
  const d = document, grid = d.querySelector('#column-grid'), button = d.querySelector('#add-row');
  if (!grid || !button || !grid.tBodies[0]) return;
  const body = grid.tBodies[0], error = d.querySelector('#row-save-error'), ledger = window.HubLedger, categories = window.HubCategories;
  const key = 'hub2.table.entries.v1', minRows = body.rows.length, maxRows = 250, maxLength = 500;
  function read() {
    try {
      const value = JSON.parse(window.HubState.getItem(key));
      return Array.isArray(value) ? value.slice(0,maxRows).map(row => Array.isArray(row) ? row.slice(0,64).map(cell => typeof cell === 'string' ? cell.slice(0,maxLength) : '') : []) : [];
    } catch { return []; }
  }
  let rows = read();
  ledger.loadMethods();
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
      if(c===2){
        categories.mount(cell,r,()=>rows[r]?.[c]??'',value=>{
          rows[r][c]=value;
          persist();
          ledger.update(rows);
          ledger.updateCategories(rows);
        });
        return;
      }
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
      if(c===0){input.classList.add('ledger-date');input.title='Дата операции';}
      input.value = normalizedDate || value;
      cell.append(input);
      let dateLabel;
      const updateDate=()=>{
        if(!dateLabel)return;
        dateLabel.hidden=input.type!=='date';
        const date=ledger.isoDate(input.value);
        dateLabel.textContent=date?formatShortDate(date):'';
      };
      if(c===0){
        cell.classList.add('ledger-date-cell');
        dateLabel=d.createElement('span');dateLabel.className='ledger-date-label';dateLabel.setAttribute('aria-hidden','true');
        cell.append(dateLabel);updateDate();
        input.addEventListener('click',()=>{if(input.type==='date'&&typeof input.showPicker==='function'){try{input.showPicker();}catch{}}});
      }
      let amountLabel, amountText;
      const updateAmount=()=>{
        if(!amountLabel)return;
        const cents=ledger.parseCents(input.value);
        cell.classList.toggle('has-amount',!!input.value.trim());
        amountLabel.hidden=cents===null;
        input.classList.toggle('has-amount-caption',cents!==null);
        amountText.textContent=cents===null?'':amountCaption.format(cents/100).replace(/^-/,'−');
      };
      if(c===1){
        cell.classList.add('ledger-amount-cell');
        amountLabel=d.createElement('span');amountLabel.className='ledger-amount-label';amountLabel.setAttribute('aria-hidden','true');
        amountText=d.createElement('span');amountLabel.append(amountText);cell.append(amountLabel);updateAmount();
        const control=d.createElement('span');control.className='payment-method';
        const choice=d.createElement('select');
        choice.setAttribute('aria-label','Способ оплаты, строка '+(r+1));
        const methodOptions=[['','Без способа'],['card','Карта'],['cash','Кэш']];
        const methodIcons={'':'M5 12h.01m7 0h.01m7 0h.01',card:'M3 5h18v14H3zm0 5h18m-14 5h4',cash:'M2 6h20v12H2zm12 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM6 12h.01M18 12h.01'};
        for(const [key,label] of methodOptions){
          const option=d.createElement('option');option.value=key;option.textContent=label;choice.append(option);
        }
        const svg=d.createElementNS('http://www.w3.org/2000/svg','svg');
        svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
        const path=d.createElementNS(svg.namespaceURI,'path');svg.append(path);
        choice.value=ledger.getMethod(r);
        const render=()=>{
          control.classList.toggle('is-assigned',!!choice.value);
          path.setAttribute('d',methodIcons[choice.value]);
          choice.title=(methodOptions.find(([key])=>key===choice.value)?.[1]||'')+' · Способ оплаты';
        };
        choice.addEventListener('change',()=>{ledger.setMethod(r,choice.value);render();});
        render();control.append(svg,choice);cell.append(control);
      }
      const markValidity=()=>{
        if(c>1)return;
        const valid=!input.value || (c===0 ? ledger.isoDate(input.value)!==null : ledger.parseCents(input.value)!==null);
        if(valid) input.removeAttribute('aria-invalid'); else input.setAttribute('aria-invalid','true');
      };
      markValidity();
      const onEdit=()=>{
        rows[r][c]=input.value;markValidity();updateDate();updateAmount();persist();ledger.update(rows);
      };
      input.addEventListener('input',onEdit);
      if(c===0)input.addEventListener('change',()=>{
        if(input.type==='text'){
          const valid=ledger.isoDate(input.value);
          if(!input.value || valid){input.type='date';input.value=valid || '';}
        }
        onEdit();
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
  ledger.initialize(rows);
}
'use strict';
(() => {
  const d=document, form=d.querySelector('#auth-form'), authStatus=d.querySelector('#auth-status'), root=d.querySelector('#workspace');
  const status=d.querySelector('#cloud-status'), retry=d.querySelector('#save-retry'), signOut=d.querySelector('#sign-out');
  const db=window.supabase.createClient(window.HubConfig.url,window.HubConfig.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  const allowed=new Set(['hub2.table.column-layout.v1','hub2.table.entries.v1','hub2.table.opening-balance.v1','hub2.table.category-styles.v1','hub2.table.account-split.v1','hub2.table.payment-methods.v1']);
  let uid, revision=0, state={}, dirty=false, conflict=false, busy, timer;
  const message=(text,canRetry=false)=>{status.textContent=text;retry.hidden=!canRetry;status.parentElement.hidden=!text&&!canRetry;};
  function dataError(error) {
    return error?.code==='42501' ? 'Нет доступа к таблице. Проверь доступ аккаунта.' : 'Сохранение не подтверждено. Повтори, прежде чем закрывать страницу.';
  }
  async function flush() {
    clearTimeout(timer);
    if(busy) return busy;
    if(conflict || !dirty) return !dirty;
    const sent={...state};
    dirty=false;
    message('Сохраняю…');
    busy=(async()=>{
      try {
        let response;
        if(!revision){
          response=await db.from('personal_hub_table_workspace').insert({user_id:uid,payload:sent,revision:1}).select('revision').single();
          if(response.error?.code==='23505') conflict=true;
        }else{
          response=await db.from('personal_hub_table_workspace').update({payload:sent,revision:revision+1}).eq('user_id',uid).eq('revision',revision).select('revision').maybeSingle();
          if(!response.error&&!response.data) conflict=true;
        }
        if(conflict){
          dirty=true;
          message('Таблицу уже изменили в другом окне или на другом устройстве. Твои изменения остались в этой вкладке. Скопируй их перед повторным входом.');
          return false;
        }
        if(response.error) throw response.error;
        revision=response.data.revision;
        if(!dirty) message('Сохранено в облаке');
        return !dirty;
      }catch(error){
        dirty=true;
        message(dataError(error),true);
        return false;
      }
    })();
    try { return await busy; } finally { busy=null; if(dirty&&!conflict&&retry.hidden) timer=setTimeout(flush,450); }
  }
  window.HubState=Object.freeze({
    getItem:key=>allowed.has(key)&&typeof state[key]==='string'?state[key]:null,
    setItem:(key,value)=>{
      if(!allowed.has(key)) return;
      state[key]=String(value);
      dirty=true;
      if(conflict)return;
      clearTimeout(timer);
      message('Есть несохранённые изменения…');
      timer=setTimeout(flush,450);
    }
  });
  retry.addEventListener('click',flush);
  window.addEventListener('beforeunload',event=>{
    if(dirty||busy){event.preventDefault();event.returnValue='';}
  });
  signOut.addEventListener('click',async()=>{
    signOut.disabled=true;
    const saved=await flush();
    if(saved&&!dirty&&!busy) { await db.auth.signOut({scope:'local'}); location.reload(); }
    else {signOut.disabled=false;}
  });
  async function openWorkspace(sessionUser) {
    uid=sessionUser.id;
    const load=await db.from('personal_hub_table_workspace').select('payload,revision').eq('user_id',uid).maybeSingle();
    if(load.error) throw load.error;
    revision=load.data?.revision ?? 0;
    state=Object.assign(Object.create(null),load.data?.payload || {});
    root.hidden=false;
    mountColumns();
    mountRows();
    d.querySelector('#sign-in').hidden=true;
    signOut.hidden=false;
    message(revision?'Сохранено в облаке':'');
  }
  const submit=form.querySelector('button');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const fields=new FormData(form);
    submit.disabled=true;
    authStatus.textContent='Вхожу…';
    try{
      const {data,error}=await db.auth.signInWithPassword({email:String(fields.get('email')).trim(),password:String(fields.get('password'))});
      if(error){
        authStatus.textContent=error.code==='email_not_confirmed'?'Почта аккаунта ещё не подтверждена.':error.code==='invalid_credentials'?'Проверь почту и пароль от прежнего хаба.':'Не удалось войти. Проверь подключение и повтори.';
        return;
      }
      form.querySelector('input[name="password"]').value='';
      await openWorkspace(data.user);
    }catch(error){
      root.hidden=true;
      console.error('Personal Hub: workspace load failed', error?.code || error?.name || 'unknown');
      authStatus.textContent='Вход прошёл, но таблица не загрузилась. Обнови страницу.';
    }finally{submit.disabled=false;}
  });
  (async()=>{
    submit.disabled=true;
    try {
      const current=await db.auth.getSession();
      if(current.data.session) await openWorkspace(current.data.session.user);
    } catch (error) {
      root.hidden=true;
      console.error('Personal Hub: session workspace load failed', error?.code || error?.name || 'unknown');
      authStatus.textContent='Не удалось загрузить таблицу. Обнови страницу.';
    } finally {submit.disabled=false;}
  })();
})();

})();
