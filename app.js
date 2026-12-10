const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const isRemote=location.hostname.endsWith('.github.io');
const [linkCode,linkToken]=(location.hash.slice(1).split('.',2));
const code=isRemote?linkCode:new URLSearchParams(location.search).get('u');const user=code==='I'?'Inês':code==='C'?'Cláudio':null;
const apiBase=isRemote?(window.LISTA_API_URL||'').replace(/\/$/,''):'';
function apiUrl(path){return apiBase+path}
function apiHeaders(headers={}){return isRemote?{...headers,Authorization:`Bearer ${linkToken||''}`} : headers}
function eventUrl(){return apiUrl('/api/events')+(isRemote?'?token='+encodeURIComponent(linkToken||''):'')}
let state={items:[],categories:[],stores:[]},editing=null,connected=false;
$('#who').textContent=user||'Escolhe o utilizador';
if(isRemote&&(!user||!linkToken||!apiBase)){document.body.innerHTML='<main class="choose"><h1>Lista de compras <span>✳</span></h1><p>Abre o teu link pessoal para aceder à lista. Se o problema persistir, confirma a configuração da aplicação.</p></main>'}else if(!user){document.body.innerHTML='<main class="choose"><span class="eyebrow">A NOSSA CASA</span><h1>Lista de compras <span>✳</span></h1><p>Quem está a utilizar a lista?</p><div class="choosebuttons"><a class="primary" href="?u=C">Cláudio</a><a class="primary" href="?u=I">Inês</a></div><p class="hint">Versão local de testes</p></main>'; } else init();
function init(){const events=new EventSource(eventUrl());events.onopen=()=>{connected=true;setConnection('receiving')};events.onerror=()=>{connected=false;setConnection('offline')};events.onmessage=e=>{setConnection('receiving');state=JSON.parse(e.data);for(const item of state.items){const pending=pendingStates.get(item.id);if(pending)Object.assign(item,pending)}render();finishReceiving()};$('#search').addEventListener('input',renderSuggestions);$('#search').addEventListener('focus',renderSuggestions);$('#search').addEventListener('keydown',e=>{if(e.key==='Escape')$('#suggestions').hidden=true;if(e.key==='Enter'){e.preventDefault();const button=$('#suggestions button');if(button)button.click()}});$('#clear').onclick=()=>{$('#search').value='';renderSuggestions();$('#search').focus()};document.addEventListener('click',e=>{if(!e.target.closest('.searchbox'))$('#suggestions').hidden=true});$('#new').onclick=()=>openEditor();$('#settings').onclick=()=>{renderManagement();$('#manage').showModal()};document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());$('#filterStore').onchange=renderItems;$('#filterCategory').onchange=renderItems;$('#itemForm').onsubmit=saveItem;$('#deleteItem').onclick=async()=>{if(confirm('Apagar este artigo definitivamente?')){if(await action('delete',{id:editing.id}))$('#editor').close()}};}
let pendingWrites=0,receiveTimer=null;
function setConnection(status){clearTimeout(receiveTimer);const current=!connected?'offline':pendingWrites?'sending':status||'synced';$('#connection').className='dot '+current;$('#statusText').textContent={offline:'Sem ligação',sending:'A enviar',receiving:'A receber',synced:'Sincronizado'}[current];}
function finishReceiving(){clearTimeout(receiveTimer);receiveTimer=setTimeout(()=>setConnection(),500)}
async function action(action,data,refresh=false){if(!connected){toast('Sem ligação. Não foi possível guardar.');return false}pendingWrites++;setConnection('sending');try{const r=await fetch(apiUrl('/api/action'),{method:'POST',headers:apiHeaders({'Content-Type':'application/json'}),body:JSON.stringify({action,data,user})});const result=await r.json();if(!r.ok)throw Error(result.error);if(refresh||!['toggle','cart','finishCart'].includes(action)){try{const latest=await fetch(apiUrl('/api/state'),{cache:'no-store',headers:apiHeaders()});if(latest.ok){state=await latest.json();visibleGroups=null;render()}}catch{toast('Guardado. A aguardar atualização da lista.')}}return true}catch(e){toast(e.message||'Não foi possível guardar.');return false}finally{pendingWrites--;setConnection()}}
function toast(msg){if($('#editor')?.open){const target=$('#formError');target.textContent=msg;target.classList.add('form-error-visible');return}const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('show'),3500)}
function options(el,values,placeholder){const old=el.value;el.innerHTML=`<option value="">${placeholder}</option>`+values.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');el.value=values.includes(old)?old:'';}
function render(){options($('#filterStore'),state.stores,'Todas as lojas');options($('#filterCategory'),state.categories,'Todas as categorias');renderItems();renderSuggestions();if($('#manage').open)renderManagement()}
function renderItems(){const store=$('#filterStore').value,cat=$('#filterCategory').value;const filtered=state.items.filter(x=>(!store||!x.stores.length||x.stores.includes(store))&&(!cat||x.category===cat));const needed=filtered.filter(x=>x.needed),other=filtered.filter(x=>!x.needed);$('#count').textContent=needed.length;$('#otherCount').textContent=other.length;list($('#needed'),needed,true);list($('#notNeeded'),other,false)}
function list(container,items,needed){if(!items.length){container.innerHTML=`<div class="empty">${needed?'Nada por aqui. Pesquisa um artigo para começar.':'Não há artigos nesta seleção.'}</div>`;return}const cats=[...new Set(items.map(x=>x.category||'Outros'))].sort((a,b)=>a.localeCompare(b,'pt'));container.innerHTML=cats.map(cat=>`<div class="group"><h3>${esc(cat)}</h3><div class="cards">${items.filter(x=>(x.category||'Outros')===cat).sort((a,b)=>a.name.localeCompare(b.name,'pt')).map(x=>`<div class="item"><button class="check ${needed?'':'checked'}" data-toggle="${x.id}" aria-label="${needed?'Marcar como comprado':'Adicionar à lista'}">${needed?'':'✓'}</button><button class="itembody" data-edit="${x.id}"><span class="itemname">${esc(x.name)}</span><span class="meta">${x.quantity?esc(x.quantity)+' · ':''}${esc(x.stores.length?x.stores.join(' · '):'Indiferente')}${x.notes?' · ✎':''}</span></button><button class="edit" data-edit="${x.id}" aria-label="Editar ${esc(x.name)}">···</button></div>`).join('')}</div></div>`).join('');container.querySelectorAll('[data-toggle]').forEach(b=>b.onclick=()=>action('toggle',{id:Number(b.dataset.toggle),needed:!needed}));container.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openEditor(state.items.find(x=>x.id===Number(b.dataset.edit))))}
function renderSuggestions(){const query=$('#search').value.trim(), box=$('#suggestions');if(!query){box.hidden=true;return}const matches=state.items.filter(x=>norm(x.name).includes(norm(query))).sort((a,b)=>a.name.localeCompare(b.name,'pt'));box.innerHTML=matches.slice(0,12).map(x=>`<button data-id="${x.id}"><span>${esc(x.name)}</span><small>${x.needed?'Já está na lista':'＋ Adicionar à lista'}</small></button>`).join('')+(!state.items.some(x=>norm(x.name)===norm(query))?`<button class="add-suggestion" data-add="1">＋ Criar “${esc(query)}”</button>`:'');box.hidden=false;box.querySelectorAll('[data-id]').forEach(b=>b.onclick=async()=>{const x=state.items.find(i=>i.id===Number(b.dataset.id));if(!x.needed){if(await action('toggle',{id:x.id,needed:true},true))toast(`${x.name} adicionado à lista`)}else toast('Este artigo já está na lista.');$('#search').value='';box.hidden=true});const add=box.querySelector('[data-add]');if(add)add.onclick=async()=>{if(await action('save',{name:query,category:'',stores:[],quantity:'',notes:''})){toast(`${query} adicionado à lista`);$('#search').value='';box.hidden=true}}}
function validateItemName(){const input=$('#name'),name=norm(input.value),duplicate=name&&state.items.find(x=>x.id!==editing?.id&&norm(x.name)===name);input.classList.toggle('input-error',!!duplicate);input.setAttribute('aria-invalid',duplicate?'true':'false');$('#nameError').textContent=duplicate?`Já existe um artigo com o nome “${duplicate.name}”.`:'';return !duplicate}
function openEditor(item){editing=item||null;$('#formTitle').textContent=item?'Editar artigo':'Novo artigo';$('#name').value=item?.name||'';options($('#category'),state.categories,'Sem categoria');$('#category').value=item?.category||'';$('#quantity').value=item?.quantity||'';$('#referencePrice').value=item?.referencePrice||'';$('#notes').value=item?.notes||'';$('#storeChecks').innerHTML=state.stores.map(s=>`<label class="chip"><input type="checkbox" value="${esc(s)}" ${item?.stores.includes(s)?'checked':''}> ${esc(s)}</label>`).join('')||'<span class="hint">Adiciona lojas nas definições.</span>';$('#deleteItem').hidden=!item;$('#formError').classList.remove('form-error-visible');$('#formError').textContent=item?`Última alteração: ${item.updatedBy}${item.updatedAt?' · '+new Date(item.updatedAt).toLocaleString('pt-PT'):''}`:'';validateItemName();$('#editor').showModal();}
async function saveItem(e){e.preventDefault();if(!validateItemName()){$('#name').focus();return}const data={id:editing?.id,name:$('#name').value,category:$('#category').value,quantity:$('#quantity').value,referencePrice:$('#referencePrice').value,notes:$('#notes').value,stores:[...document.querySelectorAll('#storeChecks input:checked')].map(x=>x.value)};if(await action('save',data)){$('#editor').close();toast('Artigo guardado.')}}
function renderManagement(){$('#management').innerHTML=[['categories','Categorias'],['stores','Hipermercados']].map(([kind,title])=>`<section class="manage-section"><h3>${title}</h3><div class="manage-add"><input placeholder="Adicionar ${kind==='stores'?'hipermercado':'categoria'}" data-input="${kind}"><button class="secondary" data-add="${kind}">Adicionar</button></div>${state[kind].map(x=>`<div class="manage-row"><span>${esc(x)}</span><div><button data-rename="${kind}" data-name="${esc(x)}">Editar</button><button data-delete="${kind}" data-name="${esc(x)}">Apagar</button></div></div>`).join('')}</section>`).join('');$('#management').querySelectorAll('[data-add]').forEach(b=>b.onclick=async()=>{let input=$(`[data-input="${b.dataset.add}"]`);if(await action('addOption',{kind:b.dataset.add,name:input.value}))toast('Adicionado.')});$('#management').querySelectorAll('[data-rename]').forEach(b=>b.onclick=()=>{const name=prompt('Novo nome:',b.dataset.name);if(name!==null)action('renameOption',{kind:b.dataset.rename,old:b.dataset.name,name})});$('#management').querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>{if(confirm(`Apagar “${b.dataset.name}”? Os artigos associados serão mantidos.`))action('deleteOption',{kind:b.dataset.delete,name:b.dataset.name})})}

