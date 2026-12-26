import {DatabaseSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import nodemailer from 'nodemailer'
import {handle} from './api.mjs'
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
const seed=JSON.parse(read('seed.json'))
const env=process.env
const folder=env.DATA_DIR||'data'
mkdirSync(folder,{recursive:true})
const sqlite=new DatabaseSync(join(folder,'shop.sqlite'))
sqlite.exec(read('schema.sql'))
sqlite.exec(read('catalog.sql'))
// 与云端 D1 的 prepare / batch 接口对齐，以相同事务语义运行集成测试。
function statement(query,params=[]) {
  const s=sqlite.prepare(query)
  return {
    bind:(...values)=>statement(query,values),
    all:()=>({results:s.all(...params)}),
    first:()=>s.get(...params)||null,
    run:()=>{const r=s.run(...params);return {meta:{changes:r.changes,last_row_id:r.lastInsertRowid}}}
  }
}
const db={prepare:statement,batch(ops){
  sqlite.exec('BEGIN IMMEDIATE')
  try {const results=ops.map(s=>s.run());sqlite.exec('COMMIT');return results}
  catch(e){sqlite.exec('ROLLBACK');throw e}
}}
const live=!!env.SMTP_HOST
const mailer=nodemailer.createTransport(live?{
  host:env.SMTP_HOST,port:Number(env.SMTP_PORT||465),secure:(env.SMTP_PORT||'465')==='465',
  requireTLS:true,auth:{user:env.SMTP_USER,pass:env.SMTP_PASS},connectionTimeout:6000,socketTimeout:10000
}:{streamTransport:true,buffer:true,newline:'windows'})
async function sendMail(message){
  const result=await mailer.sendMail({from:env.SMTP_FROM||env.SMTP_USER||'shop@leaf.test',...message})
  if(live) return '已提交 SMTP'
  writeFileSync(join(folder,Date.now()+'-'+crypto.randomUUID()+'.eml'),result.message)
  return '本地邮件'
}
const host=env.HOST||'127.0.0.1', port=Number(env.PORT||3180)
if(host==='127.0.0.1' && env.NODE_ENV!=='production'){
  env.ADMIN_PASSWORD||='LeafAdmin!27'
  env.BUYER_PASSWORD||='LeafBuyer!27'
}
if(!env.ADMIN_PASSWORD||!env.BUYER_PASSWORD) throw Error('需要设置 ADMIN_PASSWORD 和 BUYER_PASSWORD')
const assets={'/':'text/html','/style.css':'text/css','/app.js':'text/javascript'}
const photos=new Set(['hero','letter','studio',...seed.map(row=>row[3])].map(key=>'/photos/'+key+'.webp'))
createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://'+req.headers.host)
    res.setHeader('X-Content-Type-Options','nosniff')
    if(photos.has(url.pathname)){
      res.writeHead(200,{'Content-Type':'image/webp','Cache-Control':'public, max-age=86400'})
      return res.end(readFileSync(new URL('public'+url.pathname,import.meta.url)))
    }
    if(Object.hasOwn(assets,url.pathname)){
      res.setHeader('Content-Type',assets[url.pathname]+'; charset=utf-8')
      return res.end(read('public'+(url.pathname==='/'?'/index.html':url.pathname)))
    }
    if(!url.pathname.startsWith('/api/')){res.writeHead(404);return res.end()}
    let body=''
    req.setEncoding('utf8')
    for await(const part of req){body+=part;if(body.length>8192){res.writeHead(413);return res.end()}}
    const request=new Request(url,{method:req.method,headers:req.headers,body:body||undefined})
    const response=await handle(request,db,env,seed,sendMail)
    res.writeHead(response.status,Object.fromEntries(response.headers))
    res.end(await response.text())
  }catch{res.writeHead(400);res.end()}
}).listen(port,host,()=>console.log(`Leaf http://${host}:${port}`))
