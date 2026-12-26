import {test,after,before} from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const dir=mkdtempSync(join(tmpdir(),'leaf-test-'))
const port=32000+Math.floor(Math.random()*12000)
let app
async function start(){
 app=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,SMTP_HOST:'',ADMIN_PASSWORD:'manager-test',BUYER_PASSWORD:'customer-test'},stdio:['ignore','pipe','inherit']})
 await once(app.stdout,'data')
}
async function stop(){const exit=once(app,'exit');app.kill();await exit}
before(start)
after(async()=>{await stop();rmSync(dir,{recursive:true,force:true})})
function client(){
 let cookie=''
 return async(path,body,status=200)=>{
   const r=await fetch('http://127.0.0.1:'+port+'/api/'+path,{method:body?'POST':'GET',headers:{'X-Leaf':'1',cookie},body:body?JSON.stringify(body):undefined})
   const data=await r.json()
   assert.equal(r.status,status,path+' '+JSON.stringify(data).slice(0,100))
   if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
   return data
 }
}
const a=client(),b=client(),m=client()
const account={email:'new@example.test',name:'读者',password:'example-123'}
const buy=(c,total,status)=>c('checkout',{total,address:'东区自提点'},status)
let id,p
test('注册、重复注册、退出与重新登录',async()=>{
 assert.equal((await a('store')).products.length,32)
 await a('register',account);await b('register',account,409);await a('logout',{})
 await a('orders',null,401);await a('login',{...account,password:'wrong-password'},401)
 await a('login',account);await b('login',{email:'buyer@leaf.test',password:'customer-test'})
 await m('login',{email:'admin@leaf.test',password:'manager-test'})
})
test('8 类商品各 4 款，照片可用，重复加载不重复上架',async()=>{
 const {products,categories,photos}=await m('store')
 assert.equal(categories.length,8)
 assert.equal(photos.length,32)
 assert.equal(new Set(products.map(p=>p.art)).size,32)
 for(const cat of categories)assert.equal(products.filter(p=>p.category===cat).length,4)
 for(const key of ['hero','letter','studio',...photos.map(p=>p.key)]){
   const res=await fetch('http://127.0.0.1:'+port+'/photos/'+key+'.webp')
   assert.equal(res.headers.get('content-type'),'image/webp')
   assert.equal(Buffer.from(await res.arrayBuffer()).toString('ascii',8,12),'WEBP')
 }
 assert.equal((await b('store')).products.length,32)
})
test('权限隔离、越界数量与商品新增修改',async()=>{
 await a('dashboard',null,403);await b('delete',{id:1},403)
 await a('cart',{id:1,qty:-1},400);await a('cart',{id:1,qty:99},409)
 await m('product',{name:'测试笔',note:'样品',price:600,stock:2,category:'书写',art:'pen'})
 p=(await m('store')).products.at(-1)
 await m('product',{...p,stock:1,price:650})
 assert.equal((await a('store')).products.at(-1).stock,1)
})
test('并发争抢最后一件，恰有一个订单成功',async()=>{
 await Promise.all([a,b].map(c=>c('cart',{id:p.id,qty:1})))
 const results=await Promise.allSettled([buy(a,650),buy(b,650)])
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
 const list=await m('orders');assert.equal(list.length,1)
 assert.equal((await m('store')).products.at(-1).stock,0)
 await m('order',{id:list[0].id,action:'cancel'})
 await m('order',{id:list[0].id,action:'cancel'},409)
 assert.equal((await m('store')).products.at(-1).stock,1)
 await m('delete',{id:p.id})
 assert.equal((await m('orders'))[0].items[0].price,650)
})
test('购物车、价格复核与订单快照',async()=>{
 await a('view',{id:1});await a('cart',{id:1,qty:2})
 await buy(a,1,409)
 assert.equal((await a('store')).cart.length,1)
 id=(await buy(a,5200)).id
 assert.equal((await a('store')).cart.length,0)
 assert.equal((await a('store')).products[0].stock,46)
 await m('product',{...(await m('store')).products[0],price:9800})
 assert.equal((await a('orders'))[0].total,5200)
})
test('跨用户访问、越权发货、重复支付与状态顺序',async()=>{
 await b('order',{id,action:'pay'},403)
 await a('order',{id,action:'receive'},409)
 await a('order',{id,action:'pay'});await a('order',{id,action:'pay'},409)
 await a('order',{id,action:'ship'},403)
 await m('order',{id,action:'ship'});await a('order',{id,action:'receive'})
 assert.equal((await a('orders'))[0].status,'已完成')
})
test('三封 MIME 邮件、销售额、购买与浏览日志',async()=>{
 const mails=readdirSync(dir).filter(x=>x.endsWith('.eml'));assert.equal(mails.length,3)
 for(const f of mails)assert.match(readFileSync(join(dir,f),'utf8'),/To: new@example.test/)
 assert.equal((await a('orders'))[0].mail.length,3)
 const report=await m('dashboard')
 assert.deepEqual(report.totals,{count:1,revenue:5200,pending:0})
 assert.equal(report.sales[0].qty,2)
 for(const k of ['浏览','购买'])assert.ok(report.events.some(e=>e.action===k))
})
test('停用会话失效、启用与重启后持久化',async()=>{
 const uid=(await a('store')).user.id
 await m('customer',{id:uid,active:0});await a('orders',null,401);await a('login',account,401)
 await m('customer',{id:uid,active:1});await a('login',account)
 await stop();await start()
 assert.equal((await a('orders'))[0].status,'已完成')
})