// Os artigos no carrinho continuam visíveis na lista até finalizar a compra.
function renderItems(){
  const store=$('#filterStore').value,cat=$('#filterCategory').value;
  const filtered=state.items.filter(x=>(!store||!x.stores.length||x.stores.includes(store))&&(!cat||x.category===cat));
  const needed=filtered.filter(x=>x.needed),other=filtered.filter(x=>!x.needed);
  const totalCart=state.items.filter(x=>x.needed&&x.inCart).length;
  $('#count').textContent=needed.length;$('#otherCount').textContent=other.length;
  list($('#needed'),needed,true);list($('#notNeeded'),other,false);
  let bar=$('#cartBar');if(!bar){bar=document.createElement('div');bar.id='cartBar';$('#needed').before(bar)}
  bar.innerHTML=totalCart?`<span>🛒 ${totalCart} ${totalCart===1?'artigo no carrinho':'artigos no carrinho'}</span><button class="secondary" id="finishCart">Finalizar compra</button>`:'';
  bar.hidden=!totalCart;
  if(totalCart)$('#finishCart').onclick=()=>{if(confirm(`Marcar como comprados todos os ${totalCart} artigos no carrinho, incluindo os que não estejam visíveis com os filtros atuais?`))action('finishCart',{})};
}
function list(container,items,needed){
  if(!items.length){container.innerHTML=`<div class="empty">${needed?'Nada por aqui. Pesquisa um artigo para começar.':'Não há artigos nesta seleção.'}</div>`;return}
  const cats=[...new Set(items.map(x=>x.category||'Outros'))].sort((a,b)=>a.localeCompare(b,'pt'));
  container.innerHTML=cats.map(cat=>`<div class="group"><h3>${esc(cat)}</h3><div class="cards">${items.filter(x=>(x.category||'Outros')===cat).sort((a,b)=>a.name.localeCompare(b.name,'pt')).map(x=>`<div class="item ${x.inCart&&needed?'in-cart':''}"><button class="check ${!needed||x.inCart?'checked':''}" data-toggle="${x.id}" aria-label="${needed?(x.inCart?'Retirar do carrinho':'Colocar no carrinho'):'Adicionar à lista'}">${!needed||x.inCart?'✓':''}</button><button class="itembody" data-edit="${x.id}"><span class="itemname">${esc(x.name)} ${needed&&x.inCart?'<span class="cart-label">No carrinho</span>':''}</span><span class="meta">${x.quantity?esc(x.quantity)+' · ':''}${esc(x.stores.length?x.stores.join(' · '):'Indiferente')}${x.notes?' · ✎':''}</span></button><button class="edit" data-edit="${x.id}" aria-label="Editar ${esc(x.name)}">···</button></div>`).join('')}</div></div>`).join('');
  container.querySelectorAll('[data-toggle]').forEach(b=>b.onclick=()=>{const item=state.items.find(x=>x.id===Number(b.dataset.toggle));needed?action('cart',{id:item.id,inCart:!item.inCart}):action('toggle',{id:item.id,needed:true})});
  container.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openEditor(state.items.find(x=>x.id===Number(b.dataset.edit))));
}

