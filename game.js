(() => {
  'use strict';
  const canvas = document.getElementById('world');
  const ctx = canvas.getContext('2d');
  const mapCanvas = document.getElementById('mapCanvas');
  const mctx = mapCanvas.getContext('2d');
  const stage = document.getElementById('stage');
  const SIZE = 38, TW = 36, TH = 18;
  const plot = { x: 19, y: 7, w: 9, h: 9 };
  const player = { x: 16.5, y: 17.5, moving: false, face: 1, step: 0 };
  const keys = new Set();
  const inventory = { gold: 125, wood: 18, stone: 12 };
  let resources = [], decorations = [], house = null, buildMode = false, hoverTile = null;
  let mouse = { x: 0, y: 0 }, clickTarget = null, lastTime = 0, toastTimer, miniVisible = true, journalVisible = true;
  let moveGoal = null, frame = 0, soundOn = true;
  const seeded = (n) => { let t = Math.sin(n * 127.1 + 311.7) * 43758.5453; return t - Math.floor(t); };
  function insidePlot(x, y) { return x >= plot.x && x < plot.x + plot.w && y >= plot.y && y < plot.y + plot.h; }
  function isWater(x, y) { return (x > 28 && y < 15 && (x - 29) * (x - 29) / 38 + (y - 8) * (y - 8) / 31 < 1) || (x < 4 && y > 27); }
  function isPath(x, y) { return Math.abs(y - (21 - (x - 15) * .32)) < .72 && x > 10 && x < 24; }
  function setupWorld() {
    resources = [];
    for (let y = 2; y < SIZE - 2; y++) for (let x = 2; x < SIZE - 2; x++) {
      const r = seeded(x * 47 + y * 113);
      if (insidePlot(x, y) || isWater(x, y) || Math.hypot(x - player.x, y - player.y) < 3.1) continue;
      if (r > .92 && x < 18 || r > .965) resources.push({ x: x + .5, y: y + .5, type: 'tree', alive: true, size: .8 + seeded(x + y * 9) * .34 });
      else if (r < .018) resources.push({ x: x + .5, y: y + .5, type: 'rock', alive: true, size: .75 + seeded(x * 7 + y) * .3 });
    }
    // A few guaranteed gathering spots beside the trail.
    [[13,17,'tree'],[12,22,'tree'],[17,22,'rock'],[26,17,'rock'],[10,18,'tree'],[25,19,'tree']].forEach(([x,y,type]) => resources.push({x:x+.5,y:y+.5,type,alive:true,size:1}));
    decorations = [];
  }
  setupWorld();
  function resize() { const r = stage.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2); canvas.width = Math.max(1, Math.round(r.width * dpr)); canvas.height = Math.max(1, Math.round(r.height * dpr)); canvas.style.width = r.width + 'px'; canvas.style.height = r.height + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  window.addEventListener('resize', resize); resize();
  function project(x, y) { const w = canvas.clientWidth || stage.clientWidth, h = canvas.clientHeight || stage.clientHeight; return { x: w / 2 + (x - player.x - y + player.y) * TW / 2, y: h * .51 + (x - player.x + y - player.y) * TH / 2 }; }
  function inverse(sx, sy) { const w = canvas.clientWidth || stage.clientWidth, h = canvas.clientHeight || stage.clientHeight; const dx = (sx - w / 2) / (TW / 2), dy = (sy - h * .51) / (TH / 2); return { x: player.x + player.y + (dx + dy) / 2, y: player.y - player.x + (dy - dx) / 2 }; }
  function poly(points, fill, stroke, width=1) { ctx.beginPath(); points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y)); ctx.closePath(); if(fill){ctx.fillStyle=fill;ctx.fill()} if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()} }
  function diamond(x,y,color,stroke) { const p=project(x,y); poly([{x:p.x,y:p.y-TH/2},{x:p.x+TW/2,y:p.y},{x:p.x,y:p.y+TH/2},{x:p.x-TW/2,y:p.y}],color,stroke); }
  function ellipse(x,y,rx,ry,color) { ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill(); }
  function drawGround() {
    const cx=player.x, cy=player.y;
    for(let y=Math.max(0,Math.floor(cy-23));y<Math.min(SIZE,cy+23);y++) for(let x=Math.max(0,Math.floor(cx-24));x<Math.min(SIZE,cx+24);x++) {
      const p=project(x+.5,y+.5); if(p.x < -60 || p.x > canvas.clientWidth+60 || p.y < -55 || p.y > canvas.clientHeight+55) continue;
      if(isWater(x+.5,y+.5)) { const wave=Math.sin(frame*.0014+x*2+y)*.035; diamond(x+.5,y+.5,`hsl(197 38% ${34+wave*100}%)`,'rgba(172,208,197,.10)'); continue; }
      let hue=seeded(x*17+y*37), color=isPath(x+.5,y+.5)?`hsl(${35+hue*8} 30% ${46+hue*8}%)`:`hsl(${105+hue*9} ${26+hue*13}% ${35+hue*8}%)`;
      if(insidePlot(x,y)) color=`hsl(${104+hue*7} 31% ${40+hue*6}%)`;
      diamond(x+.5,y+.5,color,insidePlot(x,y)?'rgba(208,214,157,.09)':'rgba(219,229,174,.055)');
      // Grass flecks and trail stones add a hand-painted texture.
      const flecks=insidePlot(x,y)?0:seeded(x*89+y*131);
      if(flecks>.66 && !isPath(x+.5,y+.5)) { const fx=p.x+(seeded(x+3*y)-.5)*22, fy=p.y+(seeded(y+8*x)-.5)*8; ctx.strokeStyle='rgba(222,226,166,.22)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(fx,fy+2);ctx.lineTo(fx+2,fy-1);ctx.stroke(); }
    }
    // Shimmering water ribbons.
    ctx.save();ctx.globalAlpha=.2;ctx.strokeStyle='#b6d2cb';ctx.lineWidth=1;
    for(let i=0;i<7;i++){let x=project(30+i*.52,8+i*.78), shift=Math.sin(frame*.001+i)*6;ctx.beginPath();ctx.moveTo(x.x-8+shift,x.y);ctx.lineTo(x.x+8+shift,x.y-3);ctx.stroke()}ctx.restore();
    drawPlotFence();
  }
  function drawPlotFence(){
    for(let x=plot.x;x<plot.x+plot.w;x++) for(const y of [plot.y,plot.y+plot.h]) fencePost(x+.5,y);
    for(let y=plot.y;y<plot.y+plot.h;y++) for(const x of [plot.x,plot.x+plot.w]) fencePost(x,y+.5);
    // Gate opens toward the winding path.
    const g=project(plot.x+4.5,plot.y+plot.h);ctx.strokeStyle='#75583d';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(g.x-10,g.y-1);ctx.lineTo(g.x-3,g.y-7);ctx.moveTo(g.x+4,g.y-7);ctx.lineTo(g.x+11,g.y-1);ctx.stroke();
  }
  function fencePost(x,y){const p=project(x,y);ctx.fillStyle='#73583d';ctx.fillRect(p.x-2,p.y-8,4,9);ctx.fillStyle='#b89560';ctx.fillRect(p.x-3,p.y-8,6,2);}
  function drawTree(o){const p=project(o.x,o.y),s=o.size;ellipse(p.x+2,p.y-1,10*s,4*s,'rgba(20,30,21,.25)');ctx.fillStyle='#725438';ctx.beginPath();ctx.moveTo(p.x-3*s,p.y-2);ctx.lineTo(p.x-2*s,p.y-24*s);ctx.lineTo(p.x+3*s,p.y-24*s);ctx.lineTo(p.x+4*s,p.y);ctx.fill();
    const layers=[{x:0,y:-34,r:15,c:'#426c48'},{x:-8,y:-28,r:12,c:'#4d7a4d'},{x:8,y:-29,r:12,c:'#3d6846'},{x:0,y:-43,r:11,c:'#5b8753'},{x:-4,y:-38,r:8,c:'#70965b'}];layers.forEach((a,i)=>{ellipse(p.x+a.x*s,p.y+a.y*s,a.r*s,a.r*.73*s,a.c);if(i===0){ellipse(p.x-4*s,p.y-38*s,4*s,2.4*s,'#91a96a')}});
    if(o.chopping){ctx.fillStyle='#efe1a3';ctx.font='10px sans-serif';ctx.fillText('✦',p.x+12,p.y-34)}
  }
  function drawRock(o){const p=project(o.x,o.y),s=o.size;ellipse(p.x,p.y,11*s,4*s,'rgba(20,30,21,.24)');poly([{x:p.x-10*s,y:p.y-1},{x:p.x-7*s,y:p.y-11*s},{x:p.x-1*s,y:p.y-17*s},{x:p.x+7*s,y:p.y-13*s},{x:p.x+12*s,y:p.y-3},{x:p.x+5*s,y:p.y+2}], '#777e79','#a3aaa0');poly([{x:p.x-7*s,y:p.y-10*s},{x:p.x-1*s,y:p.y-17*s},{x:p.x+3*s,y:p.y-12*s},{x:p.x-1*s,y:p.y-4}], '#aeb6a9');ctx.strokeStyle='#d9d6bc66';ctx.beginPath();ctx.moveTo(p.x-1,p.y-12*s);ctx.lineTo(p.x+2,p.y-8*s);ctx.stroke()}
  function drawCottage(anchorX,anchorY,preview=false){const p=project(anchorX+2.5,anchorY+2);const x=p.x,y=p.y;ctx.save();if(preview)ctx.globalAlpha=.62;
    // Broad soft shadow.
    ellipse(x+3,y+5,55,18,'rgba(14,23,18,.34)');
    // Foundation and two visible wall planes.
    poly([{x:x-43,y:y-14},{x:x,y:y-34},{x:x+43,y:y-14},{x:x+43,y:y+16},{x:x,y:y+39},{x:x-43,y:y+16}], '#67513a');
    poly([{x:x-39,y:y-13},{x:x,y:y-33},{x:x,y:y+30},{x:x-39,y:y+10}], '#b49663','#75583b');
    poly([{x:x,y:y-33},{x:x+39,y:y-13},{x:x+39,y:y+10},{x:x,y:y+30}], '#90744e','#634b35');
    // Timber framing.
    ctx.lineWidth=3;ctx.strokeStyle='#654a32';[[x-35,y-11,x-35,y+7],[x-8,y-25,x-8,y+25],[x+9,y-28,x+9,y+24],[x+34,y-11,x+34,y+8]].forEach(a=>{ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(a[2],a[3]);ctx.stroke()});
    // Roof in two planes, with warm ridge and shingles.
    poly([{x:x-49,y:y-19},{x:x-3,y:y-50},{x:x+2,y:y-43},{x:x-40,y:y-10}], '#754938','#4d372d',2);
    poly([{x:x-3,y:y-50},{x:x+48,y:y-19},{x:x+40,y:y-10},{x:x+2,y:y-43}], '#a96243','#594035',2);
    ctx.strokeStyle='#d4935e88';ctx.lineWidth=1;for(let i=0;i<4;i++){let yy=y-43+i*6;ctx.beginPath();ctx.moveTo(x-38+i*3,yy);ctx.lineTo(x-7,yy-10+i*2);ctx.moveTo(x+5,yy-9+i*2);ctx.lineTo(x+37-i*2,yy+8);ctx.stroke()}
    // Door, lantern and window.
    poly([{x:x-9,y:y+12},{x:x,y:y+7},{x:x,y:y+30},{x:x-9,y:y+25}], '#4c3828','#d2b47a');ellipse(x-3,y+20,1.3,1.3,'#e8cf82');
    poly([{x:x+16,y:y-8},{x:x+28,y:y-2},{x:x+28,y:y+6},{x:x+16,y:y}], '#a7c0a1','#574733');ctx.strokeStyle='#74543b';ctx.beginPath();ctx.moveTo(x+22,y-5);ctx.lineTo(x+22,y+3);ctx.stroke();
    if(!preview){ellipse(x-17,y-6,3,3,'#f1d082');ctx.globalAlpha*=.35;ellipse(x-17,y-6,8,8,'#f6d778')}
    ctx.restore();
  }
  function drawTavern(){const p=project(8.5,19.5),x=p.x,y=p.y;ellipse(x,y,38,11,'#17231f55');poly([{x:x-31,y:y-10},{x,y:y-26},{x:x+30,y:y-11},{x:x+30,y:y+10},{x,y:y+26},{x:x-31,y:y+10}],'#765d40');poly([{x:x-29,y:y-10},{x,y:y-25},{x,y:y+18},{x:x-29,y:y+3}],'#96764e');poly([{x:x,y:y-25},{x:x+27,y:y-10},{x:x+27,y:y+4},{x,y:y+18}],'#785f42');poly([{x:x-37,y:y-18},{x:x-2,y:y-39},{x:x+36,y:y-18},{x:x+27,y:y-13},{x:x-2,y:y-29},{x:x-29,y:y-13}],'#714839');ctx.fillStyle='#452f28';ctx.fillRect(x-5,y-1,9,20);ctx.fillStyle='#dfbd75';ctx.font='bold 8px sans-serif';ctx.fillText('THE MOSSY MUG',x-31,y-42)}
  function drawBridge(){const a=project(30,14.2);ctx.strokeStyle='#644e39';ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(a.x-22,a.y-9);ctx.lineTo(a.x+22,a.y+9);ctx.stroke();ctx.strokeStyle='#ae8a5c';ctx.lineWidth=1;for(let i=0;i<6;i++){ctx.beginPath();ctx.moveTo(a.x-20+i*8,a.y-12+i*3.2);ctx.lineTo(a.x-18+i*8,a.y-5+i*3.2);ctx.stroke()}}
  function drawPlayer(){const p=project(player.x,player.y),bob=player.moving?Math.sin(player.step)*1.7:Math.sin(frame*.002)*.7;ellipse(p.x,p.y+1,9,4,'rgba(17,24,19,.33)');ctx.fillStyle='#47372f';ctx.fillRect(p.x-3,p.y-11+bob,3,10);ctx.fillRect(p.x+1,p.y-11+bob,3,10);poly([{x:p.x-6,y:p.y-24+bob},{x:p.x+6,y:p.y-24+bob},{x:p.x+8,y:p.y-11+bob},{x:p.x-7,y:p.y-11+bob}],'#8b5640','#513c31');ctx.fillStyle='#d2a97a';ctx.beginPath();ctx.arc(p.x,p.y-28+bob,5.2,0,Math.PI*2);ctx.fill();ctx.fillStyle='#594331';ctx.beginPath();ctx.arc(p.x,p.y-30+bob,5.4,Math.PI,Math.PI*2);ctx.fill();ctx.fillRect(p.x-5,p.y-31+bob,10,3);ctx.strokeStyle='#c7b274';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(p.x+(player.face>0?7:-7),p.y-21+bob);ctx.lineTo(p.x+(player.face>0?12:-12),p.y-13+bob);ctx.stroke();
    // A subtle selection ring keeps the adventurer legible on busy ground.
    ctx.strokeStyle='#e9d88f77';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(p.x,p.y+1,10,4,0,0,Math.PI*2);ctx.stroke();}
  function drawWorld(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;ctx.clearRect(0,0,w,h);const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#8ba47b');sky.addColorStop(.55,'#6e9164');sky.addColorStop(1,'#405e48');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);drawGround();drawBridge();
    const items=[];resources.filter(r=>r.alive).forEach(r=>items.push({depth:r.x+r.y,draw:()=>r.type==='tree'?drawTree(r):drawRock(r)}));items.push({depth:27.5,draw:drawTavern});if(house)items.push({depth:house.x+house.y+5.7,draw:()=>drawCottage(house.x,house.y)});decorations.forEach(d=>items.push({depth:d.x+d.y,draw:()=>drawDecor(d)}));items.push({depth:player.x+player.y,draw:drawPlayer});items.sort((a,b)=>a.depth-b.depth).forEach(i=>i.draw());
    if(buildMode&&hoverTile){let valid=validHouseSpot(hoverTile.x,hoverTile.y);ctx.save();ctx.globalAlpha=.45;for(let yy=0;yy<4;yy++)for(let xx=0;xx<5;xx++)diamond(hoverTile.x+xx+.5,hoverTile.y+yy+.5,valid?'rgba(205,211,143,.38)':'rgba(225,96,77,.4)',valid?'#e4d997':'#ea9385');drawCottage(hoverTile.x,hoverTile.y,true);ctx.restore();}
  }
  function drawDecor(d){const p=project(d.x,d.y);if(d.type==='lamp'){ctx.strokeStyle='#523d2b';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x,p.y-22);ctx.stroke();ctx.fillStyle='#f1d27d';ctx.fillRect(p.x-3,p.y-24,6,7);ellipse(p.x,p.y-21,8,8,'#ffdf7b55')}else{ctx.fillStyle='#7b6540';ctx.fillRect(p.x-8,p.y-6,16,5);ctx.fillRect(p.x-6,p.y-1,2,6);ctx.fillRect(p.x+5,p.y-1,2,6);}}
  function validHouseSpot(x,y){if(!Number.isFinite(x)||!Number.isFinite(y)||x<plot.x||y<plot.y||x+5>plot.x+plot.w||y+4>plot.y+plot.h)return false;for(let yy=y;yy<y+4;yy++)for(let xx=x;xx<x+5;xx++)if(isWater(xx+.5,yy+.5))return false;return true;}
  function updateUI(){document.getElementById('gold').textContent=inventory.gold;document.getElementById('wood').textContent=inventory.wood;document.getElementById('stone').textContent=inventory.stone;document.getElementById('questText').textContent=house?'Raise your roof':'Find your plot';document.getElementById('questCount').textContent=house?'1 / 1':'0 / 1';document.getElementById('questBar').style.width=house?'100%':'0%';document.getElementById('questAction').innerHTML=house?'✓ &nbsp; Cottage complete <span>✦</span>':'⌖ &nbsp; Locate my land <span>→</span>';document.getElementById('worldLabel').style.opacity=house?'.55':'.9';document.getElementById('worldLabel').innerHTML=house?'<span class="label-dot"></span><span>HEARTHWILD COTTAGE</span>':'<span class="label-dot"></span><span>YOUR HOMESTEAD</span>';document.getElementById('costWood').textContent='12';document.getElementById('costStone').textContent='8';}
  function notify(message){const el=document.createElement('div');el.className='notice';el.textContent=message;const stack=document.getElementById('toastStack');stack.appendChild(el);setTimeout(()=>{el.classList.add('fade');setTimeout(()=>el.remove(),350)},2600)}
  function toast(message){const el=document.getElementById('toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),1800)}
  function resourcesNearby(){return resources.filter(r=>r.alive&&Math.hypot(r.x-player.x,r.y-player.y)<2.5).sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y))[0]}
  function interact(){const r=resourcesNearby();if(r){r.alive=false;if(r.type==='tree'){inventory.wood+=3;notify('+3 timber · A sturdy tree felled')}else{inventory.stone+=2;notify('+2 stone · Useful for a hearth')}updateUI();return}if(house&&Math.hypot(house.x+2.5-player.x,house.y+3.5-player.y)<3.5){notify('You rest by your hearth. The vale is yours.');return}toast('Nothing close enough to interact with');}
  function openBuild(){if(house){notify('Your cottage is already standing. Make it a home!');return}document.getElementById('modalBackdrop').hidden=false;}
  function enterBuild(){document.getElementById('modalBackdrop').hidden=true;buildMode=true;stage.classList.add('build-mode');notify('Choose a clear 5 × 4 spot inside the fenced plot.');}
  function placeHouse(){if(!hoverTile)return;if(!validHouseSpot(hoverTile.x,hoverTile.y)){toast('That spot is outside your land or blocked');return}if(inventory.wood<12||inventory.stone<8){toast('You need 12 timber and 8 stone');return}inventory.wood-=12;inventory.stone-=8;house={x:hoverTile.x,y:hoverTile.y};buildMode=false;stage.classList.remove('build-mode');moveGoal=null;updateUI();notify('Your Vale Cottage is complete! Your story begins here.');}
  function canvasPoint(e){const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}
  canvas.addEventListener('pointermove',e=>{const p=canvasPoint(e);mouse=p;const tile=inverse(p.x,p.y);hoverTile={x:Math.floor(tile.x),y:Math.floor(tile.y)}});
  canvas.addEventListener('pointerdown',e=>{if(e.button!==undefined&&e.button!==0)return;const p=canvasPoint(e),world=inverse(p.x,p.y);if(buildMode){hoverTile={x:Math.floor(world.x),y:Math.floor(world.y)};placeHouse();return}const r=resources.filter(o=>o.alive&&Math.hypot(o.x-world.x,o.y-world.y)<1.0).sort((a,b)=>Math.hypot(a.x-world.x,a.y-world.y)-Math.hypot(b.x-world.x,b.y-world.y))[0];if(r){if(Math.hypot(r.x-player.x,r.y-player.y)<2.5)interact();else moveGoal={x:r.x,y:r.y};return}if(house&&Math.hypot(house.x+2.5-world.x,house.y+2-world.y)<2.8){if(Math.hypot(house.x+2.5-player.x,house.y+3.5-player.y)<3.5)notify('Welcome home, adventurer.');else moveGoal={x:house.x+2.5,y:house.y+4.5};return}if(world.x>0&&world.y>0&&world.x<SIZE&&world.y<SIZE&&!isWater(world.x,world.y))moveGoal={x:world.x,y:world.y};});
  document.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();keys.add(k);if(k==='e'||k===' ')interact();if(k==='h')openBuild();if(k==='escape'&&buildMode){buildMode=false;stage.classList.remove('build-mode');notify('Placement cancelled. Your materials are safe.')}if(k==='1'||k==='2'){document.querySelectorAll('.slot').forEach(s=>s.classList.remove('active'));document.querySelectorAll('.slot')[Number(k)-1].classList.add('active')}});
  document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur',()=>keys.clear());
  document.querySelectorAll('.touch-pad button').forEach(btn=>{const dir=btn.dataset.dir;const map={up:'w',left:'a',down:'s',right:'d'};btn.addEventListener('pointerdown',e=>{e.preventDefault();keys.add(map[dir]);btn.setPointerCapture(e.pointerId)});['pointerup','pointercancel','lostpointercapture'].forEach(name=>btn.addEventListener(name,()=>keys.delete(map[dir])))});
  document.getElementById('beginBuild').addEventListener('click',enterBuild);document.getElementById('modalClose').addEventListener('click',()=>document.getElementById('modalBackdrop').hidden=true);document.getElementById('modalBackdrop').addEventListener('click',e=>{if(e.target.id==='modalBackdrop')e.currentTarget.hidden=true});
  document.getElementById('journalToggle').addEventListener('click',()=>{journalVisible=!journalVisible;document.getElementById('questContent').hidden=!journalVisible;document.getElementById('journalToggle').textContent=journalVisible?'−':'+'});
  document.getElementById('questAction').addEventListener('click',()=>{if(!house){moveGoal={x:plot.x+4.5,y:plot.y+plot.h+1};notify('Follow the trail east to your fenced homestead.')}else notify('Your homestead is safe and sound.')});
  document.getElementById('mapToggle').addEventListener('click',()=>{miniVisible=!miniVisible;document.getElementById('miniMap').style.display=miniVisible?'block':'none'});
  document.getElementById('interactBtn').addEventListener('click',interact);document.getElementById('soundBtn').addEventListener('click',()=>{soundOn=!soundOn;document.getElementById('soundBtn').style.opacity=soundOn?'1':'.45';toast(soundOn?'Ambient sound enabled':'Ambient sound muted')});
  document.getElementById('helpBtn').addEventListener('click',()=>notify('WASD to roam · E to gather · H to build · Follow the trail to your fenced plot.'));
  document.querySelectorAll('.slot').forEach((slot,i)=>slot.addEventListener('click',()=>{if(i===3){openBuild();return}if(i===2){notify(`Pack · ${inventory.wood} timber · ${inventory.stone} stone · ${inventory.gold} gold`);return}document.querySelectorAll('.slot').forEach(s=>s.classList.remove('active'));slot.classList.add('active')}));
  document.addEventListener('pointerdown',()=>{if(document.activeElement&&document.activeElement.tagName==='BUTTON')document.activeElement.blur()});
  function update(dt){let dx=0,dy=0;if(keys.has('w')||keys.has('arrowup'))dy-=1;if(keys.has('s')||keys.has('arrowdown'))dy+=1;if(keys.has('a')||keys.has('arrowleft'))dx-=1;if(keys.has('d')||keys.has('arrowright'))dx+=1;
    if(moveGoal&&!dx&&!dy){dx=moveGoal.x-player.x;dy=moveGoal.y-player.y;if(Math.hypot(dx,dy)<.45){moveGoal=null;dx=dy=0}else{const len=Math.hypot(dx,dy);dx/=len;dy/=len}}
    const len=Math.hypot(dx,dy);player.moving=len>.01;if(player.moving){dx/=len;dy/=len;player.face=dx>=0?1:-1;let speed=dt*.0042;let nx=Math.max(1,Math.min(SIZE-1,player.x+dx*speed)),ny=Math.max(1,Math.min(SIZE-1,player.y+dy*speed));if(!isWater(nx,player.y)&&!resources.some(r=>r.alive&&Math.hypot(r.x-nx,r.y-player.y)<.48))player.x=nx;if(!isWater(player.x,ny)&&!resources.some(r=>r.alive&&Math.hypot(r.x-player.x,r.y-ny)<.48))player.y=ny;player.step+=dt*.015}
    const near=resourcesNearby();const homeNear=house&&Math.hypot(house.x+2.5-player.x,house.y+3.5-player.y)<3.5;const hint=document.getElementById('interactionHint');if(near||homeNear){hint.classList.add('visible');hint.querySelector('span').textContent=near?(near.type==='tree'?'Gather timber':'Gather stone'):'Rest by your hearth'}else hint.classList.remove('visible');
  }
  function drawMap(){const W=mapCanvas.width,H=mapCanvas.height;mctx.clearRect(0,0,W,H);mctx.fillStyle='#315544';mctx.fillRect(0,0,W,H);for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){mctx.fillStyle=isWater(x+.5,y+.5)?'#4c7f89':isPath(x+.5,y+.5)?'#ae9564':insidePlot(x,y)?'#718b59':seeded(x*17+y*37)>.88?'#496845':'#385d48';mctx.fillRect(x/SIZE*W,y/SIZE*H,W/SIZE+1,H/SIZE+1)}mctx.fillStyle='#d0b777';mctx.fillRect(plot.x/SIZE*W,plot.y/SIZE*H,plot.w/SIZE*W,plot.h/SIZE*H);if(house){mctx.fillStyle='#d77f55';mctx.fillRect(house.x/SIZE*W,house.y/SIZE*H,5/SIZE*W,4/SIZE*H)}mctx.fillStyle='#e8dd9a';mctx.beginPath();mctx.arc(player.x/SIZE*W,player.y/SIZE*H,3.5,0,Math.PI*2);mctx.fill();mctx.strokeStyle='#eee1a8';mctx.strokeRect(1,1,W-2,H-2)}
  function loop(now){const dt=Math.min(40,now-(lastTime||now));lastTime=now;frame=now;update(dt);drawWorld();drawMap();requestAnimationFrame(loop)}
  updateUI();requestAnimationFrame(loop);
})();
