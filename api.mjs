// 两个运行环境共享同一套 SQL 和权限校验。金额一律用整数分。
const fail = (message, status=400) => { throw Object.assign(new Error(message), {status}) }
const requireValue = (value, max=80) => {
  if (typeof value !== 'string' || !value.trim() || value.length>max) fail('请检查必填项与长度')
  return value.trim()
}
const random = () => crypto.randomUUID().replaceAll('-','')
async function passwordHash(password, salt=random()) {
  const bytes = s => new TextEncoder().encode(s)
  const key = await crypto.subtle.importKey('raw',bytes(password),'PBKDF2',false,['deriveBits'])
  const hash = await crypto.subtle.deriveBits({name:'PBKDF2',salt:bytes(salt),iterations:100000,hash:'SHA-256'},key,256)
  return salt+':'+btoa(String.fromCharCode(...new Uint8Array(hash)))
}
const userFields = 'u.id,u.name,u.email,u.role'
const cartSQL = 'SELECT p.*,c.qty FROM cart c JOIN products p ON p.id=c.pid WHERE c.uid=? ORDER BY p.id'
const guard = ['INSERT INTO checks(ok) VALUES(changes())']
const cleanup = ['DELETE FROM checks']
export async function handle(req, db, env, seed, sendMail) {
  const sql = (q,...params)=>params.length?db.prepare(q).bind(...params):db.prepare(q)
  const all = async (...a)=>(await sql(...a).all()).results
  const one = (...a)=>sql(...a).first()
  const run = (...a)=>sql(...a).run()
  // batch 在 SQLite 与 D1 中均为原子操作。检查前一条写入影响的行数，冲突时整批回滚。
  async function batch(ops) {
    try { await db.batch(ops.map(a=>sql(...a))) }
    catch (e) {
      if (/CHECK constraint|UNIQUE constraint/i.test(e.message)) fail('数据已变化，请刷新后重试',409)
      throw e
    }
  }
  const response = (data,headers={})=>Response.json(data,{headers:{'Cache-Control':'no-store',...headers}})
  try {
    const url=new URL(req.url), path=url.pathname.slice(5), get=req.method==='GET'
    if (path==='health') return response({ok:!!await one('SELECT 1 AS ok FROM users LIMIT 1').then(()=>true)})
    if (!get && (req.method!=='POST' || req.headers.get('x-leaf')!=='1' ||
        (req.headers.has('origin') && new URL(req.headers.get('origin')).host!==url.host))) fail('请求来源无效',403)
    if (+req.headers.get('content-length')>8192) fail('请求过长',413)
    const b=get?{}:await req.json().catch(()=>null)
    if (!b || typeof b!=='object' || Array.isArray(b)) fail('请求格式无效')
    if (!await one("SELECT id FROM users WHERE role='admin'")) {
      if (!env.ADMIN_PASSWORD || !env.BUYER_PASSWORD) fail('请先配置演示账户',503)
      await batch([
        ['INSERT OR IGNORE INTO users(email,name,hash,role) VALUES(?,?,?,?)','admin@leaf.test','店长',await passwordHash(env.ADMIN_PASSWORD),'admin'],
        ['INSERT OR IGNORE INTO users(email,name,hash,role) VALUES(?,?,?,?)','buyer@leaf.test','小叶',await passwordHash(env.BUYER_PASSWORD),'buyer'],
        ...seed.slice(0,8).map((p,i)=>['INSERT OR IGNORE INTO products(id,name,category,note,art,price,stock) VALUES(?,?,?,?,?,?,?)',i+1,...p])
      ])
    }
    // 新旧数据库共用同一批增量数据。由数据库分配新 ID，保留原库存、订单及店长自建商品。
    if(get && path==='store' && !await one('SELECT version FROM catalog_versions WHERE version=2')){
      await batch([
        ...seed.slice(8).map(p=>[`INSERT INTO products(name,category,note,art,price,stock)
          SELECT ?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM catalog_versions WHERE version=2)`,...p]),
        ['INSERT OR IGNORE INTO catalog_versions VALUES(2)']
      ])
    }
    const token=(req.headers.get('cookie')||'').match(/(?:^|;\s*)leaf=([a-f0-9]{32})(?:;|$)/)?.[1]||''
    const cookie=(v,age)=>({'Set-Cookie':`leaf=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${url.protocol==='https:'?'; Secure':''}`})
    const u=await one(`SELECT ${userFields} FROM users u JOIN sessions s ON s.uid=u.id
      WHERE s.token=? AND s.expires>? AND u.active=1`,token,Date.now())
    const admin=u?.role==='admin', uid=u?.id
    const event=(action,detail)=>['INSERT INTO events(uid,action,detail) VALUES(?,?,?)',uid,action,detail]
    if (get && path==='store') return response({
      user:u,products:await all('SELECT * FROM products WHERE active=1 ORDER BY id'),
      cart:u?await all(cartSQL,uid):[],categories:[...new Set(seed.map(row=>row[1]))],
      photos:admin?seed.map(([name,category,,key])=>({name,category,key})):undefined
    })
    if (!get && ['login','register'].includes(path)) {
      const email=requireValue(b.email,100).toLowerCase(), pw=requireValue(b.password,128)
      if (!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email) || pw.length<8) fail('请输入有效邮箱和至少 8 位密码')
      const account=await one('SELECT * FROM users WHERE email=?',email)
      let id
      if(path==='register'){
        if(account) fail('邮箱已注册',409)
        const result=await run('INSERT OR IGNORE INTO users(email,name,hash) VALUES(?,?,?)',email,requireValue(b.name,18),await passwordHash(pw))
        if(!result.meta.changes) fail('邮箱已注册',409)
        id=result.meta.last_row_id
      } else {
        if(!account || !account.active || await passwordHash(pw,account.hash.split(':')[0])!==account.hash) fail('账号或密码错误，或账号已停用',401)
        id=account.id
      }
      const value=random()
      await batch([['DELETE FROM sessions WHERE expires<=? OR token=?',Date.now(),token],
        ['INSERT INTO sessions VALUES(?,?,?)',value,id,Date.now()+86400000]])
      return response({ok:true},cookie(value,86400))
    }
    if(!get && path==='logout'){
      await run('DELETE FROM sessions WHERE token=?',token)
      return response({ok:true},cookie('',0))
    }
    if(!u) fail('请先登录',401)
    const id=Number.isSafeInteger(b.id)?b.id:0
    if(get && path==='orders'){
      const orders=await all(`SELECT o.*,u.name,u.email FROM orders o JOIN users u ON o.uid=u.id
        ${admin?'':'WHERE o.uid=?'} ORDER BY o.id DESC`,...(admin?[]:[uid]))
      const filter=admin?'':' WHERE oid IN (SELECT id FROM orders WHERE uid=?)'
      const items=await all('SELECT * FROM items'+filter,...(admin?[]:[uid]))
      const mails=await all('SELECT * FROM mail'+filter+' ORDER BY id DESC',...(admin?[]:[uid]))
      return response(orders.map(o=>({...o,items:items.filter(i=>i.oid===o.id),mail:mails.filter(i=>i.oid===o.id)})))
    }
    if(!get && path==='view' && !admin){
      const p=await one('SELECT name FROM products WHERE id=? AND active=1',id)
      if(p) await run(...event('浏览',p.name))
    } else if(!get && path==='cart' && !admin){
      if(!Number.isInteger(b.qty)||b.qty<0||b.qty>99) fail('数量应在 0 到 99 之间')
      if(!b.qty) await run('DELETE FROM cart WHERE uid=? AND pid=?',uid,id)
      else {
        const r=await run(`INSERT INTO cart(uid,pid,qty) SELECT ?,id,? FROM products WHERE id=? AND active AND stock>=?
          ON CONFLICT(uid,pid) DO UPDATE SET qty=excluded.qty`,uid,b.qty,id,b.qty)
        if(!r.meta.changes) fail('商品下架或库存不足',409)
      }
    } else if(!get && path==='checkout' && !admin){
      const lines=await all(cartSQL,uid)
      if(!lines.length || lines.length>20) fail('购物车需有 1 至 20 种商品')
      const total=lines.reduce((sum,p)=>sum+p.price*p.qty,0)
      if(lines.some(p=>!p.active||p.qty>p.stock)||total!==b.total) fail('价格或库存有变，请重新核对',409)
      const oid=Date.now()*1000+crypto.getRandomValues(new Uint16Array(1))[0]%1000
      const ops=[['INSERT INTO orders(id,uid,total,address,status) VALUES(?,?,?,?,?)',oid,uid,total,requireValue(b.address,100),'待付款']]
      for(const p of lines){
        ops.push(['UPDATE products SET stock=stock-? WHERE id=? AND active=1 AND stock>=? AND price=?',p.qty,p.id,p.qty,p.price],guard,
          ['INSERT INTO items VALUES(?,?,?,?,?)',oid,p.id,p.name,p.price,p.qty],
          ['DELETE FROM cart WHERE uid=? AND pid=? AND qty=?',uid,p.id,p.qty],guard)
      }
      await batch([...ops,cleanup,event('下单','#'+oid)])
      return response({id:oid,total})
    } else if(!get && path==='order'){
      const o=await one('SELECT o.*,u.email FROM orders o JOIN users u ON o.uid=u.id WHERE o.id=?',id)
      if(!o || (!admin && o.uid!==uid)) fail('订单不可访问',403)
      const allowed={
        pay:['待付款','待发货','paid','付款成功'],
        ship:['待发货','已发货','shipped','发货通知'],
        receive:['已发货','已完成','received','确认收货'],
        cancel:['待付款','已取消',null,null]
      }[b.action]
      if(!Array.isArray(allowed) || (b.action!=='cancel' && (b.action==='ship')!==admin)) fail('无权执行该操作',403)
      const [from,to,column,title]=allowed
      if(o.status!==from) fail('订单状态已变化',409)
      const ops=[[`UPDATE orders SET status=?${column?','+column+'=CURRENT_TIMESTAMP':''} WHERE id=? AND status=?`,to,id,from],guard,cleanup]
      if(!title) ops.push(['UPDATE products SET stock=stock+(SELECT qty FROM items WHERE oid=? AND pid=products.id) WHERE id IN (SELECT pid FROM items WHERE oid=?)',id,id])
      const items=await all('SELECT * FROM items WHERE oid=?',id)
      const detail=items.map(p=>p.name+' × '+p.qty).join('，')
      if(b.action==='pay') ops.push(event('购买',detail+' ｜ ¥'+(o.total/100).toFixed(2)))
      const subject=`一叶文具 · ${title} #${id}`
      const body=`订单 #${id}，${detail}，合计 ¥${(o.total/100).toFixed(2)}。当前状态为「${to}」。${b.action==='ship'?'请在收到商品后到我的订单确认收货。':''}本订单为课程模拟交易。`
      if(title) ops.push(['INSERT INTO mail(oid,subject,body) VALUES(?,?,?)',id,subject,body])
      await batch(ops)
      // 交易先提交，邮件失败不应重复扣库存或改变付款结果。
      if(title){
        let state='投递失败'
        try{state=await sendMail({to:o.email,subject,text:body})}catch{}
        await run('UPDATE mail SET state=? WHERE oid=? AND subject=?',state,id,subject)
      }
    } else if(!admin) fail('权限不足',403)
    else if(get && path==='dashboard'){
      const customers=await all(`SELECT ${userFields},u.active,COUNT(o.paid) AS purchases,COALESCE(SUM(o.total),0) AS spent
        FROM users u LEFT JOIN orders o ON o.uid=u.id AND o.paid IS NOT NULL WHERE role='buyer' GROUP BY u.id`)
      const sales=await all(`SELECT i.pid,i.name,SUM(i.qty) AS qty,SUM(i.price*i.qty) AS amount FROM items i
        JOIN orders o ON i.oid=o.id WHERE o.paid IS NOT NULL GROUP BY i.pid,i.name ORDER BY amount DESC`)
      const totals=await one(`SELECT COUNT(paid) AS count,COALESCE(SUM(CASE WHEN paid IS NOT NULL THEN total ELSE 0 END),0) AS revenue,
        COUNT(CASE WHEN status='待发货' THEN 1 END) AS pending FROM orders`)
      return response({customers,sales,totals,events:await all('SELECT * FROM events ORDER BY id DESC LIMIT 500')})
    } else if(!get && path==='customer'){
      if(![0,1].includes(b.active)) fail('状态无效')
      await batch([["UPDATE users SET active=? WHERE id=? AND role='buyer'",b.active,id],guard,cleanup,['DELETE FROM sessions WHERE uid=?',id]])
    } else if(!get && path==='delete'){
      await batch([['UPDATE products SET active=0 WHERE id=? AND active=1',id],guard,cleanup,['DELETE FROM cart WHERE pid=?',id]])
    } else if(!get && path==='product'){
      const {price,stock,art,category}=b
      if(!Number.isInteger(price)||price<=0||price>10000000||!Number.isInteger(stock)||stock<0||stock>99999||
        !seed.some(p=>p[3]===art)||!seed.some(p=>p[1]===category)) fail('请检查价格、库存和分类')
      const fields=[requireValue(b.name,30),category,requireValue(b.note,60),art,price,stock]
      if(id) await batch([['UPDATE products SET name=?,category=?,note=?,art=?,price=?,stock=? WHERE id=? AND active=1',...fields,id],guard,cleanup])
      else await run('INSERT INTO products(name,category,note,art,price,stock) VALUES(?,?,?,?,?,?)',...fields)
    } else fail('没有此接口',404)
    return response({ok:true})
  } catch(e) {
    if(!e.status) console.error(e.message)
    return Response.json({error:e.status?e.message:'服务暂时不可用'},{status:e.status||500})
  }
}
