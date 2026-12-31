'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {WebSocketServer}=require('ws'),{Rooms}=require('./rooms.cjs');
const port=Number(process.env.PORT||8787),dataDir=process.env.DATA_DIR||path.join(__dirname,'data');
fs.mkdirSync(dataDir,{recursive:true});const file=path.join(dataDir,'rooms.json');
const manager=new Rooms({persist(data){try{fs.writeFileSync(file+'.tmp',JSON.stringify(data),{mode:0o600});fs.renameSync(file+'.tmp',file);}catch(e){console.error('Room persistence failed:',e.code);}}});
if(fs.existsSync(file))manager.restore(JSON.parse(fs.readFileSync(file,'utf8')));
const allowed=(process.env.ALLOWED_ORIGINS||'https://luhook33-prog.github.io,http://localhost:8765,http://127.0.0.1:8765').split(',');
const publicFiles=new Set(['index.html','style.css','side.css','side-layout.js','physics.js','ai.js','ball-renderer.js','shot-effects.js','shot-effects.css','smart-assist.js','game-audio.js','app.js','online-room.js','online-room.css','online-config.js']);
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/health'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({ok:true,protocol:1}));return;}
  const name=pathname==='/'?'index.html':pathname.slice(1);
  if(!publicFiles.has(name)){res.writeHead(404);res.end('Not found');return;}
  if(name==='online-config.js'){res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store'});res.end("window.QINGTAI_ROOM_SERVER=location.origin.replace(/^http/,'ws')+'/rooms';");return;}
  const disk=path.join(__dirname,'..',name);if(!fs.existsSync(disk)){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':name.endsWith('.js')?'application/javascript':name.endsWith('.css')?'text/css':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'});fs.createReadStream(disk).pipe(res);
});
const wss=new WebSocketServer({noServer:true,maxPayload:4096});
server.on('upgrade',(req,socket,head)=>{
  const origin=req.headers.origin;
  // Same-host frontend or the explicitly configured GitHub Pages origin.
  let sameHost=false;try{sameHost=new URL(origin).host===req.headers.host;}catch(_){}
  if(req.url!=='/rooms'||(!allowed.includes(origin)&&!sameHost)||wss.clients.size>=500){socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');socket.destroy();return;}
  wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws));
});
wss.on('connection',ws=>{
  ws.alive=true;ws.budget=30;ws.windowStart=Date.now();ws.joins=0;ws.on('pong',()=>ws.alive=true);
  ws.on('message',data=>{try{if(Date.now()-ws.windowStart>10000){ws.budget=30;ws.joins=0;ws.windowStart=Date.now();}if(--ws.budget<0){ws.close(1008,'Too many requests');return;}const m=JSON.parse(data.toString());if(['create','join','resume'].includes(m?.type)&&++ws.joins>5){manager.fail(ws,'操作过快，请稍后再试');return;}manager.handle(ws,m);}catch(e){manager.fail(ws,'请求无法处理');}});
  ws.on('close',()=>manager.disconnect(ws));ws.on('error',()=>{});
});
let last=performance.now();const timer=setInterval(()=>{const now=performance.now();manager.tick(Math.min(.1,(now-last)/1000));last=now;},16);
const heartbeat=setInterval(()=>{for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue;}ws.alive=false;ws.ping();}},15000);
server.listen(port,'0.0.0.0',()=>console.log('QingTai rooms listening on port '+port));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{clearInterval(timer);clearInterval(heartbeat);manager.save();for(const ws of wss.clients)ws.close(1001,'Restarting');server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),1500).unref();});
