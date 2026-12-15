const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {execFile}=require('child_process');
const PORT=process.env.PORT||3000,OU=process.env.OWNER_USER||'',OP=process.env.OWNER_PASS||'';
const WWW=path.join(__dirname,'..','www'),TH=path.join(__dirname,'thumbs'),DB=path.join(__dirname,'data.json'),SF=path.join(__dirname,'secret.txt');
const H={'user-agent':'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'};
const MT={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.jpg':'image/jpeg'};
fs.mkdirSync(TH,{recursive:true});
let SEC;try{SEC=fs.readFileSync(SF,'utf8')}catch{SEC=crypto.randomBytes(32).toString('hex');fs.writeFileSync(SF,SEC)}
const load=()=>{try{const d=JSON.parse(fs.readFileSync(DB,'utf8'));return Object.assign({templates:[],sources:[]},Array.isArray(d)?{templates:d}:d)}catch{return{templates:[],sources:[]}}};
const save=d=>fs.writeFileSync(DB,JSON.stringify(d,null,1));
const mac=p=>crypto.createHmac('sha256',SEC).update(p).digest('base64url');
const sign=o=>{const p=Buffer.from(JSON.stringify(o)).toString('base64url');return p+'.'+mac(p)};
const unsign=t=>{try{const[p,s]=t.split('.');if(s!==mac(p))return;const o=JSON.parse(Buffer.from(p,'base64url'));return o.exp>Date.now()?o:undefined}catch{}};
const live=x=>x.status!=='pending';
const body=async req=>{let s='';for await(const c of req)s+=c;try{return JSON.parse(s||'{}')}catch{return{}}};
async function fromTikTok(url){
  const r=await fetch(url,{signal:AbortSignal.timeout(15000),headers:H,redirect:'follow'});const u=r.url.split('?')[0];
  const o=await(await fetch('https://www.tiktok.com/oembed?url='+encodeURIComponent(u),{signal:AbortSignal.timeout(15000),headers:H})).json();
  return{tiktok_url:u,video_id:(u.match(/video\/(\d+)/)||[])[1]||'',caption:o.title||'',creator:o.author_unique_id||(o.author_url||'').split('@')[1]||'',creator_name:o.author_name||'',thumb_src:o.thumbnail_url||''}}
const PRESET_HOST=/alightmotion|capcut|drive\.google|mediafire|mega\.nz/;
const findPreset=s=>((s||'').match(/https?:\/\/[^\s"'<>]+/g)||[]).find(u=>{try{return PRESET_HOST.test(new URL(u).hostname)}catch{}});
async function add(b){
  if(!/^https?:\/\//.test(b.tiktok||''))throw Error('Link video TikTok tidak valid.');
  let t={tiktok_url:b.tiktok,video_id:'',caption:'',creator:'',creator_name:'',thumb_src:''};
  try{t=await fromTikTok(b.tiktok)}catch{}
  if(t.video_id&&load().templates.some(x=>x.video_id===t.video_id))throw Error('Video ini sudah ada.');
  const creator=(b.creator||t.creator||'').replace(/^@/,'');
  if(!creator)throw Error('Username TikTok tidak terbaca otomatis. Isi kolom Username TikTok.');
  const caption=b.caption||t.caption,id=Date.now().toString(36)+Math.random().toString(36).slice(2,5);
  const preset=(b.preset||findPreset(caption)||'').trim();
  if(preset&&!/^https?:\/\//.test(preset))throw Error('Link preset tidak valid.');
  const type=/alightmotion/.test(preset)?'am':/capcut\.com/.test(preset)?'capcut':(b.type||(/capcut/i.test(caption)?'capcut':'am'));
  let thumb='';
  if(t.thumb_src){try{const r=await fetch(t.thumb_src,{signal:AbortSignal.timeout(15000),headers:H});fs.writeFileSync(path.join(TH,id+'.jpg'),Buffer.from(await r.arrayBuffer()));thumb='/thumbs/'+id+'.jpg'}catch{}}
  const it={id,type,status:preset?'live':'pending',title:b.title||caption.slice(0,70)||('Preset @'+creator),caption,creator,creator_name:t.creator_name,tiktok_url:t.tiktok_url,video_id:t.video_id,preset_url:preset,thumb,added:new Date().toISOString()};
  const d=load();d.templates.unshift(it);save(d);return it}
let syncing=false;
const ytd=a=>new Promise((ok,no)=>execFile('yt-dlp',a,{maxBuffer:5e7,timeout:120000},(e,o)=>e?no(e.code==='ENOENT'?Error('yt-dlp belum terpasang (jalankan: pip install yt-dlp).'):e):ok(o)));
async function sync(){
  if(syncing)return{busy:true};syncing=true;const r={added:0,pending:0,errors:[]};
  try{for(const s of load().sources){
    try{
      const j=JSON.parse(await ytd(['--flat-playlist','-J','--playlist-end','15',s.type==='user'?'https://www.tiktok.com/@'+s.value:'https://www.tiktok.com/tag/'+s.value]));
      for(const e of j.entries||[]){
        const u=e.url||(e.id&&`https://www.tiktok.com/@${s.value}/video/${e.id}`);
        if(!u||load().templates.some(t=>t.video_id===String(e.id)))continue;
        try{const it=await add({tiktok:u});it.status==='pending'?r.pending++:r.added++}catch{}}
    }catch(e){r.errors.push((s.type==='user'?'@':'#')+s.value+': '+String(e.message).slice(0,80))}
  }}finally{syncing=false}
  return r}
http.createServer(async(req,res)=>{
  const p=new URL(req.url,'http://x').pathname,M=req.method;
  const out=(c,o)=>{res.writeHead(c,{'content-type':'application/json'});res.end(JSON.stringify(o))};
  try{
    if(p.startsWith('/api/')){
      const d=load(),b=M==='POST'?await body(req):{};let m;
      if(p==='/api/login'&&M==='POST'){if(!OU||!OP||b.user!==OU||b.pass!==OP)return out(401,{error:'Username atau password salah.'});return out(200,{token:sign({r:'owner',exp:Date.now()+30*864e5})})}
      if(M==='GET'&&p==='/api/templates')return out(200,d.templates.filter(live));
      if(M==='GET'&&(m=p.match(/^\/api\/templates\/(\w+)$/))){const x=d.templates.find(i=>i.id===m[1]);return x&&live(x)?out(200,x):out(404,{error:'Preset tidak ditemukan.'})}
      const o=unsign((req.headers.authorization||'').slice(7));
      if(!o||o.r!=='owner')return out(401,{error:'Login owner diperlukan.'});
      if(p==='/api/templates'&&M==='POST')return out(200,await add(b));
      if(m=p.match(/^\/api\/templates\/(\w+)$/)){if(M==='DELETE'){d.templates=d.templates.filter(i=>i.id!==m[1]);save(d);try{fs.unlinkSync(path.join(TH,m[1]+'.jpg'))}catch{}return out(200,{ok:1})}}
      if(p==='/api/bulk'&&M==='POST'){const L=[...new Set(String(b.text||'').match(/https?:\/\/\S+/g)||[])].slice(0,40);const r={added:0,pending:0,skipped:0,failed:[]};
        for(const u of L){try{const it=await add({tiktok:u});it.status==='pending'?r.pending++:r.added++}catch(e){/sudah ada/i.test(e.message)?r.skipped++:r.failed.push(u.slice(0,50)+' - '+e.message)}}
        return out(200,r)}
      if(p==='/api/pending'&&M==='GET')return out(200,d.templates.filter(x=>!live(x)));
      if(m=p.match(/^\/api\/complete\/(\w+)$/)){if(M==='POST'){const x=d.templates.find(i=>i.id===m[1]);if(!x)return out(404,{error:'Tidak ditemukan.'});
        if(!/^https?:\/\//.test(b.preset||''))return out(400,{error:'Link preset tidak valid.'});
        x.preset_url=b.preset.trim();x.type=/alightmotion/.test(x.preset_url)?'am':/capcut\.com/.test(x.preset_url)?'capcut':(b.type||x.type);x.status='live';save(d);return out(200,x)}}
      if(p==='/api/sources'&&M==='GET')return out(200,d.sources);
      if(p==='/api/sources'&&M==='POST'){const ty=b.type==='tag'?'tag':'user';const v=String(b.value||'').trim().replace(/^.*tiktok\.com\/(@|tag\/)/,'').replace(/^[@#]/,'').split(/[/?]/)[0];
        if(!/^[\w.]+$/.test(v))return out(400,{error:'Nama akun atau hashtag tidak valid.'});
        if(d.sources.some(x=>x.type===ty&&x.value===v))return out(400,{error:'Sumber sudah ada.'});
        d.sources.push({id:Date.now().toString(36),type:ty,value:v});save(d);return out(200,d.sources)}
      if(m=p.match(/^\/api\/sources\/(\w+)$/)){if(M==='DELETE'){d.sources=d.sources.filter(x=>x.id!==m[1]);save(d);return out(200,{ok:1})}}
      if(p==='/api/sync'&&M==='POST')return out(200,await sync());
      return out(404,{error:'Tidak ditemukan'})}
    let f=p==='/'||p.startsWith('/t/')?'/index.html':p==='/admin'?'/admin.html':p,root=WWW;
    if(f.startsWith('/thumbs/')){root=TH;f=f.slice(7)}
    f=path.join(root,path.normalize(f));
    if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end('404')}
    res.writeHead(200,{'content-type':MT[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
  }catch(e){out(400,{error:e.message})}
}).listen(PORT,()=>console.log('Buka http://localhost:'+PORT+'  | admin: /admin'+(OU&&OP?'':'  | PERINGATAN: OWNER_USER/OWNER_PASS belum diset, login admin nonaktif')));
const SH=+(process.env.SYNC_HOURS||6);if(SH>0)setInterval(()=>sync().catch(()=>{}),SH*36e5);
