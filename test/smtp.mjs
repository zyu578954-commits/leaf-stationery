// 独立的 SMTP 集成测试：本机临时证书，收件箱只监听回环地址。
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {createServer} from 'node:net'
import {TLSSocket,createSecureContext} from 'node:tls'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'leaf-smtp-'))
const key=join(dir,'key.pem'),cert=join(dir,'cert.pem')
let server,app
try {
  execFileSync(process.env.OPENSSL||'openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1','-keyout',key,'-out',cert],{stdio:'pipe'})
  const context=createSecureContext({key:readFileSync(key),cert:readFileSync(cert)})
  const messages=[]
  function serve(socket,secure){
    let buffer='',body=null
    const write=s=>socket.write(s+'\r\n')
    if(!secure)write('220 localhost ready')
    function parse(chunk){
      buffer+=chunk.toString()
      while(buffer.includes('\r\n')){
        const pos=buffer.indexOf('\r\n'),line=buffer.slice(0,pos)
        buffer=buffer.slice(pos+2)
        if(body!==null){
          if(line!=='.'){body+=line+'\n';continue}
          messages.push(body);body=null;write('250 accepted')
        }else if(line.startsWith('EHLO'))write(secure?'250-localhost\r\n250 AUTH PLAIN':'250-localhost\r\n250 STARTTLS')
        else if(line==='STARTTLS'&&!secure){
          write('220 begin TLS');socket.off('data',parse)
          return serve(new TLSSocket(socket,{isServer:true,secureContext:context}),true)
        }else if(line.startsWith('AUTH PLAIN')&&secure)write('235 ok')
        else if(line==='DATA'&&secure){body='';write('354 end with dot')}
        else if(line==='QUIT')return socket.end('221 done\r\n')
        else if(secure)write('250 ok')
        else write('530 TLS required')
      }
    }
    socket.on('data',parse)
  }
  server=createServer(s=>serve(s,false)).listen(0,'127.0.0.1')
  await once(server,'listening')
  const port=45000+Math.floor(Math.random()*8000)
  app=spawn(process.execPath,['server.mjs'],{stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,
    ADMIN_PASSWORD:'manager-test',BUYER_PASSWORD:'customer-test',SMTP_HOST:'127.0.0.1',SMTP_PORT:String(server.address().port),
    SMTP_USER:'shop@leaf.test',SMTP_PASS:'test-only',SMTP_FROM:'shop@leaf.test',NODE_EXTRA_CA_CERTS:cert}})
  await once(app.stdout,'data')
  async function session(email,password){
    let cookie=''
    async function api(path,body){
      const r=await fetch('http://127.0.0.1:'+port+'/api/'+path,{method:body?'POST':'GET',headers:{cookie,'X-Leaf':'1'},body:body?JSON.stringify(body):undefined})
      assert.equal(r.status,200)
      if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
      return r.json()
    }
    await api('login',{email,password});return api
  }
  const buyer=await session('buyer@leaf.test','customer-test'),admin=await session('admin@leaf.test','manager-test')
  await buyer('cart',{id:1,qty:2})
  const {id}=await buyer('checkout',{address:'模拟自提点',total:5200})
  for(const action of ['pay','ship','receive']){
    await (action==='ship'?admin:buyer)('order',{id,action})
    const [order]=await buyer('orders')
    assert.equal(order.mail[0].state,'已提交 SMTP')
    assert.match(messages.at(-1),/To: buyer@leaf.test/)
    console.log('SMTP 250',order.mail[0].subject,'buyer@leaf.test')
  }
  assert.equal(messages.length,3)
  await new Promise(resolve=>server.close(resolve))
  await buyer('cart',{id:2,qty:1})
  const second=await buyer('checkout',{address:'模拟自提点',total:1650})
  await buyer('order',{id:second.id,action:'pay'})
  const [failed]=await buyer('orders')
  assert.equal(failed.mail[0].state,'投递失败')
  assert.equal(failed.status,'待发货')
  console.log('SMTP offline:',failed.mail[0].state,failed.status)
} finally {
  if(server?.listening)server.close()
  if(app){const exit=once(app,'exit');app.kill();await exit}
  rmSync(dir,{recursive:true,force:true})
}
