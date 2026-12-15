const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000,OU=process.env.OWNER_USER||'',OP=process.env.OWNER_PASS||'',GID=process.env.GOOGLE_CLIENT_ID||'';
const WWW=path.join(__dirname,'..','www'),TH=path.join(__dirname,'thumbs'),DB=path.join(__dirname,'data.json'),SF=path.join(__dirname,'secret.txt');
const LIMIT=10,H={'user-agent':'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'};
const MT={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.jpg':'image/jpeg'};
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,DELETE,OPTIONS'};
fs.mkdirSync(TH,{recursive:true});
let SEC;try{SEC=fs.readFileSync(SF,'utf8')}catch{SEC=crypto.randomBytes(32).toString('hex');fs.writeFileSync(SF,SEC)}
const load=()=>{try{const d=JSON.parse(fs.readFileSync(DB,'utf8'));return Array.isArray(d)?{templates:d,users:{},keys:[]}:d}catch{return{templates:[],users:{},keys:[]}}};
const save=d=>fs.writeFileSync(DB,JSON.stringify(d,null,1));
const mac=p=>crypto.createHmac('sha256',SEC).update(p).digest('base64url');
const sign=o=>{const p=Buffer.from(JSON.stringify(o)).toString('base64url');return p+'.'+mac(p)};
const unsign=t=>{try{const[p,s]=t.split('.');if(s!==mac(p))return;const o=JSON.parse(Buffer.from(p,'base64url'));return o.exp>Date.now()?o:undefined}catch{}};
const today=()=>new Date(Date.now()+7*36e5).toISOString().slice(0,10);
const keyOk=k=>!!k&&(!k.expires||k.expires>Date.now());
const activate=k=>{if(!k.activated){k.activated=Date.now();k.expires=k.days?k.activated+k.days*864e5:null}};
const pub=({preset_url,...r})=>r;
const body=async req=>{let s='';for await(const c of req)s+=c;try{return JSON.parse(s||'{}')}catch{return{}}};
const me=c=>({role:c.role,name:c.name,limit:LIMIT,left:c.role==='free'?Math.max(0,LIMIT-(c.u.d===today()?c.u.n:0)):null,expires:c.key?c.key.expires:null});
function who(req,d){
  const t=unsign((req.headers.authorization||'').slice(7));if(!t)return null;
  if(t.r==='owner')return{role:'owner',name:'Owner'};
  if(t.r==='key'){const k=d.keys.find(x=>x.code===t.k);return keyOk(k)?{role:'premium',name:'Member premium',key:k}:null}
  if(t.r==='g'){const u=d.users[t.e];if(!u)return null;const k=d.keys.find(x=>x.code===u.key);return{role:keyOk(k)?'premium':'free',name:u.name,u,key:k}}
  return null}
async function fromTikTok(url){
  const r=await fetch(url,{headers:H,redirect:'follow'});const u=r.url.split('?')[0];
  const o=await(await fetch('https://www.tiktok.com/oembed?url='+encodeURIComponent(u),{headers:H})).json();
  return{tiktok_url:u,video_id:(u.match(/video\/(\d+)/)||[])[1]||'',caption:o.title||'',creator:o.author_unique_id||(o.author_url||'').split('@')[1]||'',creator_name:o.author_name||'',thumb_src:o.thumbnail_url||''}}
async function add(b,d){
  if(!/^https?:\/\//.test(b.tiktok||'')||!/^https?:\/\//.test(b.preset||''))throw Error('Link TikTok dan link preset wajib diisi.');
  let t={tiktok_url:b.tiktok,video_id:'',caption:'',creator:'',creator_name:'',thumb_src:''};
  try{t=await fromTikTok(b.tiktok)}catch{}
  const creator=(b.creator||t.creator||'').replace(/^@/,'');
  if(!creator)throw Error('Username TikTok tidak terbaca otomatis. Isi kolom Username TikTok.');
  const caption=b.caption||t.caption,host=new URL(b.preset).hostname,id=Date.now().toString(36);
  const type=/alightmotion/.test(host)?'am':/capcut/.test(host)?'capcut':(b.type||'am');
  let thumb='';
  if(t.thumb_src){try{const r=await fetch(t.thumb_src,{headers:H});fs.writeFileSync(path.join(TH,id+'.jpg'),Buffer.from(await r.arrayBuffer()));thumb='/thumbs/'+id+'.jpg'}catch{}}
  const it={id,type,title:b.title||caption.slice(0,70)||('Preset @'+creator),caption,creator,creator_name:t.creator_name,tiktok_url:t.tiktok_url,video_id:t.video_id,preset_url:b.preset,thumb,added:new Date().toISOString()};
  d.templates.unshift(it);save(d);return it}

http.createServer(async(req,res)=>{
  const p=new URL(req.url,'http://x').pathname,M=req.method;
  const out=(c,o)=>{res.writeHead(c,{'content-type':'application/json',...CORS});res.end(JSON.stringify(o))};
  if(M==='OPTIONS'){res.writeHead(204,CORS);return res.end()}
  try{
    if(p.startsWith('/api/')){
      const d=load(),b=(M==='POST')?await body(req):{};let m;
      if(p==='/api/login/owner'){if(!OU||!OP||b.user!==OU||b.pass!==OP)return out(401,{error:'Username atau password owner salah.'});return out(200,{token:sign({r:'owner',exp:Date.now()+30*864e5})})}
      if(p==='/api/login/key'){const k=d.keys.find(x=>x.code===String(b.key||'').trim().toUpperCase());if(!k)return out(404,{error:'Key tidak valid.'});activate(k);save(d);if(!keyOk(k))return out(403,{error:'Key sudah habis masa berlaku.'});return out(200,{token:sign({r:'key',k:k.code,exp:Date.now()+30*864e5})})}
      if(p==='/api/login/google'){
        if(!GID)return out(500,{error:'Server belum diatur GOOGLE_CLIENT_ID.'});
        const g=await(await fetch('https://oauth2.googleapis.com/tokeninfo?id_token='+encodeURIComponent(b.id_token||''))).json();
        if(!g.email||g.aud!==GID)return out(401,{error:'Login Google gagal.'});
        d.users[g.email]=d.users[g.email]||{name:g.name||g.email,d:'',n:0};save(d);
        return out(200,{token:sign({r:'g',e:g.email,exp:Date.now()+30*864e5})})}
      const c=who(req,d);if(!c)return out(401,{error:'Sesi habis. Silakan login lagi.'});
      if(p==='/api/me')return out(200,me(c));
      if(p==='/api/key/activate'){
        if(!c.u)return out(400,{error:'Hanya untuk akun Google.'});
        const k=d.keys.find(x=>x.code===String(b.key||'').trim().toUpperCase());if(!k)return out(404,{error:'Key tidak valid.'});
        activate(k);if(!keyOk(k)){save(d);return out(403,{error:'Key sudah habis masa berlaku.'})}
        c.u.key=k.code;save(d);return out(200,me(who(req,d)))}
      if(p==='/api/templates'&&M==='GET')return out(200,d.templates.map(pub));
      if(m=p.match(/^\/api\/templates\/(\w+)$/)){
        if(M==='GET'){const x=d.templates.find(i=>i.id===m[1]);return x?out(200,pub(x)):out(404,{error:'Preset tidak ditemukan.'})}}
      if(m=p.match(/^\/api\/use\/(\w+)$/)){
        const x=d.templates.find(i=>i.id===m[1]);if(!x)return out(404,{error:'Preset tidak ditemukan.'});
        if(c.role==='free'){if(c.u.d!==today()){c.u.d=today();c.u.n=0}if(c.u.n>=LIMIT)return out(429,{error:'limit'});c.u.n++;save(d)}
        return out(200,{preset_url:x.preset_url,left:c.role==='free'?LIMIT-c.u.n:null})}
      if(c.role!=='owner')return out(403,{error:'Khusus owner.'});
      if(p==='/api/templates'&&M==='POST')return out(200,pub(await add(b,d)));
      if(m=p.match(/^\/api\/templates\/(\w+)$/)){if(M==='DELETE'){d.templates=d.templates.filter(i=>i.id!==m[1]);save(d);try{fs.unlinkSync(path.join(TH,m[1]+'.jpg'))}catch{}return out(200,{ok:1})}}
      if(p==='/api/keys'&&M==='GET')return out(200,d.keys);
      if(p==='/api/keys'&&M==='POST'){const h=()=>crypto.randomBytes(2).toString('hex').toUpperCase();const k={code:`PRM-${h()}-${h()}`,days:+b.days||0,created:Date.now(),activated:null,expires:null};d.keys.unshift(k);save(d);return out(200,k)}
      if(m=p.match(/^\/api\/keys\/([\w-]+)$/)){if(M==='DELETE'){d.keys=d.keys.filter(k=>k.code!==m[1]);save(d);return out(200,{ok:1})}}
      return out(404,{error:'Tidak ditemukan'})}
    let f=p==='/'?'/index.html':p,root=WWW;if(f.startsWith('/thumbs/')){root=TH;f=f.slice(7)}
    f=path.join(root,path.normalize(f));
    if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end('404')}
    res.writeHead(200,{'content-type':MT[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
  }catch(e){out(400,{error:e.message})}
}).listen(PORT,()=>console.log('Buka http://localhost:'+PORT+(OU&&OP?'':'  | PERINGATAN: OWNER_USER/OWNER_PASS belum diset, login owner nonaktif')));