// Mantém a posição de cada artigo durante a sessão da página.
let visibleGroups = null;
const pendingStates = new Map();
async function changeItemState(id){
  if(pendingStates.has(id))return;
  if(!connected){toast('Sem ligação. Não foi possível guardar.');return}
  const item=state.items.find(x=>x.id===id);if(!item)return;
  const previous={needed:item.needed,inCart:!!item.inCart};
  const next=!item.needed?{needed:true,inCart:false}:!item.inCart?{needed:true,inCart:true}:{needed:false,inCart:false};
  const op=!item.needed?'toggle':!item.inCart?'cart':'toggle';
  const data=op==='cart'?{id,inCart:true}:{id,needed:next.needed};
  pendingStates.set(id,next);Object.assign(item,next);renderItems();
  const ok=await action(op,data);
  pendingStates.delete(id);
  if(!ok){const current=state.items.find(x=>x.id===id);if(current)Object.assign(current,previous);renderItems();toast('Não foi possível guardar. O estado anterior foi reposto.');}
}
function renderItems(){
  if(!visibleGroups) visibleGroups=new Map(state.items.map(x=>[x.id,x.needed]));
  for(const x of state.items) if(!visibleGroups.has(x.id)) visibleGroups.set(x.id,x.needed);
  const store=$('#filterStore').value,cat=$('#filterCategory').value;
  const filtered=state.items.filter(x=>(!store||!x.stores.length||x.stores.includes(store))&&(!cat||x.category===cat));
  const main=filtered.filter(x=>visibleGroups.get(x.id)),other=filtered.filter(x=>!visibleGroups.get(x.id));
  const missingCount=filtered.filter(x=>x.needed&&!x.inCart).length;
  const cartCount=filtered.filter(x=>x.needed&&x.inCart).length;
  const missing=$('#count');missing.classList.add('count-missing');missing.textContent=`Em falta: ${missingCount}`;missing.title='Artigos em falta';missing.setAttribute('aria-label',`${missingCount} artigos em falta`);
  let cart=$('#countCart');if(!cart){cart=document.createElement('span');cart.id='countCart';cart.className='count count-cart';missing.after(cart)}let cartText=cart.querySelector('.cart-count-text');if(!cartText){cartText=document.createElement('span');cartText.className='cart-count-text';cart.prepend(cartText)}cartText.textContent=`No carrinho: ${cartCount}`;cart.title='Artigos no carrinho';cart.setAttribute('aria-label',`${cartCount} artigos no carrinho`);
  let finish=$('#finishShopping');if(!finish){finish=document.createElement('button');finish.id='finishShopping';finish.type='button';finish.className='finish-shopping';finish.textContent='Finalizar';finish.title='Marcar todos os artigos no carrinho como já não fazem falta';cart.append(finish);finish.onclick=async()=>{if(finish.disabled)return;finish.disabled=true;const ok=await action('finishCart',{});if(ok)toast('Compras finalizadas.');finish.disabled=false}}
  finish.hidden=!state.items.some(x=>x.needed&&x.inCart);
  $('#otherCount').textContent=other.length;
  const old=$('#cartBar');if(old)old.remove();
  list($('#needed'),main,true);list($('#notNeeded'),other,false);
}
function list(container,items,main){
  if(!items.length){container.innerHTML=`<div class="empty">${main?'Nada por aqui. Pesquisa um artigo para começar.':'Não há artigos nesta seleção.'}</div>`;return}
  const cats=[...new Set(items.map(x=>x.category||'Outros'))].sort((a,b)=>a.localeCompare(b,'pt'));
  container.innerHTML=cats.map(cat=>`<div class="group"><h3>${esc(cat)}</h3><div class="cards">${items.filter(x=>(x.category||'Outros')===cat).sort((a,b)=>a.name.localeCompare(b.name,'pt')).map(x=>{
    const status=!x.needed?'Não faz falta':x.inCart?'No carrinho':'Em falta';
    const symbol=!x.needed?'✓':x.inCart?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2 10h10l2-7H6M9 19h.01M17 19h.01" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>':'F';
    const quantityIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h16l-2-10H6L4 20Zm8-10V5m-3 0h6M9 15h6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const personIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8z"/></svg>';
    const userClass=x.updatedBy==='Cláudio'?' user-claudio':x.updatedBy==='Inês'?' user-ines':'';
    const fields=[[quantityIcon,'Quantidade',x.quantity,'','primary'],['€','Preço de referência',x.referencePrice,'','primary'],[personIcon,'Última alteração',x.updatedBy,userClass,'primary'],['🏪','Supermercados',x.stores.join(', '),'','secondary'],['✎','Notas',x.notes,'','secondary']];
    const detail=([icon,label,value,cls])=>`<span class="detail-value" title="${esc(label==='Última alteração'?`${label}: ${value}`:label)}"${label==='Última alteração'?` aria-label="${esc(`${label}: ${value}`)}"`:''}><span class="detail-icon${cls}" aria-hidden="true">${icon}</span>${label==='Última alteração'?'':` ${esc(value)}`}</span>`;
    const first=fields.filter(f=>f[2]&&f[4]==='primary').map(detail).join(' '),second=fields.filter(f=>f[2]&&f[4]==='secondary').map(detail).join(' ');
    return `<div class="item ${x.inCart&&x.needed?'in-cart':''}" data-item-id="${x.id}"><button class="check state-button ${!x.needed?'state-done':x.inCart?'state-cart':'state-needed'}" data-cycle="${x.id}" aria-label="${status}; alterar estado" title="${status}">${symbol}</button><button class="itembody" data-edit="${x.id}" aria-label="Editar ${esc(x.name)}"><span class="itemname">${esc(x.name)}</span>${first?`<span class="meta item-details detail-primary">${first}</span>`:''}${second?`<span class="meta item-details detail-secondary">${second}</span>`:''}</button></div>`;
  }).join('')}</div></div>`).join('');
  container.querySelectorAll('[data-cycle]').forEach(b=>b.onclick=()=>changeItemState(Number(b.dataset.cycle)));
  container.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openEditor(state.items.find(x=>x.id===Number(b.dataset.edit))));
}

