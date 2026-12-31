const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]);
const gameUrl=process.argv[3]||'http://localhost:8787/';
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const contexts=await Promise.all([browser.newContext({viewport:{width:960,height:330},isMobile:true,hasTouch:true}),browser.newContext({viewport:{width:960,height:330},isMobile:true,hasTouch:true}),browser.newContext()]);
 const pages=await Promise.all(contexts.map(c=>c.newPage())),[a,b,c]=pages,errors=[];
 for(const p of pages){p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>{const Native=window.WebSocket;window.WebSocket=class extends Native{constructor(...args){super(...args);this.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.type==='result')window.lastRoomResult=m.state;});}};});await p.goto(gameUrl);}
 await a.locator('#friendRoomsBtn').click();await a.locator('#createRoom').click();await a.waitForFunction(()=>FriendRooms.net.active&&FriendRooms.net.connected);await a.screenshot({path:'review-online-dialog-landscape.png'});await a.setViewportSize({width:390,height:844});await a.screenshot({path:'review-online-dialog-portrait.png'});assert.equal(await a.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await a.setViewportSize({width:960,height:330});const code=await a.locator('#roomNumber').textContent();assert.match(code,/^\d{6}$/);assert(await a.locator('#shootBtn').isDisabled());
 await b.locator('#friendRoomsBtn').click();await b.locator('#roomCode').fill(code);await b.locator('#joinRoom').click();await b.waitForFunction(()=>FriendRooms.net.active&&FriendRooms.net.connected);
 for(const p of [a,b])await p.locator('#closeFriendRooms').click();
 await a.waitForFunction(()=>!document.getElementById('shootBtn').disabled);assert(await b.locator('#shootBtn').isDisabled());assert(await a.locator('#opponent').isDisabled());
 await c.locator('#friendRoomsBtn').click();await c.locator('#roomCode').fill(code);await c.locator('#joinRoom').click();await c.waitForFunction(()=>document.querySelector('#roomStatus').textContent.includes('两人'));
 await a.screenshot({path:'review-online-room.png'});
 // A low-power miss transfers the turn and awards a kitchen free ball.
 await a.locator('#power').evaluate(el=>{el.value='5';el.dispatchEvent(new Event('input',{bubbles:true}));});await a.locator('#shootBtn').tap();
 await a.waitForFunction(()=>FriendRooms.net.moving);await b.reload();await b.waitForFunction(()=>FriendRooms.net.active&&FriendRooms.net.connected);
 await a.waitForFunction(()=>!FriendRooms.net.moving,null,{timeout:35000});await b.waitForFunction(()=>!FriendRooms.net.moving,null,{timeout:35000});
 assert.deepEqual(await a.evaluate(()=>lastRoomResult),await b.evaluate(()=>lastRoomResult));assert.equal(await a.locator('#shotCount').textContent(),await b.locator('#shotCount').textContent());assert(await a.locator('#shootBtn').isDisabled());
 const table=await b.locator('#table').boundingBox(),x=table.x+(245+62)*table.width/1124,y=table.y+(250+62)*table.height/624;
 await b.touchscreen.tap(x,y);await b.waitForTimeout(100);await b.touchscreen.tap(x,y);await b.waitForTimeout(100);await b.touchscreen.tap(x,y);await b.waitForFunction(()=>!document.querySelector('#shootBtn').disabled);assert(await a.locator('#shootBtn').isDisabled());
 // A disconnect pauses the next shot; restoring the browser connection resumes the seat.
 await contexts[0].setOffline(true);await a.reload().catch(()=>{});await b.waitForFunction(()=>!FriendRooms.net.players.every(Boolean),null,{timeout:35000});assert(await b.locator('#shootBtn').isDisabled());
 await contexts[0].setOffline(false);await a.goto(gameUrl);await a.waitForFunction(()=>FriendRooms.net.connected);await b.waitForFunction(()=>!document.querySelector('#shootBtn').disabled);
 await b.locator('#friendRoomsBtn').click();await b.locator('#leaveRoom').click();await a.waitForFunction(()=>!FriendRooms.net.active);assert(await a.locator('#opponent').isEnabled());assert.deepEqual(errors,[]);
 console.log('PASS two-browser room creation/join, full room, turn lock, synced shot/foul, reload in motion, free-ball placement, disconnect/reconnect, leave and local restoration');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
