const assert=require('node:assert/strict'),WebSocket=require('../server/node_modules/ws');
(async()=>{
 const base='http://localhost:8787';
 assert.equal((await fetch(base+'/health')).status,200);
 for(const path of ['/server/data/rooms.json','/server/index.cjs','/ONLINE_DEPLOYMENT.md'])assert.equal((await fetch(base+path)).status,404);
 await new Promise((resolve,reject)=>{const ws=new WebSocket('ws://localhost:8787/rooms',{origin:'https://unapproved.example'});ws.on('unexpected-response',(_,res)=>{try{assert.equal(res.statusCode,403);res.resume();resolve();}catch(e){reject(e);}});ws.on('open',()=>{ws.close();reject(new Error('Origin should be rejected'));});ws.on('error',()=>{});});
 await new Promise((resolve,reject)=>{const ws=new WebSocket('ws://localhost:8787/rooms',{origin:base});ws.on('open',()=>ws.send(JSON.stringify({type:'create',protocol:0})));ws.on('message',raw=>{try{const m=JSON.parse(raw);assert.equal(m.type,'error');assert.match(m.message,/版本/);ws.close();resolve();}catch(e){reject(e);}});ws.on('error',reject);});
 console.log('PASS health, private file isolation, origin allowlist, protocol version guard');
})().catch(e=>{console.error(e);process.exitCode=1;});
