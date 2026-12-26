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
let cats=[],photos=[],sorting='featured',stockOnly=false
const categoryTitle={'纸本':'纸本手账','书写':'书写工具','贴纸':'贴纸信笺','收纳':'文具收纳','绘画':'绘画材料','办公':'办公工具','数码':'数码配件','生活':'桌面生活'}
const picture=(key,alt='',lazy=false)=>`<img src="/photos/${encodeURIComponent(key)}.webp" width="720" height="540" alt="${safe(alt)}" class="photo" decoding="async" ${lazy?'loading="lazy"':''}>`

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
Object.assign(paths,{
 heart:'M12 21 3.7 12.8C-2 6.8 6 0 12 6.1 18 0 26 6.8 20.3 12.8Z',
 left:'m14.5 5-7 7 7 7',right:'m9.5 5 7 7-7 7',menu:'M2 5h20M2 12h20M2 19h20',
 back:'m10 5-7 7 7 7M3 12h18',check:'M4 12l5 5L20 6'
})
const collections=[
 ['hero','纸本','Paper & Journals','把日常写进纸里','摊开一本新手账，记下今天的小事与明天的计划。','原木色线圈本与铅笔、直尺'],
 ['letter','贴纸','Letters & Washi','寄一封手写的信','选好信封，贴上纸胶带，把惦念放进信箱。','暖粉色笔记本与信封'],
 ['studio','绘画','Art Supplies','给今天添点颜色','从第一笔水彩开始，画下窗外的四季。','蓝色桌面上的水彩画具']
]
const covers=['book','pen','tape','tote','brush','clip','keyboard','plant']
const featured=['diary','nib','tape','weekly','book','pen','watercolor','lamp','cup','pencil','tote','headphone']
const rank=key=>{const i=featured.indexOf(key);return i<0?featured.length:i}
let slide=0,desired=1,afterLogin=null
const favoritesKey=()=>'leaf.likes.'+(user?.id||'visitor')
function favorites(){
 try{
  const list=JSON.parse(localStorage.getItem(favoritesKey()))
  return new Set(Array.isArray(list)?list:[])
 }catch{return new Set()}
}
const brand=()=>btn('home','<em>leaf<span>.</span></em> <strong>一叶文具</strong>','brand')
const links=()=>Object.entries(admin()?{dashboard:'销售报表',manage:'商品管理',orders:'订单管理',customers:'客户管理'}:
 {store:'首页',catalog:'全部商品',recent:'新品上架',orders:'我的订单'}).map(([k,t])=>btn('nav',t,k===page?'active':'',k,k===page?'aria-current="page"':'')).join('')
