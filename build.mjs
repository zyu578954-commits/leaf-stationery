// 将共享业务模块和前端打包成无第三方依赖的 Worker。
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs'
const read=p=>readFileSync(p,'utf8')
const assets={}
for(const file of ['index.html','app.js','style.css']){
  assets[file==='index.html'?'/':'/'+file]=[read('public/'+file),file.endsWith('js')?'text/javascript':file.endsWith('css')?'text/css':'text/html']
}
const photos={}
for(const key of ['hero','letter','studio',...JSON.parse(read('seed.json')).map(row=>row[3])]){
  const path='/photos/'+key+'.webp'
  photos[path]=readFileSync('public'+path).toString('base64')
}
const code=read('api.mjs').replace('export async function handle','async function handle')
mkdirSync('dist/server',{recursive:true})
mkdirSync('dist/.openai/drizzle',{recursive:true})
mkdirSync('drizzle',{recursive:true})
copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
const schema=read('schema.sql').replace(/^PRAGMA.*$/gm,'').trim().split(/;\s*(?=CREATE)/).join(';\n--> statement-breakpoint\n')
writeFileSync('drizzle/0000_leaf.sql',schema)
copyFileSync('drizzle/0000_leaf.sql','dist/.openai/drizzle/0000_leaf.sql')
copyFileSync('catalog.sql','drizzle/0001_catalog.sql')
copyFileSync('catalog.sql','dist/.openai/drizzle/0001_catalog.sql')
writeFileSync('dist/server/index.js',code+'\nconst photos='+JSON.stringify(photos)+';\nconst assets='+JSON.stringify(assets)+';\nconst seed='+read('seed.json')+`;
export default {async fetch(request,env){
  const path=new URL(request.url).pathname
  if(Object.hasOwn(photos,path)){
    const bytes=Uint8Array.from(atob(photos[path]),c=>c.charCodeAt(0))
    return new Response(bytes,{headers:{'Content-Type':'image/webp','Cache-Control':'public, max-age=86400'}})
  }
  if(Object.hasOwn(assets,path)){
    const [value,mime]=assets[path]
    return new Response(value,{headers:{'Content-Type':mime+'; charset=utf-8','X-Content-Type-Options':'nosniff'}})
  }
  if(!path.startsWith('/api/')) return new Response('Not found',{status:404})
  async function deliver(message){
    if(!env.MAIL_URL || !env.MAIL_TOKEN) return '站内预览'
    const res=await fetch(env.MAIL_URL,{method:'POST',headers:{Authorization:'Bearer '+env.MAIL_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({...message,from:env.MAIL_FROM})})
    if(!res.ok) throw Error('邮件接口未接受请求')
    return '已提交邮件服务'
  }
  return handle(request,env.DB,env,seed,deliver)
}}
`)
