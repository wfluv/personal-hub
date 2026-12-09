'use strict';
(() => {
  const d=document, form=d.querySelector('#auth-form'), authStatus=d.querySelector('#auth-status'), root=d.querySelector('#workspace');
  const status=d.querySelector('#cloud-status'), retry=d.querySelector('#save-retry'), signOut=d.querySelector('#sign-out');
  const db=window.supabase.createClient(window.HubConfig.url,window.HubConfig.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  const allowed=new Set(['hub2.table.column-layout.v1','hub2.table.entries.v1','hub2.table.opening-balance.v1']);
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
    state=Object.fromEntries([...allowed].filter(k=>typeof load.data?.payload?.[k]==='string').map(k=>[k,load.data.payload[k]]));
    root.hidden=false;
    await import('./columns.js?v=ledger1');
    await import('./rows.js?v=ledger1');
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
      form.elements.password.value='';
      await openWorkspace(data.user);
    }catch{
      root.hidden=true;
      authStatus.textContent='Не удалось загрузить таблицу. Попробуй войти ещё раз.';
    }finally{submit.disabled=false;}
  });
  (async()=>{
    submit.disabled=true;
    try {
      const current=await db.auth.getSession();
      if(current.data.session) await openWorkspace(current.data.session.user);
    } catch {
      root.hidden=true;
      authStatus.textContent='Не удалось открыть сохранённую сессию. Войди вручную.';
    } finally {submit.disabled=false;}
  })();
})();