if(user&&(!isRemote||(linkToken&&apiBase))){
  const nameInput=$('#name');const nameError=document.createElement('span');nameError.id='nameError';nameError.className='name-error';nameError.setAttribute('role','status');nameInput.setAttribute('aria-describedby','nameError');nameInput.after(nameError);nameInput.addEventListener('input',validateItemName);
  const heading=document.querySelector('.toolbar h2');
  document.querySelector('.filters').after(heading);
  heading.classList.add('shopping-heading');
  document.querySelector('.searchrow').append(document.querySelector('#new'));
  document.querySelector('#new').innerHTML='<span class="new-plus" aria-hidden="true">+</span><span>Novo</span>';
  document.querySelector('#new').setAttribute('aria-label','Novo artigo');
  const refreshButton=document.createElement('button');
  refreshButton.type='button';refreshButton.className='icon refresh-button';refreshButton.textContent='↻';
  refreshButton.setAttribute('aria-label','Atualizar lista');refreshButton.title='Atualizar lista';
  $('#settings').before(refreshButton);
  refreshButton.onclick=async()=>{
    setConnection('receiving');try{const response=await fetch(apiUrl('/api/state'),{cache:'no-store',headers:apiHeaders()});if(!response.ok)throw Error();state=await response.json();visibleGroups=null;render();toast('Lista atualizada.');finishReceiving()}
    catch{connected=false;setConnection('offline');toast('Não foi possível atualizar a lista.')}
  };
}

