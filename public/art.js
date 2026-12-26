// 以文具本身的轮廓、纸张层次和阴影组成商品插图。
const colors=['#194fa8','#ff653c','#f5b632','#168a79','#a8cbee','#f79c91']
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const rect=(x,y,w,h,c,r=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`
const dot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
const g=(tr,s)=>`<g transform="${tr}">${s}</g>`
const label=(x,y,s,size,c)=>`<text x="${x}" y="${y}" font-family="Arial" font-weight="900" font-size="${size}" fill="${c}">${s}</text>`
const wave=(y,c)=>`<path fill="${c}" d="M-57 ${y}q32 -20 60 0t54 -2V75H-57Z"/>`
const art={
 book:rect(-58,-76,119,161,'#152d61',6)+rect(-57,-78,117,159,'#fffcde',5)+rect(-58,-81,116,158,'#245fc2',5)+
  dot(11,-7,25,'#ffb931')+wave(3,'#fff7d7')+wave(12,'#7bb8ec')+wave(25,'#193e90')+wave(41,'#326fe1')+
  label(-38,-53,'COAST',17,'#fffbe8')+label(-36,65,'LEAF   /   NOTEBOOK',6,'white')+
  repeat(12,i=>dot(-50,-65+i*12,3,'#092451')+rect(-66,-67+i*12,17,4,'#e3e7f4',2)+rect(-66,-66+i*12,17,1,'white')),
 pen:repeat(3,i=>g(`translate(${i*30-30} ${[0,-9,5][i]})`,
  rect(-5,-83,10,14,'#263953',2)+rect(-8,-74,16,139,[colors[1],'#ffae29','#f57570'][i],5)+rect(-8,-73,16,138,'url(#gloss)',4)+rect(-7,-71,4,49,'#fff4ce',2)+rect(-8,17,16,4,'#fff3dc')+repeat(8,j=>rect(-8,29+j*4,16,1,'#0003'))+'<path d="M-7 64H7L1 82H-1Z" fill="#364556"/>'+g('rotate(90)',label(-44,1,'LEAF • 0.5',5,'white')))),
 tape:repeat(3,i=>g(`translate(${[16,-12,4][i]} ${39-43*i})`,
  `<path d="M-55 -8V27a55 20 0 0 0 110 0V-8Z" fill="${['#3d85c1','#f8a434','#238776'][i]}"/>`+
  repeat(7,j=>g(`translate(${-46+j*15} ${23-Math.pow(j-3,2)})`,i===1?dot(0,3,5,'#fff1bc'):'<path d="M-9 8L0 -6L9 8" fill="#eef8d3"/>'))+
  '<path d="M-55 -8V27a55 20 0 0 0 110 0V-8Z" fill="url(#gloss)"/><ellipse cy="-8" rx="55" ry="20" fill="#fffee7"/><ellipse cy="-8" rx="37" ry="13" fill="#918368"/><ellipse cy="-5" rx="35" ry="10" fill="#beaf90"/>')),
 case:rect(-107,-33,32,22,'#2b5fa1',8)+rect(-91,-45,183,94,'#377fc3',16)+rect(-90,-42,181,86,'#7cb9ed',13)+
  '<rect x="-85" y="-37" width="170" height="76" rx="10" stroke="#316fac" stroke-dasharray="3 3" fill="url(#weave)"/>'+
  rect(-89,-27,180,7,'#163f74')+repeat(43,i=>rect(-84+i*4,-25,2,3,'#ffe7b9'))+rect(-84,-29,25,11,'#ff6a35',3)+
  rect(-31,-5,62,27,'#fff9da',1)+label(-20,15,'Leaf.',18,'#224788'),
 memo:repeat(4,i=>g(`translate(${i%2*69-35} ${Math.floor(i/2)*70-35}) rotate(${i*6-7})`,rect(-33,-26,66,65,'#b98d57',2)+rect(-33,-30,66,65,'#fffcd6')+rect(-33,-34,66,65,colors[i+2])+rect(-33,-34,66,14,'#fff3')+dot(-10,-3,2,'#183557')+dot(10,-3,2,'#183557')+'<path d="M-9 5q9 12 18 0" stroke="#183557" fill="none" stroke-width="2"/>')),
 pencil:repeat(5,i=>g(`translate(${(i-2)*19} ${i%2*12-8})`,rect(-7,-80,14,143,i%2?'#358778':'#14574b')+rect(-4,-80,5,143,'#fff2')+rect(-7,-79,14,6,'#ffc56c')+'<path d="M-7 63L0 85L7 63" fill="#e4ac70"/><path d="M-2 79L0 85L2 79" fill="#25344a"/>'+g('rotate(90)',label(-62,2,'LEAF   •   HB',6,'#ffe3b1')))),
 tab:rect(-82,-56,164,120,'white',6)+rect(-82,-56,164,31,'#2a4998',5)+label(-69,-36,'LEAF    /    INDEX',10,'white')+repeat(6,i=>g(`translate(${i*24-69} -14)`,rect(-2,2,20,67,colors[i],2)+rect(-2,25,20,44,'#fff8')+label(1,18,'✧',14,'white'))),
 folder:rect(-66,-73,132,158,'#b5531d',5)+rect(-63,-76,126,151,'#fff6d7')+rect(-66,-80,132,158,'#ff9839',5)+rect(-59,-80,2,158,'#ec7323')+rect(-50,-61,77,33,'#fffced')+label(-44,-46,'ARCHIVE',12,'#182d52')+rect(-43,-38,64,1,'#333')+rect(37,-81,6,163,'#233967',2)
}
function picture(key,hero=false){
 const i=Object.keys(art).indexOf(key)
 const piece=(k,x,y,angle,z)=>g(`translate(${x} ${y}) rotate(${angle}) scale(${z})`,art[k])
 const content=hero?piece('folder',345,133,18,1.57)+piece('book',211,135,-13,1.69)+piece('pen',335,169,21,1.42)+piece('tape',470,226,-6,1.14)+piece('pencil',59,196,-32,1.05):piece(key,150,112,[13,28,-9,-13,12,24,-14,-12][i],1.07)
 return `<svg class="${hero?'heroArt':'productArt'}" aria-hidden="true" viewBox="0 0 ${hero?'560 295':'300 225'}" xmlns="http://www.w3.org/2000/svg">
 <defs><linearGradient id="gloss"><stop stop-opacity=".14"/><stop offset=".28" stop-color="white" stop-opacity=".24"/><stop offset=".62" stop-opacity="0"/><stop offset="1" stop-opacity=".17"/></linearGradient>
 <pattern id="weave" width="3" height="3" patternUnits="userSpaceOnUse"><path d="M0 0h3v3" stroke="#184983" stroke-opacity=".16" fill="none"/></pattern></defs>
 ${hero?'':rect(0,0,300,225,['#dceafb','#ffe4ce','#dceee2','#fcebc3','#ffe6e4','#e0f0ed','#ece6ff','#ffecda'][i])}
 <g class="object">${content}</g></svg>`
}
