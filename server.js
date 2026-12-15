const http=require('http'),fs=require('fs'),path=require('path');
const PORT=process.env.PORT||3000,PASS=process.env.ADMIN_PASS||'admin';
const DB=path.join(__dirname,'data.json'),PUB=path.join(__dirname,'public');
fs.mkdirSync(path.join(PUB,'thumbs'),{recursive:true});
const load=()=>{try{return JSON.parse(fs.readFileSync(DB,'utf8'))}catch{return[]}};
const save=d=>fs.writeFileSync(DB,JSON.stringify(d,null,1));
const H={'user-agent':'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'};
const MT={'.html':'text/html;charset=utf-8','.css':'text/css','.jpg':'image/jpeg'};
const send=(res,c,o)=>{res.writeHead(c,{'content-type':'application/json'});res.end(JSON.stringify(o))};

async function fromTikTok(url){
  const r=await fetch(url,{headers:H,redirect:'follow'});
  const u=r.url.split('?')[0];
  const o=await(await fetch('https://www.tiktok.com/oembed?url='+encodeURIComponent(u),{headers:H})).json();
  return{tiktok_url:u,video_id:(u.match(/video\/(\d+)/)||[])[1]||'',caption:o.title||'',
    creator:o.author_unique_id||(o.author_url||'').split('@')[1]||'',creator_name:o.author_name||'',thumb_src:o.thumbnail_url||''};
}

async function add(b){
  if(!/^https?:\/\//.test(b.tiktok||'')||!/^https?:\/\//.test(b.preset||''))throw Error('Link TikTok dan link preset wajib diisi.');
  let t={tiktok_url:b.tiktok,video_id:'',caption:'',creator:'',creator_name:'',thumb_src:''};
  try{t=await fromTikTok(b.tiktok)}catch(e){}
  const creator=(b.creator||t.creator||'').replace(/^@/,'');
  if(!creator)throw Error('Username TikTok tidak terbaca otomatis. Isi kolom Username TikTok.');
  const caption=b.caption||t.caption;
  const host=new URL(b.preset).hostname;
  const type=/alightmotion/.test(host)?'am':/capcut/.test(host)?'capcut':(b.type||'am');
  const id=Date.now().toString(36);
  let thumb='';
  if(t.thumb_src){try{const r=await fetch(t.thumb_src,{headers:H});
    fs.writeFileSync(path.join(PUB,'thumbs',id+'.jpg'),Buffer.from(await r.arrayBuffer()));thumb='/thumbs/'+id+'.jpg'}catch{}}
  const item={id,type,title:b.title||caption.slice(0,70)||('Preset @'+creator),caption,creator,creator_name:t.creator_name,
    tiktok_url:t.tiktok_url,video_id:t.video_id,preset_url:b.preset,thumb,added:new Date().toISOString()};
  const d=load();d.unshift(item);save(d);return item;
}

http.createServer(async(req,res)=>{
  const p=new URL(req.url,'http://x').pathname;
  try{
    if(p.startsWith('/api/')){
      const m=p.match(/^\/api\/templates(?:\/(\w+))?$/);
      if(!m)return send(res,404,{error:'Tidak ditemukan'});
      if(req.method==='GET'){const d=load();if(!m[1])return send(res,200,d);
        const x=d.find(i=>i.id===m[1]);return x?send(res,200,x):send(res,404,{error:'Tidak ditemukan'})}
      if(req.headers['x-admin']!==PASS)return send(res,401,{error:'Password admin salah.'});
      if(req.method==='POST'){let s='';for await(const c of req)s+=c;return send(res,200,await add(JSON.parse(s||'{}')))}
      if(req.method==='DELETE'&&m[1]){save(load().filter(i=>i.id!==m[1]));
        try{fs.unlinkSync(path.join(PUB,'thumbs',m[1]+'.jpg'))}catch{}return send(res,200,{ok:1})}
      return send(res,405,{error:'Method tidak didukung'});
    }
    let f=p==='/'||p.startsWith('/t/')?'index.html':p==='/admin'?'admin.html':p;
    f=path.join(PUB,path.normalize(f));
    if(!f.startsWith(PUB)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end('404')}
    res.writeHead(200,{'content-type':MT[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
  }catch(e){send(res,400,{error:e.message})}
}).listen(PORT,()=>console.log('Buka http://localhost:'+PORT+'  | admin: /admin  | password: '+PASS));
