const db=supabase.createClient(CONFIG.url,CONFIG.key);
const $=id=>document.getElementById(id),PAY=['ক্যাশ','বিকাশ','নগদ'];
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const en=s=>String(s).replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d));
const tk=n=>'৳'+Number(n).toLocaleString('bn-BD');
const day=d=>new Date(d||Date.now()).toLocaleDateString('en-CA',{timeZone:'Asia/Dhaka'});
const at=(d,end)=>d+(end?'T23:59:59.999':'T00:00:00')+'+06:00';
const ago=n=>day(Date.now()-n*864e5);
const label={new:'কনফার্মের অপেক্ষা',confirmed:'কনফার্ম হয়েছে',cooking:'রান্না হচ্ছে',served:'পরিবেশিত',paid:'পরিশোধিত',cancelled:'বাতিল'};
const next={new:['confirmed','কনফার্ম করুন'],confirmed:['cooking','রান্না শুরু'],cooking:['served','পরিবেশন হয়েছে']};
const guest=location.hash!=='#staff';
let viewDay=day(),edit='',cname='',cphone='',ctable='',ccode='',code='',needCode=true,costs=[],staff=false,tab='menu',menu=[],orders=[],paid=[],exp=[],books=[],cart={},note='',sending=false,mine=null,last='',known=null,ac;
try{mine=JSON.parse(localStorage.getItem('mine'))}catch(e){}
const keep=()=>{try{localStorage.setItem('mine',JSON.stringify(mine))}catch(e){}};
function toast(m){const d=document.createElement('div');d.className='toast';d.textContent=m;document.body.append(d);setTimeout(()=>d.remove(),4000)}
async function run(q){const{data,error}=await q;if(error){toast('সমস্যা: '+error.message);throw error}return data}
async function all(make){let out=[],i=0,r;do{r=await run(make().range(i,i+999));out=out.concat(r);i+=1000}while(r.length===1000);return out}
function ring(){const n=orders.filter(o=>o.status==='new').length;$('ring').hidden=!(staff&&!guest&&n&&tab!=='orders');$('ring').textContent=`🔔 ${n.toLocaleString('bn-BD')}টি নতুন অর্ডার — দেখতে চাপ দিন`}
async function askNotify(){
 if(!window.Notification)return toast('এই ব্রাউজারে হবে না, তবে শব্দ ও ব্যানার চলবে');
 if(await Notification.requestPermission()!=='granted')return toast('অনুমতি পাওয়া যায়নি, ব্রাউজার সেটিংস দেখুন');
 if(!CONFIG.vapid)return toast('পুশের key বসানো নেই, পেজ খোলা থাকলে নোটিফিকেশন আসবে');
 try{const reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:CONFIG.vapid});await run(db.from('push_subs').upsert({endpoint:sub.endpoint,sub:sub.toJSON()}));toast('পুশ নোটিফিকেশন চালু হয়েছে')}catch(e){toast('পুশ চালু হয়নি: '+e.message)}
}
function notify(body){
 try{navigator.vibrate?.([200,100,200])}catch(e){}
 if(window.Notification&&Notification.permission==='granted')navigator.serviceWorker?.ready.then(r=>r.showNotification('সুপারী ভ্যালি',{body,icon:'logo.webp',tag:'order',renotify:true})).catch(()=>{});
}
navigator.serviceWorker?.register('sw.js').catch(()=>{});
document.addEventListener('toggle',e=>{const k=e.target.dataset?.s;if(k)e.target.open?opened.add(k):opened.delete(k)},true);
// কীবোর্ডে Go/Enter চাপলে কীবোর্ড নেমে যাবে; অর্ডার বাটন চাপার সময় লেআউট লাফাবে না
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input'))e.target.blur()});
document.addEventListener('mousedown',e=>{if(e.target.closest('#bar'))e.preventDefault()});
// কীবোর্ড খোলা থাকলে শুধু তখনই বাটন লুকাবে, বন্ধ হলে আবার ভেসে উঠবে
let tall=0,wide=0;
function kb(){const h=window.visualViewport?.height||window.innerHeight,w=window.innerWidth;if(w!==wide){wide=w;tall=0}tall=Math.max(tall,h);document.body.classList?.toggle('kb',tall-h>150)}
window.visualViewport?.addEventListener('resize',kb);window.addEventListener?.('resize',kb);kb();
function beep(){if(!ac)return;const o=ac.createOscillator();o.connect(ac.destination);o.frequency.value=880;o.start();o.stop(ac.currentTime+.4)}
const since=()=>viewDay<ago(6)?viewDay:ago(6);
async function load(){
 menu=await run(db.from('menu').select().order('id'));
 needCode=(await run(db.from('app_settings').select()))[0]?.need_code??true;
 for(const id in cart)if(!menu.some(m=>m.id==id&&m.active))delete cart[id];
 if(staff){
  code=await run(db.rpc('today_code'));
  costs=await run(db.from('item_costs').select());
  [orders,paid,exp,books]=await Promise.all([
   run(db.from('orders').select().not('status','in','(paid,cancelled)').order('created_at',{ascending:false})),
   all(()=>db.from('orders').select().eq('status','paid').gte('paid_at',at(since())).order('paid_at')),
   all(()=>db.from('expenses').select().gte('created_at',at(since())).order('created_at')),
   run(db.from('bookings').select().order('at'))]);
  const ids=orders.filter(o=>o.status==='new').map(o=>o.id);
  if(known&&ids.some(i=>!known.includes(i))){beep();toast('নতুন অর্ডার এসেছে');notify('নতুন অর্ডার এসেছে')}
  known=ids;
 }else if(mine){
  const s=await run(db.rpc('order_status',{p_id:mine.id}));
  if(s&&s!==mine.status){if(s==='confirmed'){beep();toast('আপনার অর্ডার কনফার্ম হয়েছে')}mine.status=s;keep()}
 }
}
async function refresh(force){
 await load();
 const now=JSON.stringify([needCode,code,costs,menu,orders,paid,exp,books,mine]);
 ring();
 const typing=document.activeElement.matches('input,select');
 if(force||(now!==last&&!typing&&!edit&&tab!=='set'&&tab!=='cash')){last=now;render()}
}
const sum=()=>menu.filter(m=>cart[m.id]).reduce((s,m)=>s+m.price*cart[m.id],0);
const pic=m=>m.image?`<img src="${esc(m.image)}" alt="${esc(m.name)}" loading="lazy">`:esc(m.emoji);
let picked=null;
async function upload(){
 if(!picked)return null;
 const name=Date.now()+'.jpg';
 await run(db.storage.from('food').upload(name,picked,{contentType:'image/jpeg'}));
 picked=null;return db.storage.from('food').getPublicUrl(name).data.publicUrl;
}
function cropper(src,v){
 const img=new Image();img.crossOrigin='anonymous';img.onerror=()=>toast('এই ছবিটি খোলা যায়নি');
 img.onload=()=>{
  const d=document.createElement('div');d.className='crop';
  d.innerHTML='<div><h3>ছবির কতটুকু দেখাবে</h3><p>ঘরের ভেতরে যা দেখছেন, কার্ডেও তাই দেখাবে। আঙুল দিয়ে টেনে সরান।</p><canvas width="800" height="800"></canvas><label>ছোট / বড়<input type="range" step="any"></label><button class="alt" data-c="full">পুরো ছবি</button> <button class="alt" data-c="no">বাদ</button> <button data-c="ok">ঠিক আছে</button></div>';
  document.body.append(d);
  const c=d.querySelector('canvas'),g=c.getContext('2d'),r=d.querySelector('input'),fill=Math.max(800/img.width,800/img.height),fit=Math.min(800/img.width,800/img.height);
  let z=fill,x=0,y=0,last=null;r.min=fit;r.max=fill*4;r.value=z;
  const clamp=(v,m)=>Math.max(-m,Math.min(m,v));
  const draw=()=>{const w=img.width*z,h=img.height*z;x=clamp(x,Math.abs(w-800)/2);y=clamp(y,Math.abs(h-800)/2);g.fillStyle='#fff';g.fillRect(0,0,800,800);g.drawImage(img,(800-w)/2+x,(800-h)/2+y,w,h)};
  r.oninput=()=>{z=+r.value;draw()};
  c.onpointerdown=e=>{last=e;c.setPointerCapture(e.pointerId)};
  c.onpointermove=e=>{if(!last)return;const k=800/c.clientWidth;x+=(e.clientX-last.clientX)*k;y+=(e.clientY-last.clientY)*k;last=e;draw()};
  c.onpointerup=c.onpointercancel=()=>last=null;
  d.onclick=e=>{e.stopPropagation();const a=e.target.dataset.c;if(!a)return;if(a==='full'){z=fit;r.value=z;x=y=0;return draw()}
   if(a==='ok')c.toBlob(b=>{picked=b;v.src=c.toDataURL('image/jpeg',.7);v.hidden=false},'image/jpeg',.85);d.remove()};
  draw();
 };
 img.src=src;
}
document.addEventListener('change',e=>{if(e.target.type!=='file'||!e.target.files[0])return;const f=new FileReader();const v=e.target.closest('label').nextElementSibling;f.onload=()=>cropper(f.result,v);f.readAsDataURL(e.target.files[0]);e.target.value=''});
const preview='<img id="pv" class="pv" alt="বাছাই করা ছবি" hidden>';
function menuView(){
 const top=`<div class="box"><input id="cn" maxlength="40" autocomplete="name" placeholder="${guest?'আপনার নাম (অবশ্যই দিন)':'কাস্টমারের নাম (না দিলেও চলবে)'}" value="${esc(cname)}"><input id="cp" type="tel" inputmode="numeric" maxlength="11" autocomplete="tel" placeholder="${guest?'ফোন নম্বর: ১১ ডিজিট (01XXXXXXXXX)':'ফোন নম্বর (না দিলেও চলবে)'}" value="${esc(cphone)}">${guest&&needCode?`<input id="cc" inputmode="numeric" maxlength="4" placeholder="আজকের ৪ ডিজিটের কোড (টেবিলে লেখা)" value="${esc(ccode)}">`:''}<input id="ct" maxlength="10" placeholder="টেবিল নম্বর (না দিলেও চলবে)" value="${esc(ctable)}"></div>`;
 const st=guest&&mine?`<div class="box" role="status"><h2>${label[mine.status]}</h2><div class="token">টোকেন <b>${mine.no}</b></div></div>`:'';
 const cats=[...new Set(menu.map(m=>m.cat))].sort((a,b)=>(b===OFFER)-(a===OFFER));
 return top+st+cats.map(c=>`<section><h2 class="cat">${esc(c)}</h2><div class="grid">${menu.filter(m=>m.cat===c).map(m=>`<div class="item${m.active?'':' off'}"><div class="pic">${pic(m)}</div><h3>${esc(m.name)}</h3>${m.info?`<p class="info">${esc(m.info)}</p>`:''}<div class="row"><span class="price">${m.old_price>m.price?`<s>${tk(m.old_price)}</s> `:''}${m.price?tk(m.price):'<small>সাইজ অনুযায়ী দাম</small>'}</span>${!m.active?'<button disabled>এখন নেই</button>':!m.price?'<span class="mute">ওয়েটারকে বলুন</span>':cart[m.id]?`<span><button class="alt" data-less="${m.id}">−</button> ${cart[m.id]} <button data-add="${m.id}">+</button></span>`:`<button data-add="${m.id}">যোগ করুন</button>`}</div></div>`).join('')}</div></section>`).join('')+`<input id="nt" maxlength="200" placeholder="বিশেষ অনুরোধ" value="${esc(note)}">`;
}
// ছাড়: টাকা বা পার্সেন্ট, হিসাবে সবসময় টাকায় জমা হয়
const dv={};
const offCalc=(total,val,kind)=>{const n=Math.max(0,+en(val)||0);return Math.min(total,Math.round(kind==='pc'?total*Math.min(n,100)/100:n))};
const offOf=(total,id)=>offCalc(total,$(id).value,$(id+'-k').value);
const payText=(total,off)=>`ছাড় ${tk(off)} · <b>দিতে হবে ${tk(total-off)}</b>`;
function disc(id,total,value){
 const d=dv[id]||{v:value||'',k:'tk'};
 return `<div class="disc"><input id="${id}" data-disc="${id}" data-total="${total}" type="number" min="0" inputmode="decimal" placeholder="ছাড় (না থাকলে খালি)" value="${esc(d.v)}"><select id="${id}-k" data-disc="${id}" aria-label="ছাড়ের ধরন"><option value="tk">৳ টাকা</option><option value="pc" ${d.k==='pc'?'selected':''}>% পার্সেন্ট</option></select></div><div class="paynow" id="${id}-v">${payText(total,offCalc(total,d.v,d.k))}</div>`;
}
document.addEventListener('input',e=>{
 const id=e.target.dataset?.disc||(e.target.id==='xp'&&$('xd')?'xd':null);if(!id)return;
 const total=id==='xd'?+$('xp').value||0:+$(id).dataset.total;
 dv[id]={v:$(id).value,k:$(id+'-k').value};$(id+'-v').innerHTML=payText(total,offOf(total,id));
});
function ordersView(){
 return `<div class="box code"><span>${needCode?'আজকের কোড (টেবিলে লিখে রাখুন)':'কোড এখন বন্ধ আছে, কোড ছাড়াই অর্ডার আসবে'}</span><strong>${esc(code)}</strong><input id="nc" inputmode="numeric" maxlength="4" placeholder="নতুন ৪ ডিজিট"><button class="alt" id="setcode">কোড বদলান</button></div>`+'<button id="notify">🔔 এই ফোনে নোটিফিকেশন চালু করুন</button>'+(orders.map(o=>`<div class="box"><div class="row"><h2>${esc(o.customer)}</h2><span class="token">${o.no?`টোকেন <b>${o.no}</b> `:''}${o.phone?`<a class="call" href="tel:${esc(o.phone)}">📞 ${esc(o.phone)}</a>`:''}</span></div><div class="row"><b>টেবিল</b><input id="tn-${o.id}" class="tn" placeholder="নম্বর" value="${esc(o.table_no)}"><button class="alt" data-table="${o.id}">সেভ</button><b>${label[o.status]}</b></div>${o.items.map(i=>`<div>${esc(i.name)} × ${i.qty}</div>`).join('')}<div class="mute">${esc(o.note)}</div><div class="row"><span class="price">${tk(o.total)}</span><span><button class="alt" data-set="cancelled" data-id="${o.id}">বাতিল</button> ${next[o.status]?`<button data-set="${next[o.status][0]}" data-id="${o.id}">${next[o.status][1]}</button>`:''}</span></div>${o.status==='served'?`${disc('d-'+o.id,o.total)}<div class="row">${PAY.map(p=>`<button data-pay="${p}" data-id="${o.id}">${p} পেলাম</button>`).join('')}</div>`:''}</div>`).join('')||'<p>কোনো চলমান অর্ডার নেই।</p>')+
 `<div class="box"><h3>টেবিল বুকিং</h3><input id="bn" placeholder="নাম"><input id="bp" placeholder="মোবাইল"><input id="bw" type="datetime-local"><input id="bg" type="number" min="1" placeholder="কয়জন"><button id="book">বুকিং রাখুন</button>${books.map(b=>`<div class="row"><span>${esc(b.name)}, ${esc(b.phone)}, ${new Date(b.at).toLocaleString('bn-BD')}, ${b.guests} জন</span><button class="alt" data-del="bookings" data-id="${b.id}">মুছুন</button></div>`).join('')}</div>`;
}
const net=o=>o.total-o.discount;
const costOf=id=>(costs.find(c=>c.menu_id==id)||{}).cost||0;
const num=i=>Math.max(0,Math.round(+$(i).value||0));
const gain=o=>net(o)-(o.cost||0);
const add=(a,f)=>a.reduce((t,x)=>t+f(x),0);
const paySelect=(id,v)=>`<select id="${id}">${PAY.map(m=>`<option ${v===m?'selected':''}>${m}</option>`).join('')}</select>`;
const field=(label,id,value,type='number')=>`<label class="file">${label}<input id="${id}" type="${type}" value="${esc(value)}"></label>`;
const line=(a,b)=>`<div class="row"><span>${a}</span><b>${b}</b></div>`;
const opened=new Set(),bn=n=>Number(n).toLocaleString('bn-BD');
const sec=(id,title,body)=>`<details class="box" data-s="${id}" ${opened.has(id)?'open':''}><summary>${title}</summary>${body}</details>`;
const move=(d,n)=>day(Date.parse(d+'T12:00:00+06:00')+n*864e5);
function cashView(){
 const t=viewDay,today=t===day(),p=paid.filter(o=>day(o.paid_at)===t),x=exp.filter(e=>day(e.created_at)===t);
 const sale=add(p,net),food=add(p,o=>o.cost||0),other=add(x,e=>e.amount),profit=sale-food-other;
 const items={};p.forEach(o=>o.items.forEach(i=>{const r=items[i.name]=items[i.name]||{q:0,s:0,g:0};r.q+=i.qty;r.s+=i.qty*i.price;r.g+=i.qty*(i.price-(i.cost||0))}));
 const bills=p.map(o=>edit==='o'+o.id?`<div class="bill">${field('বিলের মোট টাকা','xp',o.total)}${field('খাবারের মোট খরচ','xk',o.cost||0)}${disc('xd',o.total,o.discount||'')}${field('মন্তব্য','xt',o.note||'','text')}${paySelect('xm',o.pay)}<button id="saveo">সেভ করুন</button> <button class="alt" data-edit="">বাদ</button></div>`:`<div class="bill"><div class="row"><b>${esc(o.customer)||'কাস্টমার'}${o.table_no?' · টেবিল '+esc(o.table_no):''}</b><b class="price">${tk(net(o))}</b></div><div>${o.items.map(i=>`${esc(i.name)} × ${bn(i.qty)}`).join(', ')}</div><div class="mute">${o.discount?`ছাড় ${tk(o.discount)} · `:''}${o.pay} · লাভ ${tk(gain(o))} ${esc(o.note)}</div><button class="alt" data-edit="o${o.id}">✏️ এডিট</button> <button class="alt" data-void="${o.id}">বাতিল</button></div>`).join('')||'<p>এই দিনে কোনো বিক্রি নেই।</p>';
 return `<div class="days"><button class="alt" data-go="-1">‹ আগের দিন</button><b>${today?'আজ':new Date(t+'T12:00:00+06:00').toLocaleDateString('bn-BD',{day:'numeric',month:'long'})}</b><button class="alt" data-go="1" ${today?'disabled':''}>পরের দিন ›</button></div><input id="vd" type="date" aria-label="তারিখ" value="${t}">
 <div class="hero"><div><span>মোট বিক্রি</span><strong>${tk(sale)}</strong><small>${bn(p.length)}টি বিল</small></div><div class="${profit<0?'loss':'gain'}"><span>${profit<0?'লোকসান':'নিট লাভ'}</span><strong>${tk(Math.abs(profit))}</strong><small>সব খরচ বাদে</small></div></div>
 <div class="box">${line('বিক্রি',tk(sale))}${line('− খাবার বানানোর খরচ',tk(food))}${line('− অন্যান্য খরচ',tk(other))}<hr>${line('= লাভ',tk(profit))}</div>
 <div class="pays">${PAY.map(m=>`<div>${m}<b>${tk(add(p.filter(o=>o.pay===m),net))}</b></div>`).join('')}</div>
 ${sec('bills',`🧾 বিক্রির বিল (${bn(p.length)})`,bills)}
 ${sec('adds','➕ বাদ পড়া বিক্রি যোগ করুন',`<label class="file">আইটেম<select id="si"><option value="">মেনুর বাইরের আইটেম</option>${menu.map(m=>`<option value="${m.id}">${esc(m.name)} (${tk(m.price)})</option>`).join('')}</select></label><input id="sn" placeholder="বাইরের আইটেম হলে নাম"><input id="sq" type="number" min="1" placeholder="পরিমাণ (খালি = ১)"><input id="sp" type="number" min="0" placeholder="একটার দাম (মেনুর হলে খালি রাখুন)"><input id="sk" type="number" min="0" placeholder="একটার খরচ (মেনুর হলে খালি রাখুন)">${paySelect('sm')}<button id="adds">বিক্রি যোগ করুন</button>`)}
 ${sec('exp',`💸 অন্যান্য খরচ (${tk(other)})`,`<p class="mute">ভাড়া, বেতন, বিদ্যুৎ। আইটেমের খরচে ধরা বাজার আবার লিখবেন না।</p><input id="en" placeholder="কীসের খরচ"><input id="ea" type="number" min="1" placeholder="কত টাকা"><button id="addx">খরচ যোগ করুন</button>${x.map(e=>edit==='x'+e.id?`<div class="bill"><input id="xn" value="${esc(e.title)}"><input id="xp" type="number" value="${e.amount}"><button id="savex">সেভ</button> <button class="alt" data-edit="">বাদ</button></div>`:`<div class="bill">${line(esc(e.title),tk(e.amount))}<button class="alt" data-edit="x${e.id}">✏️ এডিট</button> <button class="alt" data-del="expenses" data-id="${e.id}">মুছুন</button></div>`).join('')}`)}
 ${sec('items','🍛 কোন খাবার কত বিক্রি হলো',Object.entries(items).map(([n,r])=>`<div class="bill">${line(`${esc(n)} × ${bn(r.q)}`,tk(r.s))}<div class="mute">লাভ ${tk(r.g)} (ছাড়ের আগে)</div></div>`).join('')||'<p>বিক্রি নেই।</p>')}
 ${sec('week','📅 গত ৭ দিন',[0,1,2,3,4,5,6].map(i=>{const q=paid.filter(o=>day(o.paid_at)===ago(i)),n=add(q,gain)-add(exp.filter(e=>day(e.created_at)===ago(i)),e=>e.amount);return `<div class="bill"><b>${ago(i)}</b>${line('বিক্রি',tk(add(q,net)))}${line('নিট লাভ',tk(n))}</div>`}).join(''))}
 ${sec('xl','📊 Excel-এ হিসাব রাখুন',`<label class="file">শুরু<input id="from" type="date" value="${t.slice(0,8)}01"></label><label class="file">শেষ<input id="to" type="date" value="${t}"></label><button id="csv">Excel ফাইল ডাউনলোড</button> <button class="alt" id="copy">কপি করুন</button>`)}`;
}
const OFFER='অফার ও কম্বো';
function manage(){
 const cats=[...new Set(menu.map(m=>m.cat))];
 return sec('cats','🗂️ ক্যাটাগরি এডিট',cats.map(c=>edit==='c'+c?`<div class="bill"><input id="xcat" value="${esc(c)}"><button id="savec">সেভ</button> <button class="alt" data-edit="">থাক</button></div>`:`<div class="bill row"><b>${esc(c)}</b><span><button class="alt" data-edit="c${esc(c)}">নাম বদল</button> ${c!=='অন্যান্য'?`<button class="alt" data-rmcat="${esc(c)}">বাদ</button>`:''}</span></div>`).join(''))+
 sec('offer','🎁 নতুন অফার / কম্বো',`<input id="on" placeholder="অফারের নাম"><input id="oi" placeholder="কী কী থাকছে"><input id="op" type="number" min="1" placeholder="অফার দাম"><input id="oo" type="number" min="0" placeholder="আগের দাম (না দিলেও চলবে)"><input id="ok" type="number" min="0" placeholder="বানাতে খরচ"><label class="file">ছবি<input id="of" type="file" accept="image/*"></label>${preview}<button id="addo">অফার যোগ করুন</button>`);
}
function setView(){
 return `<div class="box"><h3>দৈনিক কোড</h3><p>${needCode?'চালু: কাস্টমারকে কোড দিতে হবে':'বন্ধ: কোড ছাড়াই অর্ডার করা যাবে'}</p><button class="${needCode?'alt':''}" id="togglecode">${needCode?'কোড বন্ধ করুন':'কোড চালু করুন'}</button></div>`+manage()+`<h2>মেনু</h2><p class="mute">কোনো খাবার শেষ হলে "আছে" বাটনে চাপ দিন। কাস্টমার দেখবে, কিন্তু অর্ডার করতে পারবে না।</p><div class="box"><input id="mn" placeholder="খাবারের নাম"><input id="mp" type="number" min="1" placeholder="দাম"><input id="mk" type="number" min="0" placeholder="বানাতে খরচ (একটার)"><input id="mc" placeholder="ক্যাটাগরি"><label class="file">খাবারের ছবি (গ্যালারি থেকে)<input id="mf" type="file" accept="image/*"></label>${preview}<button id="addm">যোগ করুন</button></div>${menu.map(m=>edit==='m'+m.id?`<div class="box"><label>নাম<input id="xn" value="${esc(m.name)}"></label><label>দাম<input id="xp" type="number" value="${m.price}"></label><label>বিবরণ (কম্বোতে কী থাকছে)<input id="xi" value="${esc(m.info)}"></label><label>আগের দাম (অফার হলে)<input id="xo" type="number" value="${m.old_price||''}"></label><label>বানাতে খরচ<input id="xk" type="number" min="0" value="${costOf(m.id)}"></label><label>ক্যাটাগরি<input id="xc" value="${esc(m.cat)}"></label><label class="file">নতুন ছবি<input id="xf" type="file" accept="image/*"></label>${preview}${m.image?`<button class="alt" data-fix="${m.id}">✂️ এখনকার ছবি ঠিক করুন</button> `:''}<button id="savem">সেভ</button> <button class="alt" data-edit="">বাদ</button></div>`:`<div class="box row"><span class="mrow"><span class="thumb">${pic(m)}</span>${esc(m.name)}<br><small>দাম ${tk(m.price)} · খরচ ${tk(costOf(m.id))} · লাভ ${tk(m.price-costOf(m.id))}</small></span><span><button class="alt" data-edit="m${m.id}">এডিট</button> <button class="${m.active?'':'alt'}" data-on="${m.id}">${m.active?'✅ আছে':'❌ নেই'}</button></span></div>`).join('')}<button class="alt" id="out">লগআউট</button>${sec('wipe','🗑️ সব ডাটা মুছুন',`<p>অর্ডার, বিক্রি, খরচ ও বুকিং স্থায়ীভাবে মুছে যাবে। ফেরত আনা যাবে না, তাই আগে হিসাব ট্যাব থেকে Excel নামিয়ে রাখুন।</p><label class="file"><input id="wm" type="checkbox"> মেনু ও ছবির তালিকাও মুছব</label><input id="wt" autocapitalize="characters" placeholder="নিশ্চিত হতে DELETE লিখুন"><button class="danger" id="wipe">মুছে ফেলুন</button>`)}`;
}
function loginView(){return `<div class="box"><h2>ম্যানেজার ও স্টাফ লগইন</h2><input id="em" type="email" placeholder="ইমেইল"><input id="pw" type="password" placeholder="পাসওয়ার্ড"><button id="login">লগইন</button></div>`}
function render(){
 ring();
 $('app').innerHTML=!guest&&!staff?loginView():({menu:menuView,orders:ordersView,cash:cashView,set:setView})[tab]();
 $('nav').hidden=!staff||guest;
 const n=orders.filter(o=>o.status==='new').length;
 $('nav').innerHTML=[['menu','খাবার'],['orders','অর্ডার'+(n?` (${n})`:'')],['cash','হিসাব'],['set','সেটিংস']].map(([k,l])=>`<button class="${k===tab?'on':''}" data-tab="${k}">${l}</button>`).join('');
 const c=Object.values(cart).reduce((a,b)=>a+b,0);
 $('bar').hidden=!(c&&tab==='menu'&&(staff||guest));
 $('bar').disabled=sending;
 $('bar').textContent=sending?'পাঠানো হচ্ছে…':`🛒 অর্ডার করুন · ${c}টি · ${tk(sum())}`;
}
function celebrate(no){
 const d=document.createElement('div');d.className='party';d.setAttribute('role','status');
 d.innerHTML=['🍛','🍗','🍔','☕','🍮','🍟','🍹','🍲'].map((e,i)=>`<i style="left:${5+i*12}%;animation-delay:${i*.12}s">${e}</i>`).join('')+'<div class="done"><span>🍽️</span><h2>অর্ডার পাঠানো হয়েছে!</h2><div class="token">আপনার টোকেন <b>'+Number(no)+'</b></div>ধন্যবাদ, একটু অপেক্ষা করুন</div>';
 document.body.append(d);setTimeout(()=>d.remove(),4500);
}
async function rows(){
 const a=$('from').value,b=$('to').value;
 const o=await all(()=>db.from('orders').select().eq('status','paid').gte('paid_at',at(a)).lte('paid_at',at(b,1)).order('paid_at'));
 const e=await all(()=>db.from('expenses').select().gte('created_at',at(a)).lte('created_at',at(b,1)).order('created_at'));
 const safe=v=>String(v).replace(/[\t\r\n]+/g,' ').replace(/^[=+\-@]/,"'$&");
 return [['তারিখ','ধরন','বিবরণ','পেমেন্ট','আয়','খরচ','ছাড়','লাভ'],
  ...o.map(x=>[day(x.paid_at),'বিক্রি',safe(`${x.customer} ${x.phone}: `+x.items.map(i=>i.name+' x'+i.qty).join(', ')),x.pay,net(x),x.cost||0,x.discount,gain(x)]),
  ...e.map(x=>[day(x.created_at),'খরচ',safe(x.title),'',0,x.amount,0,-x.amount])];
}
document.addEventListener('input',e=>{if(e.target.id==='cn')cname=e.target.value;if(e.target.id==='nt')note=e.target.value;if(e.target.id==='cc')ccode=e.target.value;if(e.target.id==='ct')ctable=e.target.value;if(e.target.id==='cp')cphone=e.target.value});
document.addEventListener('change',e=>{if(e.target.id==='vd'&&e.target.value){viewDay=e.target.value;edit='';e.target.blur();refresh(true)}});
document.addEventListener('click',async ev=>{
 try{ac=ac||new AudioContext()}catch(e){}
 const b=ev.target.closest('button');if(!b)return;
 const d=b.dataset,v=i=>$(i).value.trim();
 if(d.fix)return cropper(menu.find(m=>m.id==d.fix).image,b.previousElementSibling);
 if(d.go){viewDay=move(viewDay,+d.go);edit='';return refresh(true)}
 if(b.id==='ring'){tab='orders';edit='';return render()}
 if(b.id==='notify')return askNotify();
 if(d.edit!==undefined){delete dv.xd;picked=null;edit=d.edit;return render()}
 if(d.tab){picked=null;edit='';tab=d.tab;return render()}
 if(d.add){cart[d.add]=Math.min(20,(cart[d.add]||0)+1);return render()}
 if(d.less){if(!--cart[d.less])delete cart[d.less];return render()}
 if(b.id==='bar'&&!guest){
  const m=document.createElement('div');m.className='crop sheet';
  m.innerHTML=`<div><h3>বিল: ${tk(sum())}</h3><button data-q="">👨‍🍳 রান্নাঘরে পাঠান</button><p>টাকা পেয়ে গেলে সরাসরি হিসাবে তুলুন:</p>${disc('qd',sum())}${PAY.map(p=>`<button data-q="${p}">${p} পেলাম</button>`).join('')}<button class="alt" data-q="x">বাদ</button></div>`;
  delete dv.qd;document.body.append(m);return;
 }
 if(b.id==='bar'||d.q!==undefined){
  const qoff=d.q&&d.q!=='x'?offOf(sum(),'qd'):0;
  if(d.q!==undefined)document.querySelector('.sheet')?.remove();
  if(d.q==='x')return;
  if(sending)return;if(guest&&!cname.trim()){toast('আগে আপনার নাম লিখুন');scrollTo(0,0);$('cn').focus();return}
  const phone=en(cphone).trim(),pin=en(ccode).trim();
  if((guest||phone)&&!/^01[3-9]\d{8}$/.test(phone)){toast('সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন');scrollTo(0,0);$('cp').focus();return}
  if(guest&&needCode&&!/^\d{4}$/.test(pin)){toast('আজকের ৪ ডিজিটের কোড দিন');scrollTo(0,0);$('cc').focus();return}
  sending=true;render();
  try{const r=await run(db.rpc('place_order',{p_items:Object.entries(cart).map(([id,qty])=>({id:+id,qty})),p_note:note,p_name:cname.trim()||'কাস্টমার',p_phone:phone,p_table:ctable,p_code:pin}));
   cart={};note='';if(guest){mine={...r,status:'new'};keep()}if(d.q){await run(db.from('orders').update({status:'paid',pay:d.q,discount:qoff,paid_at:new Date().toISOString()}).eq('id',r.id));toast(`টোকেন ${r.no}: ${d.q} হিসাবে যোগ হয়েছে`)}else celebrate(r.no);
   if(!guest){cname='';cphone='';ctable=''}scrollTo(0,0)}
  finally{sending=false;await refresh(true)}
  return;
 }
 if(b.id==='login'){await run(db.auth.signInWithPassword({email:v('em'),password:v('pw')}));return start()}
 if(b.id==='out'){await db.auth.signOut();return location.reload()}
 if(b.id==='csv'||b.id==='copy'){
  const r=await rows();
  if(b.id==='copy'){await navigator.clipboard.writeText(r.map(x=>x.join('\t')).join('\n'));return toast('কপি হয়েছে, Excel-এ পেস্ট করুন')}
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff'+r.map(x=>x.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  a.download=`hisab-${v('from')}-${v('to')}.csv`;a.click();return;
 }
 if(d.set){if(d.set==='cancelled'&&!confirm('অর্ডার বাতিল করবেন?'))return;await run(db.from('orders').update({status:d.set}).eq('id',d.id))}
 else if(d.pay){const o=orders.find(x=>x.id===d.id);await run(db.from('orders').update({status:'paid',pay:d.pay,discount:offOf(o.total,'d-'+o.id),paid_at:new Date().toISOString()}).eq('id',o.id))}
 else if(d.del){if(!confirm('মুছে ফেলবেন?'))return;await run(db.from(d.del).delete().eq('id',d.id))}
 else if(d.on){const m=menu.find(x=>x.id==d.on);await run(db.from('menu').update({active:!m.active}).eq('id',m.id))}
 else if(b.id==='savem'){if(!v('xn')||v('xp')===''||!(+v('xp')>=0))return toast('নাম ও দাম দিন');b.disabled=true;const img=await upload().finally(()=>b.disabled=false);await run(db.from('menu').update({name:v('xn'),price:Math.round(+v('xp')),cat:v('xc')||'অন্যান্য',info:v('xi'),old_price:num('xo'),...(img?{image:img}:{})}).eq('id',edit.slice(1)));await run(db.from('item_costs').upsert({menu_id:+edit.slice(1),cost:num('xk')}));edit=''}
 else if(b.id==='savec'){if(!v('xcat'))return toast('নাম দিন');await run(db.from('menu').update({cat:v('xcat')}).eq('cat',edit.slice(1)));edit=''}
 else if(d.rmcat){if(!confirm('ক্যাটাগরি বাদ দেবেন? খাবারগুলো "অন্যান্য"-এ যাবে।'))return;await run(db.from('menu').update({cat:'অন্যান্য'}).eq('cat',d.rmcat))}
 else if(b.id==='addo'){if(!v('on')||!(num('op')>0))return toast('নাম ও দাম দিন');b.disabled=true;const image=await upload().finally(()=>b.disabled=false);const made=await run(db.from('menu').insert({name:v('on'),info:v('oi'),price:num('op'),old_price:num('oo'),cat:OFFER,emoji:'🎁',image}).select());await run(db.from('item_costs').upsert({menu_id:made[0].id,cost:num('ok')}));toast('অফার যোগ হয়েছে')}
 else if(d.table){await run(db.from('orders').update({table_no:v('tn-'+d.table).slice(0,10)}).eq('id',d.table));toast('টেবিল সেভ হয়েছে')}
 else if(b.id==='setcode'){const n=en(v('nc'));if(!/^\d{4}$/.test(n))return toast('৪টা সংখ্যা দিন');await run(db.from('daily_code').upsert({day:day(),code:n}));toast('নতুন কোড চালু হয়েছে')}
 else if(b.id==='wipe'){if(v('wt').toUpperCase()!=='DELETE')return toast('DELETE লিখে তারপর চাপ দিন');const all=$('wm').checked;b.disabled=true;for(const t of['orders','expenses','bookings'])await run(db.from(t).delete().not('id','is',null));if(all)await run(db.from('menu').delete().not('id','is',null));cart={};known=null;mine=null;keep();toast('ডাটা মুছে ফেলা হয়েছে')}
 else if(b.id==='togglecode'){await run(db.from('app_settings').update({need_code:!needCode}).eq('id',1))}
 else if(b.id==='savex'){if(!v('xn')||!(+v('xp')>0))return toast('বিবরণ ও টাকা দিন');await run(db.from('expenses').update({title:v('xn'),amount:Math.round(+v('xp'))}).eq('id',edit.slice(1)));edit=''}
 else if(b.id==='saveo'){const t=Math.round(+v('xp')),off=offOf(t,'xd');if(!(t>0)||off<0||off>t)return toast('টাকা ও ছাড় ঠিক করে দিন');await run(db.from('orders').update({total:t,discount:off,pay:v('xm'),cost:num('xk'),note:v('xt')}).eq('id',edit.slice(1)));edit=''}
 else if(b.id==='adds'){const m=menu.find(x=>x.id==v('si')),name=m?m.name:v('sn'),qty=num('sq')||1,price=v('sp')===''&&m?m.price:num('sp'),cost=v('sk')===''&&m?costOf(m.id):num('sk');if(!name||!(price>0))return toast('আইটেম ও দাম দিন');const when=viewDay===day()?new Date().toISOString():viewDay+'T12:00:00+06:00';b.disabled=true;await run(db.from('orders').insert({no:0,items:[{name,qty,price,cost}],total:price*qty,cost:cost*qty,pay:v('sm'),status:'paid',customer:'হাতে যোগ',created_at:when,paid_at:when}));toast('বিক্রি যোগ হয়েছে')}
 else if(d.void){if(!confirm('এই বিলটি হিসাব থেকে বাদ দেবেন?'))return;await run(db.from('orders').update({status:'cancelled'}).eq('id',d.void))}
 else if(b.id==='addx'){if(!v('en')||!(+v('ea')>0))return toast('বিবরণ ও টাকা দিন');await run(db.from('expenses').insert({title:v('en'),amount:Math.round(+v('ea')),created_at:viewDay===day()?new Date().toISOString():viewDay+'T12:00:00+06:00'}))}
 else if(b.id==='addm'){if(!v('mn')||!(+v('mp')>0))return toast('নাম ও দাম দিন');b.disabled=true;const image=await upload().finally(()=>b.disabled=false);const cost=num('mk');const made=await run(db.from('menu').insert({name:v('mn'),price:Math.round(+v('mp')),cat:v('mc')||'অন্যান্য',image}).select());await run(db.from('item_costs').upsert({menu_id:made[0].id,cost}))}
 else if(b.id==='book'){if(!v('bn')||!v('bp')||!v('bw')||!(+v('bg')>0))return toast('সব তথ্য দিন');await run(db.from('bookings').insert({name:v('bn'),phone:v('bp'),at:new Date(v('bw')).toISOString(),guests:+v('bg')}))}
 else return;
 await refresh(true);
});
async function start(){
 if(!guest){
  const{data}=await db.auth.getSession();
  if(data.session){staff=await run(db.rpc('is_staff'));if(!staff){toast('এই অ্যাকাউন্টের স্টাফ অনুমতি নেই');await db.auth.signOut()}}
 }
 await refresh(true);
}
let busy=false;
setInterval(async()=>{if(busy||!(staff||mine))return;busy=true;try{await refresh()}finally{busy=false}},5000);
addEventListener('hashchange',()=>location.reload());
start();