function header(){
 const shopping=!admin()
 $('nav').innerHTML=btn('menu',icon('menu'),'hamburger','','aria-label="导航菜单"')+brand()+
 '<div class="nav">'+links()+'</div><div class="account">'+
 (shopping?`<form class="search" id="search"><button aria-label="搜索">${icon('search')}</button><input type="search" aria-label="搜索商品" placeholder="搜索文具、规格…" value="${safe(query)}" id="query" maxlength="60"></form>`+
 btn('nav',icon('heart'),'likes'+(page==='saved'?' active':''),'saved','aria-label="我的收藏" title="我的收藏"'):'')+
 (user?`<span class="username">${safe(user.name)}</span>`+btn('logout','退出'):btn('login',icon('person')+'<span>登录</span>','','','aria-label="登录"'))+
 (shopping?btn('nav',icon('bag')+'<span>购物车</span> <b>'+cart.reduce((s,p)=>s+p.qty,0)+'</b>','cartIcon','cart','aria-label="购物车 '+cart.reduce((s,p)=>s+p.qty,0)+'"'):'')+'</div>'
 if(shopping)$('#query').oninput=e=>{
  query=e.target.value
  if(!['catalog','recent','saved'].includes(page)){
   page='catalog';category='全部';sorting='featured';stockOnly=false
   $('.nav').innerHTML=links();catalog();window.scrollTo(0,0)
  }else grid()
 }
}
function hero(){
 const [art,cat,en,title,desc,alt]=collections[slide]
 $('.hero').className='hero '+art
 $('.hero').innerHTML=`<div class="scene"><img src="/photos/${art}.webp?v=3" alt="${alt}" fetchpriority="high"></div>
 <div class="wrapWidth"><div class="copy"><div class="kicker">${en}</div>
 <h1>${title.slice(0,3)}<span>${title.slice(3)}</span></h1><p>${desc}</p>${btn('category','选购'+categoryTitle[cat],'primary',cat)}</div>
 <div class="position"><b>0${slide+1}</b>${collections.map((_,i)=>btn('slide','',slide===i?'current':'',i,'aria-label="第 '+(i+1)+' 张"')).join('')}03</div>
 <div class="controls">${btn('slide',icon('left'),'round','prev','aria-label="上一张"')}${btn('slide',icon('right'),'round','next','aria-label="下一张"')}</div></div>`
}
function heart(p,likes=favorites()){
 const on=likes.has(p.id)
 return btn('like',icon('heart'),'like',p.id,`aria-pressed="${on}" aria-label="收藏 ${safe(p.name)}"`)
}
function cards(list){
 const likes=favorites()
 return list.map((p,i)=>`<article>
 ${btn('view',`<span class="frame">${picture(p.art,'',i>=8)}</span><strong>${safe(p.name)}</strong><small>${safe(p.note)}</small>`,'pic',p.id)}
 ${heart(p,likes)}
 <div class="row"><b class="price">${money(p.price)}</b>${btn('add',p.stock?icon('plus'):'售罄','add',p.id,`aria-label="加入购物车 ${safe(p.name)}" title="加入购物车" ${p.stock?'':'disabled'}`)}</div>
 </article>`).join('')
}
function store(){
 const picks=products.slice().sort((a,b)=>rank(a.art)-rank(b.art)).slice(0,8)
 $('main').innerHTML=`<section class="hero" aria-label="主题推荐" aria-live="polite"></section>
 <div class="wrapWidth">
 <section class="shelves" aria-label="商品分类">${cats.map((c,i)=>btn('category',`<span>${picture(covers[i])}</span>${categoryTitle[c]}`,'',c)).join('')}</section>
 <section class="edit"><div class="row"><h2>店长精选<small>Editor's picks</small></h2>${btn('nav','查看全部商品 '+icon('right'),'more','catalog')}</div><div class="grid">${cards(picks)}</div></section>
 <section class="themes">${collections.slice(1).map(([art,c,en])=>btn('category',picture(art)+`<span>${en}<strong>${categoryTitle[c]}</strong></span>`,'theme',c)).join('')}</section>
 </div>`
 hero()
}
function grid(){
 const q=query.trim().toLowerCase(),likes=favorites()
 let source=products
 if(page==='saved')source=source.filter(p=>likes.has(p.id))
 if(page==='recent')source=products.slice().sort((a,b)=>b.id-a.id).slice(0,12)
 const list=source.filter(p=>(category==='全部'||category===p.category)&&(!stockOnly||p.stock>0)&&
   [p.name,p.category,categoryTitle[p.category],p.note].join(' ').toLowerCase().includes(q))
 list.sort(({asc:(a,b)=>a.price-b.price,desc:(a,b)=>b.price-a.price,recent:(a,b)=>b.id-a.id,
   featured:(a,b)=>rank(a.art)-rank(b.art)})[sorting])
 $('#results').textContent=list.length+' 款'+(q?' · “'+query.trim()+'”':'')
 $('#list').innerHTML=cards(list)||(page==='saved'&&!source.length?empty('点商品右上角的爱心，就能在这里找到它。'+btn('nav','浏览全部商品','link','catalog')):empty('没有匹配的商品。'+btn('clear','重置筛选','link')))
}
function catalog(){
 const title=page==='saved'?'我的收藏':page==='recent'?'新品上架':categoryTitle[category]||'全部商品'
 $('main').innerHTML=`<div class="shopHead"><h1>${title}</h1><span id="results" aria-live="polite"></span>
 <label class="available"><input type="checkbox" id="stock" ${stockOnly?'checked':''}>仅看有货</label>
 <select id="sort" aria-label="商品排序"><option value="featured">推荐排序</option><option value="recent">最新上架</option><option value="asc">价格从低到高</option><option value="desc">价格从高到低</option></select></div>
 <div class="categories" aria-label="商品分类">${['全部',...cats].map(c=>btn('category',categoryTitle[c]||c,c===category?'on':'',c,`aria-pressed="${c===category}"`)).join('')}</div>
 ${page==='saved'?'<p class="hint">收藏保存在当前浏览器，访客和各账号分别记录。</p>':''}
 <div class="grid" id="list"></div>`
 $('#sort').value=sorting
 $('#sort').onchange=e=>{sorting=e.target.value;grid()}
 $('#stock').onchange=e=>{stockOnly=e.target.checked;grid()}
 grid()
}
function detail(p){
 desired=1
 popup(`<div class="detail">${picture(p.art,p.name)}<div class="info">
 <div class="kicker">${categoryTitle[p.category]}</div><h2>${safe(p.name)}</h2><p>${safe(p.note)}</p>
 <b class="price">${money(p.price)}</b>
 <div class="row quantity"><div class="step">${btn('amount','−','','-1','aria-label="减少数量" disabled')}<b id="amount">1</b>${btn('amount','+','','1',`aria-label="增加数量" ${p.stock<=1?'disabled':''}`)}</div><small>库存 ${p.stock}</small></div>
 <div class="actions">${btn('add',icon('bag')+'加入购物车','primary',p.id,p.stock?'':'disabled')}${heart(p)}</div>
 </div></div>`)
}
function basket(){
 return `<h1>购物车</h1>`+(cart.length?`<div class="checkout"><div class="panel"><h2>已选商品</h2>${cart.map(p=>`<div class="line">
 ${picture(p.art,p.name)}<div class="grow"><strong>${safe(p.name)}</strong><small>${money(p.price)}　库存 ${p.stock}</small></div>
 <div class="step">${btn('minus','−','',p.id)}<b>${p.qty}</b>${btn('add','+','',p.id)}</div>
 <b>${money(p.qty*p.price)}</b>${btn('remove','移除','link',p.id)}</div>`).join('')}</div>
 <form class="panel" id="checkout"><h2>订单摘要</h2>${field('收货地点（仅填写虚构地点）','address','','maxlength="100" placeholder="例如 一叶校园东区自提点"')}
 <div class="row"><span>商品共 ${cart.reduce((s,p)=>s+p.qty,0)} 件</span><strong>合计　${money(total())}</strong></div><button class="primary">提交订单</button></form></div>`:empty('购物车还是空的')+btn('nav','去选文具','primary center','catalog'))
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
 table(['商品','分类','售价','库存','操作'],products.map(p=>[`<div class="adminProduct">${picture(p.art,'',true)}${safe(p.name)}</div>`,categoryTitle[p.category]||safe(p.category),money(p.price),p.stock,btn('edit','编辑','link',p.id)+btn('delete','删除','danger',p.id)]))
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
 <div class="row">${select('分类','category',cats.map(x=>[x,categoryTitle[x]||x]))}${select('商品照片','art',photos.map(x=>[x.key,x.name]))}</div>
 <div class="row">${field('价格（元）','price',p?p.price/100:'','type="number" step=".01" min=".01" max="100000"')}${field('库存','stock',p?.stock,'type="number" min="0" max="99999"')}</div>
 <div id="preview"></div><button class="primary">保存商品</button></form>`)
 const photo=$('[name="art"]'),group=$('[name="category"]')
 const preview=()=>{$('#preview').innerHTML=picture(photo.value,'所选商品照片')}
 group.onchange=()=>{photo.value=photos.find(x=>x.category===group.value).key;preview()}
 photo.onchange=preview
 preview()
}
async function refresh(next=page){
 ;({user,products,cart,categories:cats,photos}=await api('store'))
 if(!user&&['cart','orders'].includes(next)){
   afterLogin={next};login();return
 }
 if(admin()&&!['orders','customers','dashboard','manage'].includes(next))next='dashboard'
 if(!admin()&&['customers','dashboard','manage'].includes(next))next='store'
 page=next
 $('main').className=page==='store'?'homepage':'wrapWidth'
 if(page==='orders') orders=await api('orders')
 if(['dashboard','customers'].includes(page))stats=await api('dashboard')
 header()
 if(page==='store')store()
 else if(['catalog','recent','saved'].includes(page))catalog()
 else $('main').innerHTML=page==='orders'?historyPage():page==='cart'?basket():management()
}
async function navigate(next,cat='全部'){
 filter='全部';category=cat;query='';stockOnly=false;sorting=next==='recent'?'recent':'featured'
 await refresh(next)
 window.scrollTo(0,0)
}
modal.onclose=()=>{afterLogin=null}
function problem(e){
 if(modal.open) $('.error').textContent=e.message
 else toast(e.message)
}
document.addEventListener('submit',async e=>{
 e.preventDefault()
 const form=e.target, data=Object.fromEntries(new FormData(form)), key=form.id
 if(key==='search'){
   if(!['catalog','recent','saved'].includes(page))return navigate('catalog').catch(problem)
   $('#query').blur();window.scrollTo(0,0);return
 }
 const submit=form.querySelector('button');submit.disabled=true
 try{
   if(key==='product')Object.assign(data,{id:+form.dataset.id,price:Math.round(+data.price*100),stock:+data.stock})
   if(key==='checkout')data.total=total()
   const result=await api(key,data)
   const pending=afterLogin
   modal.close();filter='全部'
   await refresh(key==='checkout'?'orders':key==='product'?'manage':pending?.next||page)
   if(key==='checkout')confirmOrder('pay',result.id)
   else if(pending?.id&&!admin()){
     await api('cart',{id:pending.id,qty:qty(pending.id)+pending.count})
     await refresh();toast('已加入购物车')
   }else toast(key==='product'?'商品已保存':'欢迎来到一叶')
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
 if(k!=='amount')el.disabled=true
 try{
if(k==='close')return modal.close()
   if(k==='menu')return popup('<div class="menu">'+links()+'</div>')
   if(k==='register'||k==='login')return login(k==='register')
   if(k==='logout'){await api('logout',{});selected=0;return await navigate('store')}
   if(k==='nav'||k==='home'){
     if(modal.open&&(user||v!=='orders'))modal.close()
     return await navigate(v||'store')
   }
   if(k==='slide'){
     slide=v==='next'?(slide+1)%collections.length:v==='prev'?(slide+collections.length-1)%collections.length:id
     return hero()
   }
   if(k==='like'){
     const likes=favorites()
     if(likes.has(id))likes.delete(id);else likes.add(id)
     localStorage.setItem(favoritesKey(),JSON.stringify([...likes]))
     if(page==='saved')grid()
     document.querySelectorAll('[data-k="like"][data-v="'+id+'"]').forEach(b=>b.setAttribute('aria-pressed',likes.has(id)))
     return
   }
   if(k==='amount'){
     const max=Math.min(99,product($('.detail .primary').dataset.v).stock)
     desired=Math.max(1,Math.min(max,desired+id));$('#amount').textContent=desired
     $('.detail .step button:first-child').disabled=desired<=1
     $('.detail .step button:last-child').disabled=desired>=max
     return
   }
   if(k==='category'||k==='clear'){
     if(page==='store')return await navigate('catalog',v)
     category=v||'全部'
     if(k==='clear'){query='';stockOnly=false;sorting='featured';$('#query').value=''}
     catalog();return
   }
   if(k==='filter'){filter=v;$('main').innerHTML=historyPage();return}
   if(k==='logs'){selected=id;$('main').innerHTML=management();return}
   if(k==='view'){
     if(!p)return toast('商品已下架')
     if(user)await api('view',{id})
     return detail(p)
   }
   if(['minus','add','remove'].includes(k)){
     const count=k==='add'?(modal.open&&$('.detail')?desired:1):-1
     if(!user){afterLogin={id,count};return login()}
     const address=$('[name=address]')?.value
     await api('cart',{id,qty:k==='remove'?0:qty(id)+count})
     modal.close();await refresh()
     if(address&&$('[name=address]'))$('[name=address]').value=address
     if(k==='add')toast('已加入购物车')
     return
   }

   if(k==='edit')return editor(p)
   if(k==='delete')return popup(`<h2>删除「${safe(p.name)}」？</h2><p>历史订单会保留商品信息。</p>${btn('do-delete','确认删除','primary',id)}`)
   if(k==='toggle')await api('customer',{id,active:1-stats.customers.find(c=>c.id===id).active})
   if(['pay','ship','receive','cancel'].includes(k))return confirmOrder(k,id)
   if(k==='do-delete')await api('delete',{id})
   else if(k.startsWith('do-')){await api('order',{action:k.slice(3),id});filter='全部'}
   modal.close();await refresh();toast('操作成功')
 }catch(err){problem(err)}finally{if(k!=='amount')el.disabled=false}
})
refresh().catch(problem)
