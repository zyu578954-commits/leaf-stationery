const $=s=>document.querySelector(s), modal=$('dialog')
let products=[],cart=[],user,orders=[],stats,page='store',category='全部',query='',filter='全部',selected=0,timer
const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const money=n=>'¥'+(n/100).toFixed(2)
const date=s=>new Date(s.replace(' ','T')+'Z').toLocaleString('zh-CN',{hour12:false,timeZone:'Asia/Shanghai'})
const paths={bag:'M4 7h16l1 14H3L4 7Zm4 2V6a4 4 0 0 1 8 0v3',search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',plus:'M12 5v14M5 12h14',person:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 6 0 0 1 16 0v2',close:'M5 5l14 14M5 19 19 5'}
const icon=k=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const btn=(k,t,cls='',v='',extra='')=>`<button type="button" data-k="${k}" data-v="${safe(v)}" class="${cls}" ${extra}>${t}</button>`
const field=(label,key,value='',options='')=>`<label>${label}<input name="${key}" value="${safe(value)}" required ${options}></label>`
const admin=()=>user?.role==='admin'
const cats=['纸本','书写','贴纸','收纳']
const product=id=>products.find(p=>p.id===+id)
const qty=id=>cart.find(p=>p.id===+id)?.qty||0
const total=()=>cart.reduce((s,p)=>s+p.price*p.qty,0)
const empty=s=>`<div class="empty">${s}</div>`
const tabs=(arr,active,k)=>`<div class="tabs">${arr.map(x=>btn(k,x,x===active?'on':'',x)).join('')}</div>`
function toast(s){
 const box=$('aside');box.textContent=s;box.classList.add('show');clearTimeout(timer)
 timer=setTimeout(()=>box.classList.remove('show'),2700)
}
async function api(path,body){
 const r=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json','X-Leaf':'1'},body:JSON.stringify(body)}:{})
 const data=await r.json()
 if(!r.ok)throw Error(data.error||'请求失败')
 return data
}
function popup(s){
 modal.innerHTML=btn('close',icon('close'),'close','','aria-label="关闭"')+s+'<p class="error" role="alert"></p>'
 if(!modal.open)modal.showModal()
 modal.querySelector('input')?.focus()
}
function login(register=false){
 popup(`<h2>${register?'注册新账号':'登录一叶'}</h2><form id="${register?'register':'login'}">
 ${register?field('昵称','name','','maxlength="18"'):''}
 ${field('电子邮箱','email','','type="email" maxlength="100" autocomplete="username"')}
 ${field('密码','password','','type="password" placeholder="至少 8 位" minlength="8" maxlength="128"')}
 <small>课程演示 · 请勿填写真实个人信息或常用密码</small>
 <button class="primary">${register?'注册并登录':'登录'}</button></form>
 ${btn(register?'login':'register',register?'已有账号，去登录':'没有账号？立即注册','link')}`)
}
function header(){
 const nav=admin()?{dashboard:'销售报表',manage:'商品管理',orders:'订单管理',customers:'客户管理'}:{store:'文具商店',orders:'我的订单'}
 $('nav').innerHTML=btn('home','<svg width="36" height="36" viewBox="0 0 36 36"><path fill="#174ab4" d="M2 16Q2 2 16 2v16q0 12-14 14zM20 16Q20 2 34 2v16q0 12-14 14z"/></svg>一叶文具','brand')+
 '<div class="nav">'+Object.entries(nav).map(([k,t])=>btn('nav',t,k===page?'active':'',k)).join('')+'</div><div class="account">'+
 (user?`<span>${safe(user.name)}</span>`+btn('logout','退出'):btn('login',icon('person')+' 登录'))+
 (admin()?'':btn('nav',icon('bag')+' 购物车 <b>'+cart.reduce((s,p)=>s+p.qty,0)+'</b>','primary','cart'))+'</div>'
}
function grid(){
 const list=products.filter(p=>(category==='全部'||category===p.category)&&[p.name,p.category,p.note].join(' ').toLowerCase().includes(query.toLowerCase().trim()))
 $('#list').innerHTML=list.map(p=>`<article>
 ${btn('view',picture(p.art)+`<strong>${safe(p.name)}</strong><small>${safe(p.note)}</small>`,'pic',p.id)}
 <div class="row"><b class="price">${money(p.price)}</b>${btn('add',p.stock?icon('plus'):'售罄','add',p.id,`aria-label="加入购物车 ${safe(p.name)}" ${p.stock?'':'disabled'}`)}</div>
 </article>`).join('')||empty('没有找到相关文具，请试试其他关键词。')
}
function store(){
 $('main').innerHTML=`<section class="hero"><div class="copy"><b>LEAF　 /　 STATIONERY</b>
 <h1>写下日常灵感<span>。</span></h1><p>从一页纸开始，收集生活里的小事。</p>
 ${btn('view','探索海岸系列','primary',products.find(p=>p.art==='book')?.id||products[0]?.id||0)}</div>${picture('book',true)}</section>
 <div class="shopHead"><h2>精选文具</h2>${tabs(['全部',...cats],category,'category')}
 <div class="search">${icon('search')}<input id="query" aria-label="搜索文具" placeholder="搜索名称或规格" value="${safe(query)}"></div></div><div class="grid" id="list"></div>`
 $('#query').oninput=e=>{query=e.target.value;grid()}
 grid()
}
function basket(){
 return `<h1>购物车</h1>`+(cart.length?`<div class="panel">${cart.map(p=>`<div class="line">
 ${picture(p.art)}<div class="grow"><strong>${safe(p.name)}</strong><small>${money(p.price)}　库存 ${p.stock}</small></div>
 <div class="step">${btn('minus','−','',p.id)}<b>${p.qty}</b>${btn('add','+','',p.id)}</div>
 <b>${money(p.qty*p.price)}</b>${btn('remove','移除','link',p.id)}</div>`).join('')}</div>
 <form class="panel" id="checkout">${field('收货地点（仅填写虚构地点）','address','','maxlength="100" placeholder="例如 一叶校园东区自提点"')}
 <div class="row"><strong>合计　${money(total())}</strong><button class="primary">提交订单</button></div></form>`:empty('购物车还是空的')+btn('home','去选文具','primary'))
}
function historyPage(){
 const list=orders.filter(o=>filter==='全部'||o.status===filter)
 return `<h1>${admin()?'订单管理':'我的订单'}</h1>${tabs(['全部','待付款','待发货','已发货','已完成','已取消'],filter,'filter')}<br>`+
 (list.map(o=>`<section class="panel"><div class="row"><b>订单 #${o.id}</b><span class="tag">${o.status}</span></div>
 <small>${date(o.created)}　·　${safe(o.name)}　·　${safe(o.address)}</small>
 ${o.items.map(i=>`<div class="row item"><span>${safe(i.name)}　× ${i.qty}</span>${money(i.price*i.qty)}</div>`).join('')}
 <div class="row wrap"><strong>合计 ${money(o.total)}</strong><div class="actions">
 ${o.status==='待付款'?btn('cancel','取消订单','soft',o.id)+(admin()?'':btn('pay','模拟付款','primary',o.id)):''}
 ${o.status==='待发货'&&admin()?btn('ship','确认发货','primary',o.id):''}
 ${o.status==='已发货'&&!admin()?btn('receive','确认收货','primary',o.id):''}</div></div>
 ${o.mail.length?`<details><summary>邮件通知（${o.mail.length}）　${safe(o.email)}</summary>${o.mail.map(m=>`<div class="mail"><b>${safe(m.subject)}</b><small>${date(m.created)}　·　${safe(m.state)}</small><p>${safe(m.body)}</p></div>`).join('')}</details>`:''}</section>`).join('')||empty('暂无对应订单'))
}
function table(labels,rows){
 return `<section class="panel scroll"><table><thead><tr>${labels.map(s=>'<th>'+s+'</th>').join('')}</tr></thead>
 <tbody>${rows.map(row=>'<tr>'+row.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')}</tbody></table>${rows.length?'':empty('暂无记录')}</section>`
}
function management(){
 if(page==='manage')return '<div class="row"><h1>商品管理</h1>'+btn('edit','新增商品','primary')+'</div>'+
 table(['商品','分类','售价','库存','操作'],products.map(p=>[safe(p.name),p.category,money(p.price),p.stock,btn('edit','编辑','link',p.id)+btn('delete','删除','danger',p.id)]))
 const {customers,sales,totals,events}=stats
 if(page==='customers')return '<h1>客户管理</h1>'+table(['顾客','邮箱','购买次数','消费金额','操作'],customers.map(c=>[safe(c.name),safe(c.email),c.purchases,money(c.spent),btn('logs','日志','link',c.id)+btn('toggle',c.active?'停用':'启用',c.active?'danger':'link',c.id)]))+
 '<div class="row"><h2>客户日志</h2>'+btn('logs',selected?'查看全部':'最近 500 条','link',0)+'</div>'+
 table(['北京时间','顾客','行为','详情'],events.filter(e=>!selected||e.uid===selected).map(e=>[date(e.created),safe(customers.find(c=>c.id===e.uid)?.name),e.action,safe(e.detail)]))
 return '<h1>销售报表</h1><div class="metrics">'+[['累计销售额',money(totals.revenue)],['已付款订单',totals.count],['待发货',totals.pending],['注册顾客',customers.length]].map(([k,v])=>`<div class="panel">${k}<strong>${v}</strong></div>`).join('')+
 '</div><h2>商品销售排行</h2><p>按实付金额排序，仅统计模拟付款成功的订单。</p>'+
 table(['商品','销量','销售额','销售占比'],sales.map(s=>[safe(s.name),s.qty,money(s.amount),`<progress value="${s.amount}" max="${totals.revenue}"></progress> ${(100*s.amount/totals.revenue).toFixed(1)}%`]))
}
function editor(p){
 const select=(label,key,list)=>`<label>${label}<select name="${key}">${list.map(([v,t])=>`<option value="${v}" ${v===p?.[key]?'selected':''}>${t}</option>`).join('')}</select></label>`
 popup(`<h2>${p?'编辑':'新增'}商品</h2><form id="product" data-id="${p?.id||0}">
 ${field('商品名称','name',p?.name,'maxlength="30"')}${field('规格','note',p?.note,'maxlength="60"')}
 <div class="row">${select('分类','category',cats.map(x=>[x,x]))}${select('插图','art',Object.keys(art).map((x,i)=>[x,['线圈本','按动笔','胶带','笔袋','便签','铅笔','索引贴','文件夹'][i]]))}</div>
 <div class="row">${field('价格（元）','price',p?p.price/100:'','type="number" step=".01" min=".01" max="100000"')}${field('库存','stock',p?.stock,'type="number" min="0" max="99999"')}</div>
 <button class="primary">保存商品</button></form>`)
}
async function refresh(next=page){
 ;({user,products,cart}=await api('store'))
 if(!user&&next!=='store'){next='store';login()}
 if(admin()&&['store','cart'].includes(next))next='dashboard'
 page=next
 if(page==='orders') orders=await api('orders')
 if(['dashboard','customers'].includes(page))stats=await api('dashboard')
 header()
 if(page==='store')store()
 else $('main').innerHTML=page==='orders'?historyPage():page==='cart'?basket():management()
}
function problem(e){
 if(modal.open) $('.error').textContent=e.message
 else toast(e.message)
}
document.addEventListener('submit',async e=>{
 e.preventDefault()
 const form=e.target, data=Object.fromEntries(new FormData(form)), key=form.id
 const submit=form.querySelector('button');submit.disabled=true
 try{
   if(key==='product')Object.assign(data,{id:+form.dataset.id,price:Math.round(+data.price*100),stock:+data.stock})
   if(key==='checkout')data.total=total()
   const result=await api(key,data)
   modal.close();filter='全部'
   await refresh(key==='checkout'?'orders':key==='product'?'manage':'store')
   if(key==='checkout')confirmOrder('pay',result.id)
   else toast(key==='product'?'商品已保存':'欢迎来到一叶')
 }catch(err){problem(err)}finally{submit.disabled=false}
})
function confirmOrder(k,id){
 const o=orders.find(x=>x.id===id)
 const title={pay:'确认模拟付款',cancel:'取消订单',ship:'确认发货',receive:'确认收货'}[k]
 popup(`<h2>${title}</h2><p>订单 #${id}</p><strong>${money(o.total)}</strong><p>${k==='pay'?'演示支付，不会实际扣款。':k==='cancel'?'取消后将自动退回库存。':'操作后将生成邮件通知。'}</p>${btn('do-'+k,title,'primary',id)}`)
}
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-k]');if(!el||el.disabled)return
 const {k,v}=el.dataset,id=+v,p=product(id)
 el.disabled=true
 try{
   if(k==='close')return modal.close()
   if(k==='register'||k==='login')return login(k==='register')
   if(k==='logout'){await api('logout',{});selected=0;return await refresh('store')}
   if(k==='nav'||k==='home'){filter='全部';category='全部';query='';await refresh(v||'store');window.scrollTo(0,0);return}
   if(k==='category'){category=v;store();return}
   if(k==='filter'){filter=v;$('main').innerHTML=historyPage();return}
   if(k==='logs'){selected=id;$('main').innerHTML=management();return}
   if(k==='view'){
     if(!p)return toast('商品已下架')
     if(user)await api('view',{id})
     return popup(picture(p.art)+`<h2>${safe(p.name)}</h2><p>${safe(p.note)}　·　库存 ${p.stock}</p><div class="row"><strong>${money(p.price)}</strong>${btn('add','加入购物车','primary',id,p.stock?'':'disabled')}</div>`)
   }
   if(['minus','add','remove'].includes(k)){
     if(!user)return login()
     await api('cart',{id,qty:k==='remove'?0:qty(id)+(k==='add'?1:-1)})
     modal.close();await refresh();if(k==='add')toast('已加入购物车');return
   }
   if(k==='edit')return editor(p)
   if(k==='delete')return popup(`<h2>删除「${safe(p.name)}」？</h2><p>历史订单会保留商品信息。</p>${btn('do-delete','确认删除','primary',id)}`)
   if(k==='toggle')await api('customer',{id,active:1-stats.customers.find(c=>c.id===id).active})
   if(['pay','ship','receive','cancel'].includes(k))return confirmOrder(k,id)
   if(k==='do-delete')await api('delete',{id})
   else if(k.startsWith('do-')){await api('order',{action:k.slice(3),id});filter='全部'}
   modal.close();await refresh();toast('操作成功')
 }catch(err){problem(err)}finally{el.disabled=false}
})
refresh().catch(problem)
