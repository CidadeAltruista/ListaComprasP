export function update(state,action,data,user){
  if(!['Cláudio','Inês'].includes(user))throw Error('Utilizador inválido.');
  const now=new Date().toISOString();
  if(action==='save'){
    const name=String(data.name||'').trim();if(!name)throw Error('Indica o nome do artigo.');
    const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
    if(state.items.some(x=>x.id!==data.id&&norm(x.name)===norm(name)))throw Error('Já existe um artigo com esse nome.');
    let item=state.items.find(x=>x.id===data.id);if(!item){if(data.id)throw Error('Artigo não encontrado.');item={id:Math.max(0,...state.items.map(x=>x.id))+1,needed:true};state.items.push(item)}
    Object.assign(item,{name,category:state.categories.includes(data.category)?data.category:'',stores:(data.stores||[]).filter(s=>state.stores.includes(s)),quantity:String(data.quantity||''),referencePrice:String(data.referencePrice||''),notes:String(data.notes||''),updatedBy:user,updatedAt:now});
  }else if(action==='toggle'||action==='cart'){
    const item=state.items.find(x=>x.id===data.id);if(!item)throw Error('Artigo não encontrado.');
    if(action==='cart'){if(!item.needed)throw Error('Artigo não está na lista.');item.inCart=!!data.inCart}else{item.needed=!!data.needed;item.inCart=false}
    item.updatedBy=user;item.updatedAt=now;
  }else if(action==='finishCart'){
    for(const item of state.items)if(item.needed&&item.inCart){item.needed=false;item.inCart=false;item.updatedBy=user;item.updatedAt=now}
  }else if(action==='delete'){state.items=state.items.filter(x=>x.id!==data.id)}
  else if(['addOption','renameOption','deleteOption'].includes(action)){
    if(!['categories','stores'].includes(data.kind))throw Error('Tipo inválido.');const list=state[data.kind];
    if(action==='addOption'){const name=String(data.name||'').trim();if(!name||list.some(x=>x.toLowerCase()===name.toLowerCase()))throw Error('Nome vazio ou já existente.');list.push(name)}
    if(action==='renameOption'){const name=String(data.name||'').trim(),index=list.indexOf(data.old);if(index<0||!name||list.some((x,i)=>i!==index&&x.toLowerCase()===name.toLowerCase()))throw Error('Nome inválido ou já existente.');list[index]=name;for(const x of state.items){if(data.kind==='categories'&&x.category===data.old)x.category=name;if(data.kind==='stores')x.stores=x.stores.map(s=>s===data.old?name:s)}}
    if(action==='deleteOption'){const index=list.indexOf(data.name);if(index>=0)list.splice(index,1);for(const x of state.items){if(data.kind==='categories'&&x.category===data.name)x.category='';if(data.kind==='stores')x.stores=x.stores.filter(s=>s!==data.name)}}
  }else throw Error('Ação desconhecida.');
}

