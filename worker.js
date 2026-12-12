const json=(b,status=200)=>new Response(JSON.stringify(b),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
async function onRequest({request,env}){
 if(!env.DB)return json({error:'DB binding নেই'},500);
 const u=new URL(request.url),path=u.pathname,m=request.method;
 await env.DB.batch([env.DB.prepare('CREATE TABLE IF NOT EXISTS site(id INTEGER PRIMARY KEY,data TEXT)'),env.DB.prepare('CREATE TABLE IF NOT EXISTS img(id TEXT PRIMARY KEY,type TEXT,data TEXT)')]);
 if(path=='/api/img'&&m=='GET'){const r=await env.DB.prepare('SELECT type,data FROM img WHERE id=?').bind(u.searchParams.get('id')).first();
  if(!r)return new Response('Not found',{status:404});
  return new Response(Uint8Array.from(atob(r.data),c=>c.charCodeAt(0)),{headers:{'content-type':r.type,'x-content-type-options':'nosniff','cache-control':'public,max-age=31536000'}})}
 if(path!='/api/content')return json({error:'Not found'},404);
 const sent=request.headers.get('authorization'),admin=!!env.ADMIN_PASSWORD&&sent===encodeURIComponent(env.ADMIN_PASSWORD);
 if(sent&&!admin)return json({error:'ভুল পাসওয়ার্ড'},401);
 const row=await env.DB.prepare('SELECT data FROM site WHERE id=1').first(),live=row?JSON.parse(row.data):null;
 if(m=='GET'){if(live&&!admin)live.posts=live.posts.filter(p=>p.status=='published');return json(live)}
 if(m!='PUT'||!admin)return json({error:'অনুমতি নেই'},401);
 const d=await request.json();
 if(live&&live.rev!==d.rev&&!u.searchParams.has('force'))return json({error:'conflict'},409);
 d.rev=(live?.rev||d.rev||0)+1;
 for(const p of d.posts){const x=/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(p.image||'');if(!x)continue;
  const id=crypto.randomUUID();await env.DB.prepare('INSERT INTO img VALUES(?,?,?)').bind(id,x[1],x[2]).run();p.image='/api/img?id='+id}
 await env.DB.prepare('INSERT OR REPLACE INTO site VALUES(1,?)').bind(JSON.stringify(d)).run();
 return json(d)}

export default {
 fetch(request,env){
  return new URL(request.url).pathname.startsWith('/api/')?onRequest({request,env}):env.ASSETS.fetch(request);
 }
};