// Um toque longo permite apagar; gestos de deslocação e cliques normais mantêm o comportamento habitual.
if(user&&(!isRemote||(linkToken&&apiBase))){
  let hold=null,suppressed=null;
  function cancelHold(){if(hold){clearTimeout(hold.timer);hold=null}}
  document.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary)return;
    const row=e.target.closest('.item[data-item-id]');if(!row)return;
    cancelHold();const id=Number(row.dataset.itemId),x=e.clientX,y=e.clientY,pointerId=e.pointerId;
    hold={pointerId,x,y,timer:setTimeout(async()=>{
      hold=null;const item=state.items.find(i=>i.id===id);if(!item)return;
      suppressed={id,until:Date.now()+2000};
      if(confirm(`Apagar “${item.name}”?`)){if(await action('delete',{id}))toast('Artigo apagado.')}
    },650)};
  });
  document.addEventListener('pointermove',e=>{if(hold&&e.pointerId===hold.pointerId&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>10)cancelHold()},{passive:true});
  document.addEventListener('pointerup',cancelHold);
  document.addEventListener('pointercancel',cancelHold);
  document.addEventListener('scroll',cancelHold,true);
  document.addEventListener('click',e=>{const row=e.target.closest('.item[data-item-id]');if(suppressed&&row&&Number(row.dataset.itemId)===suppressed.id&&Date.now()<suppressed.until){e.preventDefault();e.stopImmediatePropagation();suppressed=null}},true);
  document.addEventListener('contextmenu',e=>{if(e.target.closest('.item[data-item-id]'))e.preventDefault()});
}

