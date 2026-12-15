/* =========================================================
   零号收容 · 第一人称生存恐怖原型
   零依赖单页游戏：射线投射渲染 + 声音驱动的追猎者
   ========================================================= */
(function(){
"use strict";

/* ---------------- 0. 工具 ---------------- */
const $=s=>document.querySelector(s);
const clamp=(v,a,b)=>v<a?a:(v>b?b:v);
let _srand=12345;
function srnd(){ _srand=(Math.imul(_srand,1664525)+1013904223)>>>0; return _srand/4294967296; }
let rnd=Math.random;
const rand=(a,b)=>a+rnd()*(b-a);
const pick=a=>a[(rnd()*a.length)|0];
function h1(n){ n=Math.imul(n|0,374761393)+668265263; n=Math.imul(n^(n>>>13),1274126177); return ((n^(n>>>16))>>>0)/4294967296; }
const TAU=Math.PI*2;
const angDiff=(a,b)=>{ let d=(a-b)%TAU; if(d>Math.PI)d-=TAU; if(d<-Math.PI)d+=TAU; return d; };
const fmt=t=>((t/60)|0)+':'+String((t%60)|0).padStart(2,'0');

const QS=new URLSearchParams(location.search);
// 布尔开关：存在即真，但显式写 =0 视为关（?freeze=0 曾因为"存在即真"反而触发冻结）
const flag=k=>QS.has(k)&&QS.get(k)!=='0';
if(QS.has('seed')){ _srand=((parseInt(QS.get('seed'),10)||1)>>>0)||1; rnd=srnd; }
const DEBUG=flag('debug');
const FREEZE=flag('freeze');
// 实验性：噪声惩罚指向"你的目标点"（默认关闭，用 ?guard=1 打开做 A/B）
const GUARD=flag('guard');
// 实验性：每被打倒一次，它永久变快 12%（?rage=1，默认关闭）
const RAGE=flag('rage');
// 命中窗口（弧度）：默认 ±0.085 rad ≈ ±4.9°；?cone= 用来测放宽的收益
const CONE=(function(){ const v=Number(QS.get('cone')); return isFinite(v)&&v>0?Math.max(0.02,Math.min(0.4,v)):0.085; })();
// 击倒后多久复活（默认 8.2 秒；?downt=2 用来测"子弹还能不能买时间"）
const DOWNT=(function(){ const v=Number(QS.get('downt')); return isFinite(v)&&v>0?Math.max(0.5,Math.min(20,v)):8.2; })();
const AUTOPLAY=flag('autoplay');
const BOT=flag('bot');
// 实验：更聪明的自动玩家（击倒窗口里疾跑赶路）——默认关闭，避免污染历史数据
const BOT2=flag('bot2');
const BOTMODE=QS.get('botmode')||'';   // quiet | loud（自测用：强制潜行 / 强制疾跑）
const AIMJ=Number(QS.get('aimjitter'))||0;  // 自动玩家瞄准抖动（弧度），用来模拟"人手会抖"
let botOn=BOT;   // 自测模式会在运行时把它打开
const BOX=QS.has('box')?(QS.get('box')||'16:9').split(':').map(Number):null;
const RES=QS.has('res')?(QS.get('res')||'').split('x').map(Number):null;
const SHOT=QS.has('shot')?Number(QS.get('shot'))||1.2:0;
const FORCE_CROUCH=flag('crouch');
/* 只对"主指针是触摸"的设备显示虚拟摇杆（?touch=1 可强制） */
const TOUCH = flag('touch') || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

const errBox=$('#err');
window.addEventListener('error',e=>{
  errBox.style.display='block';
  errBox.textContent+=(e.message||'error')+' @'+(e.filename||'').split('/').pop()+':'+e.lineno+'\n';
});

/* ---------------- 1. 常量 ---------------- */
const FOV=72*Math.PI/180;
const TAN=Math.tan(FOV/2);
let MW=29, MH=29;
// 实验：?mapsize=41 生成更大的迷宫（测"地图太小导致追击没分量"这个假设）
(function(){ const v=Number(QS.get('mapsize')); if(isFinite(v)&&v>=15&&v<=61){ MW=Math.round(v)|1; MH=MW; } })();
const WALK=2.5, SPRINT=4.25, CROUCH=1.15, PR=0.26;
const TEXN=96;

const view=$('#view');
const ctx=view.getContext('2d',{alpha:false});
const R={scale:0.62,W:0,H:0,focal:0,z:null,buf:null,img:null};

/* ---------------- 2. 程序化纹理 ---------------- */
const TEX=[];
const FTEX=new Float32Array(TEXN*TEXN);

function vnoise(x,y,seed){
  const xi=Math.floor(x), yi=Math.floor(y);
  const xf=x-xi, yf=y-yi;
  const u=xf*xf*(3-2*xf), v=yf*yf*(3-2*yf);
  const a=h1(xi*374761393+yi*668265263+seed);
  const b=h1((xi+1)*374761393+yi*668265263+seed);
  const c=h1(xi*374761393+(yi+1)*668265263+seed);
  const d=h1((xi+1)*374761393+(yi+1)*668265263+seed);
  return (a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v;
}
function sstep(a,b,x){ const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); }
function fbm(x,y,seed,oct){
  let s=0,a=.5,f=1;
  for(let i=0;i<oct;i++){ s+=a*vnoise(x*f,y*f,seed+i*13); f*=2; a*=.5; }
  return s;
}

function buildTextures(){
  for(let t=0;t<3;t++){
    const arr=new Float32Array(TEXN*TEXN);
    for(let vy=0;vy<TEXN;vy++){
      const v=(vy+0.5)/TEXN;
      for(let vx=0;vx<TEXN;vx++){
        const u=(vx+0.5)/TEXN;
        let sh;
        if(t===0){
          // 混凝土砖：8 列 × 16 行
          const bw=8, bh=16;
          const row=Math.floor(v*bh);
          const uu=u*bw+(row%2)*0.5;
          const fu=uu-Math.floor(uu), fv=(v*bh)-row;
          sh=0.84+0.32*fbm(u*7,v*9,11,3);
          if(fu<0.06||fv<0.05) sh*=0.48;
          sh*=0.9+0.22*vnoise(u*44,v*44,3);
          sh*=1-0.26*sstep(0.55,0.80,fbm(u*3+9,v*3+2,77,2));
          sh*=1-0.16*sstep(0.60,0.88,fbm(u*2,v*2,41,2));
        }else if(t===1){
          // 金属板：2 列 × 3 行
          sh=0.88+0.24*fbm(u*13,v*13,21,2);
          const pu=(u*2)%1, pv=(v*3)%1;
          if(pu<0.022||pv<0.02) sh*=0.46;
          const rx=Math.min(pu,1-pu), ry=Math.min(pv,1-pv);
          if(rx<0.06&&ry<0.06){
            const dd=Math.hypot(rx-0.032,ry-0.03);
            if(dd<0.011) sh*=1.55;
            else if(dd<0.017) sh*=0.7;
          }
          sh*=0.9+0.20*fbm(u*34,v*2.4,5,2);
        }else{
          // 生物污染
          const n=fbm(u*4.5,v*4.5,55,3);
          sh=0.92+0.34*n;
          sh*=1-0.46*sstep(0.52,0.78,n);
          sh*=1-0.28*sstep(0.64,0.88,fbm(u*1.7,v*1.7,55,2));
          sh*=0.86+0.30*fbm(u*24,v*24,9,2);
          if(vnoise(u*20,v*46,13)>0.87) sh*=1.3;
        }
        arr[vy*TEXN+vx]=clamp(sh,0.04,2.4);
      }
    }
    TEX.push(arr);
  }
  // 地面：1 单位一块地砖
  for(let vy=0;vy<TEXN;vy++){
    const v=(vy+0.5)/TEXN;
    for(let vx=0;vx<TEXN;vx++){
      const u=(vx+0.5)/TEXN;
      let sh=0.88+0.28*fbm(u*5,v*5,31,3);
      const fu=u%1, fv=v%1;
      if(fu<0.028||fv<0.028) sh*=0.52;
      sh*=0.9+0.22*vnoise(u*64,v*64,7);
      if(fbm(u*3,v*3,19,2)>0.64) sh*=0.76;
      FTEX[vy*TEXN+vx]=clamp(sh,0.05,2.0);
    }
  }
}
const WALLC=[[0.44,0.46,0.43],[0.27,0.35,0.34],[0.42,0.30,0.28]];

/* ---------------- 3. 地图 ---------------- */
let grid=null, wallType=null, mapInfo=null;

function isWall(x,y){
  const ix=x|0, iy=y|0;
  if(ix<0||iy<0||ix>=MW||iy>=MH) return true;
  return grid[iy*MW+ix]===1;
}
function freeSpot(x,y,r){
  return !isWall(x-r,y-r)&&!isWall(x+r,y-r)&&!isWall(x-r,y+r)&&!isWall(x+r,y+r);
}
function hasLOS(x0,y0,x1,y1){
  const dx=x1-x0, dy=y1-y0, d=Math.hypot(dx,dy);
  const steps=Math.ceil(d/0.1);
  for(let i=1;i<steps;i++){
    const t=i/steps;
    if(isWall(x0+dx*t,y0+dy*t)) return false;
  }
  return true;
}
/* 目标点落在墙里时，吸附到最近的可行走格中心；无处可去返回 null */
function freePoint(x,y){
  if(!isWall(x,y)) return {x,y};
  const cx=Math.floor(x)+0.5, cy=Math.floor(y)+0.5;
  if(!isWall(cx,cy)) return {x:cx,y:cy};
  return null;
}

function buildMap(){
  grid=new Uint8Array(MW*MH).fill(1);
  wallType=new Uint8Array(MW*MH);

  // DFS 迷宫
  const stack=[[1,1]];
  grid[1*MW+1]=0;
  const dirs=[[0,-2],[0,2],[-2,0],[2,0]];
  let guard=0;
  while(stack.length&&guard++<5000){
    const c=stack[stack.length-1];
    const opts=[];
    for(const d of dirs){
      const nx=c[0]+d[0], ny=c[1]+d[1];
      if(nx>0&&ny>0&&nx<MW-1&&ny<MH-1&&grid[ny*MW+nx]===1) opts.push(d);
    }
    if(!opts.length){ stack.pop(); continue; }
    const d=pick(opts);
    grid[(c[1]+d[1]/2)*MW+(c[0]+d[0]/2)]=0;
    grid[(c[1]+d[1])*MW+(c[0]+d[0])]=0;
    stack.push([c[0]+d[0],c[1]+d[1]]);
  }

  // 打通部分死路，形成环路
  for(let y=1;y<MH-1;y++){
    for(let x=1;x<MW-1;x++){
      if(grid[y*MW+x]) continue;
      const open=[[0,-1],[0,1],[-1,0],[1,0]].filter(d=>grid[(y+d[1])*MW+(x+d[0])]===1);
      if(open.length===3&&rnd()<0.58){
        const d=pick(open);
        const nx=x+d[0], ny=y+d[1];
        if(nx>0&&ny>0&&nx<MW-1&&ny<MH-1) grid[ny*MW+nx]=0;
      }
    }
  }

  // 房间
  for(let r=0;r<3;r++){
    const rw=3+((rnd()*3)|0), rh=3+((rnd()*3)|0);
    const x0=2+((rnd()*Math.max(1,MW-rw-4))|0);
    const y0=2+((rnd()*Math.max(1,MH-rh-4))|0);
    for(let y=y0;y<y0+rh;y++) for(let x=x0;x<x0+rw;x++) grid[y*MW+x]=0;
  }

  // 墙面材质：按低频噪声分区，走廊因此有"区域感"
  for(let i=0;i<grid.length;i++){
    if(!grid[i]) continue;
    const x=i%MW, y=(i/MW)|0;
    const zone=fbm(x*0.13,y*0.13,91,2);
    let t = zone<0.40 ? 2 : (zone<0.60 ? 1 : 0);   // 污染区 / 金属区 / 混凝土区
    if(h1(x*13.37+y*7.77)<0.12) t=(t+1)%3;          // 少量跳色，避免死板
    wallType[i]=t;
  }

  // BFS 距离场
  const dist=new Int32Array(MW*MH).fill(-1);
  const queue=[1*MW+1];
  dist[1*MW+1]=0;
  for(let qi=0;qi<queue.length;qi++){
    const i=queue[qi], cx=i%MW, cy=(i/MW)|0;
    for(const d of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=cx+d[0], ny=cy+d[1];
      if(nx<0||ny<0||nx>=MW||ny>=MH) continue;
      const ni=ny*MW+nx;
      if(grid[ni]===1||dist[ni]>=0) continue;
      dist[ni]=dist[i]+1;
      queue.push(ni);
    }
  }
  const cells=[]; let maxD=0;
  for(let i=0;i<dist.length;i++) if(dist[i]>0){ cells.push(i); if(dist[i]>maxD) maxD=dist[i]; }
  mapInfo={dist,cells,maxD};
}

const cellX=i=>(i%MW)+0.5;
const cellY=i=>((i/MW)|0)+0.5;

function bfsPath(fromX,fromY,toX,toY){
  const sx=fromX|0, sy=fromY|0, tx=toX|0, ty=toY|0;
  if(sx<0||sy<0||sx>=MW||sy>=MH||tx<0||ty<0||tx>=MW||ty>=MH) return [];
  const start=sy*MW+sx, goal=ty*MW+tx;
  if(grid[start]===1||grid[goal]===1) return [];
  const prev=new Int32Array(MW*MH).fill(-1);
  const seen=new Uint8Array(MW*MH);
  const q=[start]; seen[start]=1;
  for(let i=0;i<q.length;i++){
    const cur=q[i];
    if(cur===goal) break;
    const cx=cur%MW, cy=(cur/MW)|0;
    for(const d of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=cx+d[0], ny=cy+d[1];
      if(nx<0||ny<0||nx>=MW||ny>=MH) continue;
      const ni=ny*MW+nx;
      if(seen[ni]||grid[ni]===1) continue;
      seen[ni]=1; prev[ni]=cur; q.push(ni);
    }
  }
  if(!seen[goal]) return [];
  const out=[]; let c=goal;
  while(c!==-1&&c!==start){ out.push({x:(c%MW)+0.5,y:((c/MW)|0)+0.5}); c=prev[c]; }
  out.reverse();
  return out;
}

/* ---------------- 4. 精灵 ---------------- */
function mkCanvas(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; }
const SPR={};

/* 用真实贴图替换程序化精灵：?spr=monster:a.png,door:b.png
   规范见文档附录 C（尺寸、脚底锚点、正面朝向、透明背景）
   兼容旧写法：?spr=a.png 等价于只替换怪物 */
function setSpriteOverride(key,url){
  if(!url) return;
  const img=new Image();
  img.onload=()=>{ SPR[key]=img; };
  img.onerror=()=>{ try{ console.warn('[resident_zero] 贴图加载失败：'+key+' ← '+url); }catch(e){} };
  img.src=url;
}
function loadSpriteOverrides(spec){
  if(!spec) return;
  for(const part of spec.split(',')){
    const i=part.indexOf(':');
    const isPair=i>0&&i<24&&!/^https?$/i.test(part.slice(0,i).trim());
    if(isPair) setSpriteOverride(part.slice(0,i).trim(), part.slice(i+1).trim());
    else setSpriteOverride('monster', part.trim());   // 旧写法：整个参数就是一个 URL
  }
}

/* 柔化精灵边缘 + 撒一层颗粒：让程序化画出来的东西不那么"矢量"
   （ctx.filter 不支持的浏览器会自动退化成不模糊，不会报错） */
function softenSprite(src,blur,grain){
  const out=mkCanvas(src.width,src.height);
  const g=out.getContext('2d');
  try{ g.filter='blur('+blur+'px)'; }catch(e){}
  g.drawImage(src,0,0);
  try{ g.filter='none'; }catch(e){}
  if(grain){
    g.globalCompositeOperation='source-atop';
    for(let i=0;i<grain;i++){
      const a=0.015+Math.random()*0.045;
      g.fillStyle=(Math.random()<0.5?'rgba(255,255,255,':'rgba(0,0,0,')+a+')';
      g.fillRect((Math.random()*src.width)|0,(Math.random()*src.height)|0,1,1);
    }
    g.globalCompositeOperation='source-over';
  }
  return out;
}

function paintMonster(){
  const c=mkCanvas(168,312), g=c.getContext('2d');
  g.translate(84,304);

  const skin=g.createLinearGradient(-30,-300,40,0);
  skin.addColorStop(0,'#3a332f');
  skin.addColorStop(.35,'#2a2422');
  skin.addColorStop(.75,'#1b1617');
  skin.addColorStop(1,'#0d0a0b');

  // 腿
  g.fillStyle=skin;
  for(const s of [-1,1]){
    g.beginPath();
    g.moveTo(s*13,-112);
    g.quadraticCurveTo(s*24,-74,s*19,-10);
    g.lineTo(s*8,-8);
    g.quadraticCurveTo(s*7,-64,s*2,-110);
    g.closePath(); g.fill();
  }
  g.fillStyle='#0e0b0c';
  for(const s of [-1,1]){
    g.beginPath(); g.ellipse(s*15,-5,11,5,0,0,TAU); g.fill();
  }

  // 手臂
  g.lineCap='round';
  g.strokeStyle='#2e2827'; g.lineWidth=11;
  g.beginPath(); g.moveTo(-20,-198); g.quadraticCurveTo(-40,-150,-33,-96); g.quadraticCurveTo(-29,-58,-36,-34); g.stroke();
  g.beginPath(); g.moveTo(18,-200); g.quadraticCurveTo(38,-152,31,-98); g.quadraticCurveTo(27,-60,34,-36); g.stroke();
  // 手指
  g.strokeStyle='#221d1e'; g.lineWidth=3.4;
  for(const s of [-1,1]){
    for(let i=0;i<4;i++){
      const bx=s*35, by=-34;
      g.beginPath(); g.moveTo(bx,by);
      g.quadraticCurveTo(bx+s*(10+i*3),by+18,bx+s*(4+i*6),by+34+(i===1||i===2?4:0));
      g.stroke();
    }
  }

  // 躯干
  const torso=new Path2D();
  torso.moveTo(-13,-104);
  torso.bezierCurveTo(-24,-138,-22,-176,-16,-192);
  torso.bezierCurveTo(-10,-204,4,-208,14,-198);
  torso.bezierCurveTo(22,-178,20,-142,14,-110);
  torso.bezierCurveTo(4,-100,-6,-100,-13,-104);
  torso.closePath();
  g.fillStyle=skin;
  g.fill(torso);

  // 表面斑驳
  g.save();
  g.clip(torso);
  let seed=1;
  const rr=()=>{ seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff; return seed/0x7fffffff; };
  for(let i=0;i<46;i++){
    const x=-24+rr()*46, y=-204+rr()*104;
    const rx=1.5+rr()*5, ry=1.5+rr()*7;
    g.fillStyle=rr()>0.55?'rgba(10,8,8,.34)':'rgba(120,104,96,.10)';
    g.beginPath(); g.ellipse(x,y,rx,ry,rr()*3,0,TAU); g.fill();
  }
  // 胸骨/腹沟
  g.fillStyle='rgba(6,4,5,.42)';
  g.beginPath(); g.ellipse(1,-186,3.4,13,0,0,TAU); g.fill();
  g.beginPath(); g.ellipse(2,-140,2.6,20,0,0,TAU); g.fill();
  // 锁骨
  g.strokeStyle='rgba(8,6,7,.4)'; g.lineWidth=1.6;
  g.beginPath(); g.moveTo(-15,-194); g.quadraticCurveTo(-4,-186,12,-190); g.stroke();
  // 湿亮
  g.fillStyle='rgba(226,236,232,.06)';
  g.beginPath(); g.ellipse(-15,-180,6,16,0.35,0,TAU); g.fill();
  g.beginPath(); g.ellipse(9,-150,4,12,-0.3,0,TAU); g.fill();
  g.restore();

  // 肩部
  g.fillStyle='#2b2523';
  g.beginPath(); g.ellipse(-20,-195,9.5,10.5,0.25,0,TAU); g.fill();
  g.beginPath(); g.ellipse(18,-196,9,10,-0.25,0,TAU); g.fill();

  // 肋骨
  g.strokeStyle='rgba(8,6,7,.5)'; g.lineWidth=2;
  for(let i=0;i<5;i++){
    const y=-182+i*15;
    g.beginPath();
    g.moveTo(-15,y);
    g.quadraticCurveTo(-1,y+7,12,y-2);
    g.stroke();
  }

  // 病号布
  g.fillStyle='rgba(150,158,152,.12)';
  g.beginPath();
  g.moveTo(-18,-152); g.lineTo(16,-152);
  g.quadraticCurveTo(18,-124,12,-108);
  g.lineTo(4,-116); g.lineTo(-2,-104); g.lineTo(-9,-118); g.lineTo(-16,-106);
  g.closePath(); g.fill();

  // 骨盆
  g.fillStyle='#241e1d';
  g.beginPath(); g.ellipse(0,-104,15,11,0,0,TAU); g.fill();

  // 脖子
  g.fillStyle='#211b1b';
  g.beginPath();
  g.moveTo(-9,-206); g.lineTo(8,-206); g.lineTo(6,-228); g.lineTo(-6,-228);
  g.closePath(); g.fill();

  // 头
  g.save();
  g.translate(-1,-236);
  g.rotate(-0.14);
  const headSkin=g.createLinearGradient(-14,-20,12,20);
  headSkin.addColorStop(0,'#453c37');
  headSkin.addColorStop(.6,'#2b2524');
  headSkin.addColorStop(1,'#130f10');
  g.fillStyle=headSkin;
  g.beginPath(); g.ellipse(0,0,14,18.5,0,0,TAU); g.fill();
  // 下颌
  g.fillStyle='#090607';
  g.beginPath();
  g.moveTo(-6.5,7);
  g.quadraticCurveTo(0,4.5,6.5,7);
  g.quadraticCurveTo(5.5,21,0,25);
  g.quadraticCurveTo(-5.5,21,-6.5,7);
  g.closePath(); g.fill();
  // 牙
  g.fillStyle='#8d8578';
  for(let i=0;i<3;i++){
    const tx=-5+i*4;
    g.beginPath(); g.moveTo(tx,7.5); g.lineTo(tx+2.4,7.5); g.lineTo(tx+1.2,11.5); g.closePath(); g.fill();
  }
  for(let i=0;i<2;i++){
    const tx=-3+i*4;
    g.beginPath(); g.moveTo(tx,21); g.lineTo(tx+2.2,21); g.lineTo(tx+1.1,17); g.closePath(); g.fill();
  }
  // 眼
  g.fillStyle='#c6d6bd';
  g.shadowColor='rgba(190,230,190,.8)'; g.shadowBlur=6;
  g.beginPath(); g.ellipse(-6,-6,2.2,1.6,-0.2,0,TAU); g.fill();
  g.beginPath(); g.ellipse(4,-7,1.8,1.3,-0.2,0,TAU); g.fill();
  g.shadowBlur=0;
  g.strokeStyle='rgba(196,212,198,.18)'; g.lineWidth=1.8;
  g.beginPath(); g.ellipse(-1,-1,13.4,17.8,0,Math.PI*0.75,Math.PI*1.35); g.stroke();
  g.restore();

  // 边缘冷光
  g.strokeStyle='rgba(196,212,198,.16)'; g.lineWidth=2.2; g.lineCap='round';
  g.beginPath(); g.moveTo(-14,-104); g.bezierCurveTo(-25,-140,-22,-176,-16,-192); g.stroke();
  g.beginPath(); g.moveTo(14,-196); g.bezierCurveTo(21,-176,19,-140,13,-110); g.stroke();
  g.beginPath(); g.moveTo(-30,-150); g.quadraticCurveTo(-38,-110,-34,-78); g.stroke();

  SPR.monster=softenSprite(c,0.28,900);
}

function paintSample(){
  const c=mkCanvas(72,150), g=c.getContext('2d');
  const gl=g.createRadialGradient(36,80,4,36,80,54);
  gl.addColorStop(0,'rgba(150,255,210,.55)');
  gl.addColorStop(1,'rgba(150,255,210,0)');
  g.fillStyle=gl; g.fillRect(0,0,72,150);
  g.fillStyle='rgba(12,22,20,.9)';
  g.beginPath(); g.roundRect?g.roundRect(22,30,28,104,12):g.rect(22,30,28,104); g.fill();
  const liq=g.createLinearGradient(0,44,0,128);
  liq.addColorStop(0,'#d9fff0'); liq.addColorStop(.5,'#5df0b4'); liq.addColorStop(1,'#0f6a4e');
  g.fillStyle=liq;
  g.beginPath(); g.roundRect?g.roundRect(25,46,22,84,9):g.rect(25,46,22,84); g.fill();
  g.fillStyle='#7d8f88'; g.fillRect(20,22,32,12);
  g.fillStyle='#b7c9c1'; g.fillRect(20,22,32,4);
  g.fillStyle='#5d6c66'; g.fillRect(20,126,32,10);
  g.fillStyle='rgba(255,255,255,.55)'; g.fillRect(29,48,4,76);
  SPR.sample=c;
}

function paintAmmo(){
  const c=mkCanvas(78,54), g=c.getContext('2d');
  g.fillStyle='#4a3f2c'; g.fillRect(8,18,62,32);
  g.fillStyle='#5d5038'; g.fillRect(8,18,62,7);
  g.fillStyle='#2c251a'; g.fillRect(8,44,62,6);
  for(let i=0;i<4;i++){
    const x=14+i*15;
    g.fillStyle='#c9a25a'; g.fillRect(x,10,7,12);
    g.fillStyle='#e6c983'; g.fillRect(x,10,7,3);
  }
  g.fillStyle='rgba(215,235,220,.42)';
  g.font='bold 11px ui-monospace,monospace';
  g.fillText('9mm',26,40);
  SPR.ammo=c;
}

function paintMed(){
  const c=mkCanvas(72,56), g=c.getContext('2d');
  g.fillStyle='#dfe7e0'; g.fillRect(10,14,52,38);
  g.fillStyle='#b9c6bd'; g.fillRect(10,14,52,6);
  g.fillStyle='#b3352f';
  g.fillRect(32,22,8,24); g.fillRect(24,30,24,8);
  SPR.med=c;
}

function paintLure(){
  const c=mkCanvas(64,44), g=c.getContext('2d');
  const gl=g.createRadialGradient(32,20,2,32,20,26);
  gl.addColorStop(0,'rgba(255,90,70,.5)'); gl.addColorStop(1,'rgba(255,90,70,0)');
  g.fillStyle=gl; g.fillRect(0,0,64,44);
  g.fillStyle='#232a2a';
  g.beginPath(); g.ellipse(32,26,20,12,0,0,TAU); g.fill();
  g.fillStyle='#39433f';
  g.beginPath(); g.ellipse(32,20,20,12,0,0,TAU); g.fill();
  g.fillStyle='#e2584a';
  g.beginPath(); g.ellipse(32,19,5,3.4,0,0,TAU); g.fill();
  SPR.lure=c;
}

function paintDoor(){
  const c=mkCanvas(160,240), g=c.getContext('2d');
  const body=g.createLinearGradient(0,0,160,0);
  body.addColorStop(0,'#2b3230'); body.addColorStop(.5,'#4d5854'); body.addColorStop(1,'#252b29');
  g.fillStyle=body; g.fillRect(14,10,132,230);
  g.fillStyle='rgba(0,0,0,.45)'; g.fillRect(14,10,132,6);
  g.fillStyle='#141a19'; g.fillRect(78,10,4,230);
  g.fillStyle='rgba(255,255,255,.05)';
  for(let i=0;i<5;i++) g.fillRect(14,36+i*44,132,3);
  g.fillStyle='rgba(224,196,84,.20)';
  for(let i=0;i<9;i++) g.fillRect(14+i*15,120,7,22);
  const gl=g.createRadialGradient(80,64,2,80,64,46);
  gl.addColorStop(0,'rgba(140,255,200,.85)'); gl.addColorStop(1,'rgba(140,255,200,0)');
  g.fillStyle=gl; g.fillRect(30,14,100,100);
  g.fillStyle='#a9ffd4'; g.fillRect(62,42,36,7);
  g.fillStyle='rgba(20,40,34,.95)';
  g.font='bold 12px ui-monospace,monospace'; g.fillText('EXIT',62,86);
  SPR.door=c;
}

function buildSprites(){ paintMonster(); paintSample(); paintAmmo(); paintMed(); paintLure(); paintDoor(); paintCabinet(); paintBag(); paintPipe(); paintLamp(); paintBreaker(); }

/* 配电箱：闸门锁，把 3 份样本插进去才能解锁 */
function paintBreaker(){
  const c=mkCanvas(120,190), g=c.getContext('2d');
  const body=g.createLinearGradient(0,0,120,0);
  body.addColorStop(0,'#232a29'); body.addColorStop(.45,'#3e4a47'); body.addColorStop(1,'#1b2225');
  g.fillStyle=body; g.fillRect(10,10,100,170);
  g.fillStyle='rgba(0,0,0,.42)'; g.fillRect(10,96,100,3);
  // 样本插槽
  for(let i=0;i<3;i++){
    g.fillStyle='rgba(8,18,16,.88)';
    g.fillRect(24+i*24,28,14,36);
    g.strokeStyle='rgba(140,240,196,.32)'; g.lineWidth=1.5;
    g.strokeRect(24+i*24,28,14,36);
  }
  // 警示条
  g.fillStyle='rgba(224,196,84,.20)';
  for(let i=0;i<7;i++) g.fillRect(14+i*13,150,7,18);
  // 拉杆
  g.fillStyle='#8b9a94'; g.fillRect(50,104,20,10);
  g.fillStyle='#c9483c'; g.beginPath(); g.ellipse(60,120,9,9,0,0,TAU); g.fill();
  g.fillStyle='#e2584a'; g.fillRect(18,176,16,6);
  g.strokeStyle='rgba(210,226,220,.14)'; g.lineWidth=2; g.strokeRect(10,10,100,170);
  SPR.breaker=c;
}

/* 环境道具：给药柜、尸袋、管线 */
function paintCabinet(){
  const c=mkCanvas(120,170), g=c.getContext('2d');
  const body=g.createLinearGradient(0,0,120,0);
  body.addColorStop(0,'#28302f'); body.addColorStop(.45,'#3f4a47'); body.addColorStop(1,'#1e2528');
  g.fillStyle=body; g.fillRect(12,12,96,152);
  g.fillStyle='rgba(120,160,150,.15)'; g.fillRect(20,24,80,80);
  g.fillStyle='rgba(200,240,225,.08)';
  g.beginPath(); g.moveTo(24,104); g.lineTo(72,24); g.lineTo(90,24); g.lineTo(42,104); g.closePath(); g.fill();
  g.fillStyle='rgba(190,58,48,.75)';
  g.fillRect(56,40,8,22); g.fillRect(49,47,22,8);
  g.fillStyle='rgba(0,0,0,.35)'; g.fillRect(20,112,80,4); g.fillRect(20,134,80,4);
  g.fillStyle='#8a9a94'; g.fillRect(50,118,20,4); g.fillRect(50,140,20,4);
  g.strokeStyle='rgba(210,226,220,.14)'; g.lineWidth=2; g.strokeRect(12,12,96,152);
  SPR.cabinet=c;
}

function paintBag(){
  const c=mkCanvas(170,96), g=c.getContext('2d');
  const bg=g.createLinearGradient(0,10,0,96);
  bg.addColorStop(0,'#232322'); bg.addColorStop(1,'#0a0a0b');
  g.fillStyle=bg;
  g.beginPath();
  g.moveTo(8,74);
  g.quadraticCurveTo(22,28,62,22);
  g.quadraticCurveTo(100,15,144,32);
  g.quadraticCurveTo(158,58,152,80);
  g.quadraticCurveTo(82,94,8,74);
  g.closePath(); g.fill();
  g.strokeStyle='rgba(200,205,200,.16)'; g.lineWidth=3;
  for(let i=0;i<5;i++){ g.beginPath(); g.moveTo(26+i*22,32+i*3); g.lineTo(32+i*22,76); g.stroke(); }
  g.strokeStyle='rgba(255,255,255,.05)'; g.lineWidth=2;
  g.beginPath(); g.moveTo(20,52); g.quadraticCurveTo(84,36,148,54); g.stroke();
  SPR.bag=c;
}

function paintPipe(){
  const c=mkCanvas(90,186), g=c.getContext('2d');
  const pipes=[[16,16],[38,18],[58,14]];
  for(const pp of pipes){
    const x=pp[0], w=pp[1];
    const gr=g.createLinearGradient(x,0,x+w,0);
    gr.addColorStop(0,'#262d2c'); gr.addColorStop(.45,'#586760'); gr.addColorStop(1,'#1f2625');
    g.fillStyle=gr; g.fillRect(x,6,w,174);
  }
  g.strokeStyle='#65746e'; g.lineWidth=5;
  g.beginPath(); g.arc(47,62,13,0,TAU); g.stroke();
  g.fillStyle='#8b9a94'; g.fillRect(41,60,12,4);
  g.fillStyle='rgba(120,70,45,.32)';
  g.beginPath(); g.ellipse(28,142,7,17,0,0,TAU); g.fill();
  g.beginPath(); g.ellipse(66,96,5,12,0,0,TAU); g.fill();
  SPR.pipe=c;
}

/* 应急灯（挂在墙上，靠发光指路） */
function paintLamp(){
  const c=mkCanvas(64,48), g=c.getContext('2d');
  g.fillStyle='#242b2a'; g.fillRect(8,28,48,12);
  g.fillStyle='#3c4744'; g.fillRect(12,10,40,18);
  const gr=g.createLinearGradient(0,12,0,28);
  gr.addColorStop(0,'#ffbdb0'); gr.addColorStop(.45,'#e8534a'); gr.addColorStop(1,'#6d1a16');
  g.fillStyle=gr; g.fillRect(16,14,32,11);
  g.fillStyle='rgba(255,235,228,.9)'; g.fillRect(19,16,7,7);
  g.fillStyle='rgba(255,120,90,.25)'; g.fillRect(12,10,40,18);
  SPR.lamp=c;
}

/* ---------------- 5. 音频 ---------------- */
const A={
  ac:null, master:null, nb:null, ready:false,
  stat:{step:0,heavy:0,drag:0,breath:0,mimic:0,shot:0,heart:0,tin:0},
  init(){
    if(this.ready) return;
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC) return;
    try{ this.ac=new AC(); }catch(e){ return; }
    if(this.ac.resume) this.ac.resume();
    this.master=this.ac.createGain();
    this.master.gain.value=0.85;
    this.master.connect(this.ac.destination);
    const len=Math.floor(this.ac.sampleRate*2);
    const b=this.ac.createBuffer(1,len,this.ac.sampleRate);
    const d=b.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=Math.random()*2-1;
    this.nb=b;
    this.ready=true;
    this.ambient();
  },
  ambient(){
    if(!this.ready) return;
    const ac=this.ac;
    const src=ac.createBufferSource(); src.buffer=this.nb; src.loop=true;
    const lp=ac.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=190; lp.Q.value=0.6;
    const g=ac.createGain(); g.gain.value=0.045;
    src.connect(lp); lp.connect(g); g.connect(this.master); src.start();
    const o=ac.createOscillator(); o.type='sine'; o.frequency.value=43;
    const og=ac.createGain(); og.gain.value=0.028;
    o.connect(og); og.connect(this.master); o.start();
    const o2=ac.createOscillator(); o2.type='sine'; o2.frequency.value=64.5;
    const og2=ac.createGain(); og2.gain.value=0.012;
    o2.connect(og2); og2.connect(this.master); o2.start();
  },
  out(pan){
    const ac=this.ac;
    const g=ac.createGain();
    if(ac.createStereoPanner){
      const p=ac.createStereoPanner();
      p.pan.value=clamp(pan,-1,1);
      p.connect(g);
    }
    g.connect(this.master);
    return g;
  },
  noise(opts){
    if(!this.ready) return;
    const o=opts||{};
    const ac=this.ac, t=ac.currentTime;
    const s=ac.createBufferSource(); s.buffer=this.nb;
    const f=ac.createBiquadFilter();
    f.type=o.filter||'bandpass';
    f.frequency.value=o.freq||600;
    f.Q.value=o.q==null?1.2:o.q;
    const g=this.out(o.pan||0);
    const dur=o.dur||0.2, vol=o.vol||0.2;
    g.gain.setValueAtTime(0.0001,t);
    g.gain.linearRampToValueAtTime(vol,t+0.008);
    g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    s.connect(f); f.connect(g);
    s.start(t,Math.random()*1.4,dur+0.05);
    s.stop(t+dur+0.1);
  },
  tone(o){
    if(!this.ready) return;
    o=o||{};
    const ac=this.ac, t=ac.currentTime+(o.delay||0);
    const osc=ac.createOscillator();
    osc.type=o.type||'sine';
    osc.frequency.setValueAtTime(o.freq||200,t);
    if(o.freq2!=null) osc.frequency.exponentialRampToValueAtTime(Math.max(20,o.freq2),t+(o.dur||0.3));
    const g=this.out(o.pan||0);
    g.gain.setValueAtTime(0.0001,t);
    g.gain.linearRampToValueAtTime(o.vol||0.2,t+0.012);
    g.gain.exponentialRampToValueAtTime(0.0001,t+(o.dur||0.3));
    osc.connect(g); osc.start(t); osc.stop(t+(o.dur||0.3)+0.05);
  },
  step(v,pan){ this.stat.step++; this.noise({filter:'bandpass',freq:460+Math.random()*320,q:1.6,dur:.14,vol:.11*v,pan}); },
  heavyStep(v,pan){
    this.stat.heavy++;
    this.stat.pan=pan||0;
    this.noise({filter:'lowpass',freq:300,q:.9,dur:.22,vol:.30*v,pan});
    this.tone({freq:66,freq2:38,type:'sine',dur:.20,vol:.24*v,pan});
  },
  /* 远处的拖行摩擦声：让玩家能靠听判断"它还有多远" */
  drag(v,pan){
    this.stat.drag++;
    this.noise({filter:'lowpass',freq:155,q:.7,dur:.8,vol:.14*v,pan});
    this.noise({filter:'bandpass',freq:430,q:.9,dur:.55,vol:.06*v,pan});
  },
  /* 环境的远处动静：金属敲击 / 滴水 / 门轴，纯氛围 */
  distant(pan){
    this.stat.distant=(this.stat.distant||0)+1;
    if(!this.ready) return;
    const k=(Math.random()*3)|0;
    if(k===0){
      this.noise({filter:'bandpass',freq:900+Math.random()*600,q:6,dur:.5,vol:.10,pan});
      this.tone({freq:220+Math.random()*120,type:'triangle',dur:.5,vol:.05,pan});
    }else if(k===1){
      this.tone({freq:1400+Math.random()*600,freq2:700,type:'sine',dur:.12,vol:.055,pan});
      this.tone({freq:700,freq2:520,type:'sine',dur:.2,vol:.028,pan,delay:.14});
    }else{
      this.tone({freq:120,freq2:70,type:'sawtooth',dur:1.2,vol:.06,pan});
      this.noise({filter:'bandpass',freq:420,q:2,dur:1.1,vol:.055,pan});
    }
  },
  /* 力量感 */
  stinger(){
    this.tone({freq:300,freq2:42,type:'sine',dur:.9,vol:.30});
    this.noise({filter:'lowpass',freq:700,q:1.2,dur:.5,vol:.26});
    this.tone({freq:1400,freq2:900,type:'sawtooth',dur:.35,vol:.09});
  },
  /* 倒地闷响 */
  thud(){
    this.tone({freq:52,freq2:26,type:'sine',dur:.7,vol:.34});
    this.noise({filter:'lowpass',freq:240,q:.8,dur:.4,vol:.22});
  },
  /* 体力见底时的喘息 */
  breath(v,pan){
    this.stat.breath++;
    this.noise({filter:'bandpass',freq:740,q:1.1,dur:.34,vol:.13*v,pan});
    this.noise({filter:'bandpass',freq:1150,q:1.4,dur:.24,vol:.07*v,pan});
  },
  /* 低血量耳鸣：一条常驻的高频正弦，音量随血量变化 */
  flatline(v){
    this.stat.tin++;
    if(!this.ready) return;
    if(!this.__tin){
      if(v<=0.0002) return;
      const ac=this.ac;
      const o=ac.createOscillator(); o.type='sine'; o.frequency.value=3050;
      const g=ac.createGain(); g.gain.value=0;
      const lfo=ac.createOscillator(); lfo.frequency.value=0.9;
      const lg=ac.createGain(); lg.gain.value=0.0035;
      lfo.connect(lg); lg.connect(g.gain); lfo.start();
      o.connect(g); g.connect(this.master); o.start();
      this.__tin=g;
    }
    this.__tin.gain.setTargetAtTime(v,this.ac.currentTime,0.35);
  },
  shot(){
    this.noise({filter:'lowpass',freq:2200,q:.8,dur:.24,vol:.5});
    this.noise({filter:'highpass',freq:2600,q:.7,dur:.12,vol:.28});
    this.tone({freq:150,freq2:44,type:'sine',dur:.28,vol:.4});
    this.noise({filter:'bandpass',freq:900,q:2,dur:.5,vol:.09});
  },
  dry(){ this.noise({filter:'bandpass',freq:1800,q:5,dur:.06,vol:.14}); },
  splat(){
    this.noise({filter:'lowpass',freq:520,q:.9,dur:.4,vol:.34});
    this.tone({freq:90,freq2:38,type:'triangle',dur:.3,vol:.22});
  },
  screech(){
    if(!this.ready) return;
    const ac=this.ac, t=ac.currentTime;
    const o=ac.createOscillator(); o.type='sawtooth';
    o.frequency.setValueAtTime(600,t);
    o.frequency.exponentialRampToValueAtTime(160,t+.7);
    const f=ac.createBiquadFilter(); f.type='bandpass'; f.frequency.value=900; f.Q.value=3;
    const g=this.out(0);
    g.gain.setValueAtTime(0.0001,t);
    g.gain.linearRampToValueAtTime(.3,t+.05);
    g.gain.exponentialRampToValueAtTime(0.0001,t+1.1);
    o.connect(f); f.connect(g); o.start(t); o.stop(t+1.2);
  },
  growl(v,pan){
    if(!this.ready) return;
    const ac=this.ac, t=ac.currentTime;
    const o=ac.createOscillator(); o.type='sawtooth';
    o.frequency.setValueAtTime(72,t);
    o.frequency.linearRampToValueAtTime(52,t+.9);
    const lfo=ac.createOscillator(); lfo.frequency.value=7.5;
    const lg=ac.createGain(); lg.gain.value=14;
    lfo.connect(lg); lg.connect(o.frequency);
    lfo.start(t); lfo.stop(t+1);
    const f=ac.createBiquadFilter(); f.type='lowpass'; f.frequency.value=340; f.Q.value=2;
    const g=this.out(pan||0);
    g.gain.setValueAtTime(0.0001,t);
    g.gain.linearRampToValueAtTime(clamp(v,0,.6),t+.08);
    g.gain.exponentialRampToValueAtTime(0.0001,t+.95);
    o.connect(f); f.connect(g); o.start(t); o.stop(t+1);
  },
  heart(v){
    this.tone({freq:52,freq2:30,type:'sine',dur:.16,vol:v});
    this.tone({freq:46,freq2:26,type:'sine',dur:.14,vol:v*.7,delay:.17});
  },
  hurt(){
    this.tone({freq:210,freq2:58,type:'sawtooth',dur:.5,vol:.3});
    this.noise({filter:'lowpass',freq:900,q:.8,dur:.4,vol:.3});
  },
  pickup(){
    this.tone({freq:660,freq2:990,type:'triangle',dur:.12,vol:.15});
    this.tone({freq:1320,type:'sine',dur:.16,vol:.08,delay:.06});
  },
  beacon(){ this.tone({freq:1400,type:'square',dur:.06,vol:.09}); },
  /* 断电：低频下坠 + 继电器咔哒 */
  powerDown(){
    this.tone({freq:180,freq2:38,type:'sawtooth',dur:1.6,vol:.22});
    this.noise({filter:'lowpass',freq:260,q:.8,dur:1.1,vol:.24});
    this.noise({filter:'bandpass',freq:1800,q:6,dur:.05,vol:.12});
  },
  /* 电力恢复：上升的电机声 + 三声警报 */
  alarm(){
    this.tone({freq:48,freq2:190,type:'sawtooth',dur:1.2,vol:.20});
    this.noise({filter:'lowpass',freq:520,q:.8,dur:.8,vol:.18});
    for(let i=0;i<3;i++){
      this.tone({freq:760,type:'square',dur:.16,vol:.10,delay:.25+i*0.34});
      this.tone({freq:520,type:'square',dur:.16,vol:.08,delay:.41+i*0.34});
    }
  },
  doorOpen(){
    this.noise({filter:'lowpass',freq:400,q:1,dur:1.6,vol:.24});
    this.tone({freq:70,freq2:120,type:'sawtooth',dur:1.5,vol:.12});
  },
  win(){ [0,.18,.36,.62].forEach((d,i)=>this.tone({freq:[392,523,659,784][i],type:'triangle',dur:.5,vol:.16,delay:d})); },
  lose(){ [0,.22].forEach((d,i)=>this.tone({freq:[196,146][i],freq2:[150,90][i],type:'sawtooth',dur:1.3,vol:.2,delay:d})); },
  /* 拟声：它用队友的嗓子喊你 */
  mimic(pan,v){
    this.stat.mimic++;
    if(!this.ready) return;
    const ac=this.ac, t0=ac.currentTime;
    const syl=3+((Math.random()*3)|0);
    for(let i=0;i<syl;i++){
      const t=t0+i*(0.16+Math.random()*0.09);
      const dur=0.14+Math.random()*0.1;
      const f0=420+Math.random()*260;
      const s=ac.createBufferSource(); s.buffer=this.nb;
      const bp=ac.createBiquadFilter(); bp.type='bandpass';
      bp.frequency.setValueAtTime(f0,t);
      bp.frequency.linearRampToValueAtTime(f0*(0.75+Math.random()*0.5),t+dur);
      bp.Q.value=6+Math.random()*4;
      const g=this.out(pan);
      g.gain.setValueAtTime(0.0001,t);
      g.gain.linearRampToValueAtTime(0.17*v,t+0.02);
      g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
      s.connect(bp); bp.connect(g);
      s.start(t,Math.random()*1.4,dur+0.05); s.stop(t+dur+0.08);
    }
  }
};

/* ---------------- 6.5 难度 ---------------- */
const DIFF={
  easy:{label:'简单',speed:0.9,hear:0.82,sweep:22,grace:0,hunt:0.22,ammo:10,lures:4,meds:3,
        note:'简单：它反应慢半拍，你有余裕看清走廊。'},
  normal:{label:'标准',speed:1,hear:1,sweep:16,grace:6,hunt:0.42,ammo:7,lures:3,meds:2,
        note:'标准：它听得清，但你也跑得动。'},
  nightmare:{label:'噩梦',speed:1.12,hear:1.28,sweep:11,grace:15,hunt:0.6,ammo:5,lures:2,meds:1,
        note:'噩梦：追击速度接近你的疾跑，声诱器从可选变成必需。'}
};
let diffSel='normal';
try{
  const s=localStorage.getItem('rz_diff');
  if(s&&DIFF[s]) diffSel=s;
}catch(e){}

/* 只更新界面（按钮高亮 + 说明 + 记录页脚），不写存档 */
function applyDiffUI(k){
  const btns=document.querySelectorAll('.dbtn');
  for(let i=0;i<btns.length;i++){
    btns[i].classList.toggle('on',btns[i].getAttribute('data-diff')===k);
  }
  const note=$('#diffNote');
  if(note) note.textContent=DIFF[k].note;
  refreshIntroFoot();
}
function setDiff(k){
  if(!DIFF[k]) return;
  diffSel=k;
  try{ localStorage.setItem('rz_diff',k); }catch(e){}
  applyDiffUI(k);
}

/* ---------------- 6. 状态 ---------------- */
let state=null;
const keys=Object.create(null);
let locked=false;
let pitchPx=0;

const HUD={
  hud:$('#hud'), barHp:$('#barHp'), barStam:$('#barStam'), meterHp:$('#meterHp'),
  barNoise:$('#barNoise'), meterNoise:$('#meterNoise'),
  nAmmo:$('#nAmmo'), nLure:$('#nLure'), nSamp:$('#nSamp'),
  obj:$('#obj'), sig:$('#sigBar'), sigwrap:$('#sigwrap'), sigLabel:$('#sigLabel'), sigDir:$('#sigDir'),
  meterTorch:$('#meterTorch'), torchLamp:$('#torchLamp'),
  msg:$('#msg'), hint:$('#hint'), cross:$('#cross'),
  hurt:$('#hurt'), hurtside:$('#hurtside'), white:$('#whiteout')
};

const MIMIC=[
  '……别关灯……',
  '我在这边……你听到了吗……',
  '……往左，第三个门……',
  '快一点，它来了……',
  '把枪放下，跟我走……',
  '嘘——别出声，我就在你后面……',
  '样本……先拿样本……',
  '你身上有它的味道……'
];
const BEATS=[
  [70,'配电盘烧了。剩下的灯撑不了多久。'],
  [140,'它在学你的脚步声。'],
  [200,'别回头。门就在前面。']
];
const DIRS=['正前方','右前方','右侧','右后方','正后方','左后方','左侧','左前方'];

function say(text,dir){
  HUD.msg.innerHTML=(dir?('<span class="dir">'+dir+'</span>'):'')+text;
  HUD.msg.classList.add('on');
  if(state) state.msgT=3.4;
}

function newState(){
  buildMap();
  const info=mapInfo;
  const d=DIFF[diffSel]||DIFF.normal;
  const used=new Set([1*MW+1]);

  function pickCell(minD,maxD,sep,avoid){
    const pool=info.cells.filter(i=>{
      const d=info.dist[i];
      if(d<minD||d>maxD) return false;
      if(used.has(i)) return false;
      for(const a of (avoid||[])){
        if(Math.hypot((i%MW)-(a%MW),((i/MW)|0)-((a/MW)|0))<sep) return false;
      }
      return true;
    });
    if(!pool.length) return null;
    const i=pick(pool); used.add(i); return i;
  }

  let exitIdx=info.cells[0], best=-1;
  for(const i of info.cells) if(info.dist[i]>best){ best=info.dist[i]; exitIdx=i; }
  used.add(exitIdx);

  const items=[];
  const samples=[];
  for(let k=0;k<3;k++){
    const i=pickCell(Math.round(info.maxD*0.42),info.maxD,8,samples)
          || pickCell(4,info.maxD,2,samples) || exitIdx;
    samples.push(i);
    items.push({kind:'sample',x:cellX(i),y:cellY(i),taken:false,ph:rand(0,TAU)});
  }
  for(let k=0;k<6;k++){
    const i=pickCell(3,info.maxD,2,null)||pick(info.cells);
    used.add(i);
    items.push({kind:'ammo',x:cellX(i),y:cellY(i),taken:false,ph:rand(0,TAU)});
  }
  for(let k=0;k<d.meds;k++){
    const i=pickCell(Math.round(info.maxD*0.25),info.maxD,3,null)||pick(info.cells);
    used.add(i);
    items.push({kind:'med',x:cellX(i),y:cellY(i),taken:false,ph:rand(0,TAU)});
  }
  const li=pickCell(4,info.maxD,3,null);
  if(li!=null) items.push({kind:'lure',x:cellX(li),y:cellY(li),taken:false,ph:rand(0,TAU)});

  const mi=pickCell(Math.round(info.maxD*0.45),Math.round(info.maxD*0.9),7,null)||pick(info.cells);

  // 配电箱：放在起点与出口之间，样本集齐后要折返这一趟
  const bi=pickCell(Math.round(info.maxD*0.34),Math.round(info.maxD*0.58),5,null)||pick(info.cells);

  // 环境道具
  const props=[];
  for(let k=0;k<14;k++){
    const i=pickCell(2,info.maxD,1.6,null)||pick(info.cells);
    props.push({
      kind:['cabinet','bag','pipe'][k%3],
      x:cellX(i)+rand(-.18,.18),
      y:cellY(i)+rand(-.18,.18)
    });
  }
  // 应急灯
  const lamps=[];
  for(let k=0;k<10;k++){
    const i=pickCell(2,info.maxD,2.4,null)||pick(info.cells);
    lamps.push({x:cellX(i)+rand(-.3,.3),y:cellY(i)+rand(-.3,.3),ph:rand(0,TAU),keep:k<2});
  }
  // 闸门旁总有一盏，当作地标
  lamps.push({x:cellX(exitIdx)+0.44,y:cellY(exitIdx),ph:0,keep:true});

  let a=0;
  for(const d of [[1,0],[-1,0],[0,1],[0,-1]]){
    if(!isWall(1.5+d[0]*0.8,1.5+d[1]*0.8)){ a=Math.atan2(d[1],d[0]); break; }
  }

  state={
    phase:'title', t:0, runTime:0, msgT:0, hintT:0, medWarnT:0, flick:1, flickT:0, shake:0, muzzle:0,
    d,
    heartT:0, mimicT:rand(10,18), revealT:0, exitHold:0, revealed:false, revealSlow:0, endT:0,
    camYaw:0, hitSlow:0, yankP:0, pvel:{x:0,y:0}, deathPitch:0, dyingT:0,
    player:{x:1.5,y:1.5,a,hp:100,stam:100,ammo:d.ammo,lures:d.lures,samples:0,stepAcc:0,bob:0,cd:0,torch:true,
            eyeH:0.5,crouch:false},
    monster:{x:cellX(mi),y:cellY(mi),a:0,hp:100,state:'patrol',target:null,lastSeen:null,
             stun:0,atkCd:2.5,downT:0,enraged:false,loseT:0,biteT:0,roamT:2,pathT:0,path:null},
    items, lures:[], exit:{x:cellX(exitIdx),y:cellY(exitIdx)}, props, lamps,
    breaker:{x:cellX(bi),y:cellY(bi),on:false},
    blackout:false, amb:1,
    shots:0, hits:0, dmg:0, downs:0
  };
}

/* ---------------- 7. 输入 ---------------- */
function key(k){ return !!keys[k]; }

/* 键盘布局无关的键名：e.key 在 AZERTY/Dvorak 上会给出别的字符，
   而 e.code 是按物理位置命名的（AZERTY 的 Z 键 = KeyW），所以两者都记。 */
function keyId(e){
  if(e.code){
    if(/^Key[A-Z]$/.test(e.code)) return e.code.slice(3).toLowerCase();
    if(e.code==='ShiftLeft'||e.code==='ShiftRight') return 'shift';
    if(e.code==='Space') return ' ';
  }
  return e.key.toLowerCase();
}

window.addEventListener('keydown',e=>{
  const k=e.key.toLowerCase(), c=keyId(e);
  keys[k]=true; if(c!==k) keys[c]=true;
  if(k==='escape'||c==='escape'){
    if(state.phase==='play') pause();
    else if(state.phase==='paused') resume();
    return;
  }
  if(state.phase!=='play') return;
  if(k==='f'||c==='f'){
    state.player.torch=!state.player.torch;
    A.tone({freq:state.player.torch?880:300,type:'square',dur:.05,vol:.06});
  }
  if(k==='q'||c==='q') throwLure();
  if(k==='m'||c==='m'){
    A.muted=!A.muted;
    if(A.ready&&A.master) A.master.gain.value=A.muted?0:0.85;
    say(A.muted?'已静音（M 恢复）':'声音已恢复');
  }
  if(['w','a','s','d',' ','arrowup','arrowdown','arrowleft','arrowright'].indexOf(k)>=0||
     ['w','a','s','d'].indexOf(c)>=0) e.preventDefault();
},{passive:false});

window.addEventListener('keyup',e=>{
  const k=e.key.toLowerCase(), c=keyId(e);
  keys[k]=false; if(c!==k) keys[c]=false;
  if(k==='e'||c==='e') state.exitHold=0;
});

let dragging=false;
view.addEventListener('mousedown',e=>{
  if(e.button!==0) return;
  if(TOUCH) return;
  if(state.phase!=='play') return;
  dragging=true;
  if(!locked) requestLock();
  shoot();
});
window.addEventListener('mouseup',()=>{ dragging=false; });
view.addEventListener('mousemove',e=>{
  if(state.phase!=='play') return;
  if(locked) state.player.a+=e.movementX*0.0022;
  else if(dragging) state.player.a+=e.movementX*0.003;
});
window.addEventListener('contextmenu',e=>e.preventDefault());

function requestLock(){
  try{
    const r=view.requestPointerLock&&view.requestPointerLock();
    if(r&&r.catch) r.catch(()=>{});
  }catch(err){}
}
let wasLocked=false;
document.addEventListener('pointerlockchange',()=>{
  const now=(document.pointerLockElement===view);
  if(wasLocked&&!now&&state.phase==='play') pause();
  wasLocked=now;
  locked=now;
});
window.addEventListener('blur',()=>{
  for(const k in keys) keys[k]=false;
});

/* ---------------- 7.5 触屏控制 ---------------- */
const touch={mx:0,my:0,crouch:false,sprint:false};

function bindStick(){
  const el=$('#stick');
  if(!el) return;
  const knob=el.querySelector('i');
  let id=null, cx=0, cy=0;
  const R=52;
  const move=ev=>{
    let dx=ev.clientX-cx, dy=ev.clientY-cy;
    const d=Math.hypot(dx,dy)||1;
    const k=Math.min(1,R/d);
    dx*=k; dy*=k;
    knob.style.transform='translate('+dx.toFixed(1)+'px,'+dy.toFixed(1)+'px)';
    touch.mx=dx/R;
    touch.my=-dy/R;
  };
  el.addEventListener('pointerdown',ev=>{
    ev.preventDefault();
    id=ev.pointerId;
    try{ el.setPointerCapture(id); }catch(e){}
    const r=el.getBoundingClientRect();
    cx=r.left+r.width/2; cy=r.top+r.height/2;
    move(ev);
  });
  el.addEventListener('pointermove',ev=>{ if(ev.pointerId===id){ ev.preventDefault(); move(ev); } });
  const end=ev=>{
    if(ev&&ev.pointerId!==id) return;
    id=null; touch.mx=0; touch.my=0;
    knob.style.transform='';
  };
  el.addEventListener('pointerup',end);
  el.addEventListener('pointercancel',end);
}

function bindLook(){
  const el=$('#lookzone');
  if(!el) return;
  let id=null, lastX=0;
  el.addEventListener('pointerdown',ev=>{
    ev.preventDefault();
    id=ev.pointerId;
    lastX=ev.clientX;
    try{ el.setPointerCapture(id); }catch(e){}
  });
  el.addEventListener('pointermove',ev=>{
    if(ev.pointerId!==id) return;
    ev.preventDefault();
    const dx=ev.clientX-lastX;
    lastX=ev.clientX;
    if(state&&state.phase==='play') state.player.a+=dx*0.005;
  });
  const end=()=>{ id=null; };
  el.addEventListener('pointerup',end);
  el.addEventListener('pointercancel',end);
}

function bindTouchButtons(){
  const btns=document.querySelectorAll('.tb');
  for(let i=0;i<btns.length;i++){
    const b=btns[i];
    const act=b.getAttribute('data-act');
    b.addEventListener('pointerdown',ev=>{
      ev.preventDefault();
      if(!state||state.phase!=='play') return;
      if(act==='fire') shoot();
      else if(act==='lure') throwLure();
      else if(act==='torch'){
        state.player.torch=!state.player.torch;
        b.classList.toggle('on',state.player.torch);
        A.tone({freq:state.player.torch?880:300,type:'square',dur:.05,vol:.06});
      }
      else if(act==='sprint'){ touch.sprint=!touch.sprint; b.classList.toggle('on',touch.sprint); }
      else if(act==='crouch'){ touch.crouch=!touch.crouch; b.classList.toggle('on',touch.crouch); }
      else if(act==='use'){ keys['e']=true; }
      else if(act==='pause'){ pause(); }
    });
    const up=()=>{ if(act==='use') keys['e']=false; };
    b.addEventListener('pointerup',up);
    b.addEventListener('pointercancel',up);
    b.addEventListener('pointerleave',up);
  }
}

function initTouch(){
  if(!TOUCH) return;
  // 信箱画幅（?box=）是截图/对比用的，触屏层会压到黑边上，这种组合直接不启用
  if(BOXAR) return;
  document.body.classList.add('touch');
  const layer=$('#touch');
  if(layer) layer.hidden=false;
  bindStick(); bindLook(); bindTouchButtons();
  const upd=()=>document.body.classList.toggle('portrait',!BOXAR&&window.innerHeight>window.innerWidth*1.12);
  upd();
  window.addEventListener('resize',upd);
}

/* ---------------- 8. 动作 ---------------- */
/* 玩家当前"该去的那个点"：配电箱 / 闸门 / 最近没拿的样本 */
function objectivePoint(){
  const p=state.player;
  if(p.samples>=3&&!state.breaker.on) return {x:state.breaker.x,y:state.breaker.y};
  if(state.breaker.on) return {x:state.exit.x,y:state.exit.y};
  let best=null,bd=1e9;
  for(const it of state.items){
    if(it.taken||it.kind!=='sample') continue;
    const d=Math.hypot(it.x-p.x,it.y-p.y);
    if(d<bd){ bd=d; best=it; }
  }
  return best?{x:best.x,y:best.y}:null;
}

function noiseAt(x,y,r){
  const m=state.monster;
  if(m.state==='down'||m.stun>0) return;
  if(Math.hypot(m.x-x,m.y-y)>r) return;
  // 大到超过阈值（疾跑 / 开枪）就不只是"去看看"了——直接锁定位置转追击。
  // 之前所有噪声都只触发 investigate，导致"器张地跑来跑去"反而更快通关（参数扫描实测 70% vs 40%）。
  if(r>=12&&m.state!=='chase'){
    // 听见你在跑：不再追着你的位置，绕到你前进方向的前方去等（埋伏）
    const v=state.pvel||{x:0,y:0};
    const sp=Math.hypot(v.x,v.y);
    if(sp>0.7){
      const lead=8;
      let tx=clamp(x+v.x/sp*lead,1,MW-2), ty=clamp(y+v.y/sp*lead,1,MH-2);
      if(isWall(tx,ty)){
        const f=freePoint(tx,ty);
        if(f){ tx=f.x; ty=f.y; }
      }
      if(!isWall(tx,ty)){
        m.state='ambush';
        m.target={x:tx,y:ty};
        m.ambT=7; m.path=null; m.pathT=0; m.loseT=0;
        A.growl(.6,0);
        if(state.revealT<=0){ state.revealT=1; say('它没有追过来——它绕到了前面。'); }
        return;
      }
    }
  }
  if(r>=12&&m.state!=='chase'){
    // 实验规则（?guard=1）：听见你在跑，它不去追你，而是去守你下一步必须去的点
    if(GUARD){
      const op=objectivePoint();
      if(op){
        m.state='ambush'; m.target={x:op.x,y:op.y}; m.ambT=12;
        m.path=null; m.pathT=0; m.loseT=0;
        A.growl(.6,0);
        if(state.revealT<=0){ state.revealT=1; say('它没追你——它往你该去的地方走了。'); }
        return;
      }
    }
    m.state='chase';
    m.lastSeen={x,y};
    m.interceptT=2.2;          // 听见大声响：按你的移动方向抄近路堵你
    A.growl(.6,0);
    if(state.revealT<=0){ state.revealT=1; say('它听见你了。'); }
  }else if(m.state!=='chase'){
    m.state='investigate'; m.target={x,y};
  }else if(r>=12){ m.lastSeen={x,y}; m.interceptT=2.2; }
  m.loseT=0;
}

function shoot(){
  const p=state.player;
  if(state.phase!=='play'||p.cd>0) return;
  if(p.ammo<=0){ A.dry(); p.cd=.35; say('空了。'); return; }
  // 瞄准的是已经塌下去的它：不扣子弹也不出声，直接告诉玩家别浪费
  const _m=state.monster;
  const _dx=_m.x-p.x, _dy=_m.y-p.y, _d=Math.hypot(_dx,_dy);
  const _aim=_d<15&&Math.abs(angDiff(Math.atan2(_dy,_dx),p.a))<0.085&&hasLOS(p.x,p.y,_m.x,_m.y);
  if(_aim&&_m.state==='down'&&!flag('nofix')){
    p.cd=.45;
    say('它已经塌下去了——八秒后才会起来。省着点子弹。');
    return;
  }
  p.ammo--; p.cd=.46; state.shots++;
  state.muzzle=.09; state.shake=Math.max(state.shake,.7);
  state.noiseVis=1;
  A.shot();
  HUD.cross.classList.add('kick');
  setTimeout(()=>HUD.cross.classList.remove('kick'),70);
  noiseAt(p.x,p.y,20);

  const m=state.monster;
  const dx=m.x-p.x, dy=m.y-p.y, d=Math.hypot(dx,dy);
  const diff=Math.abs(angDiff(Math.atan2(dy,dx),p.a));
  if(d<15&&diff<CONE&&hasLOS(p.x,p.y,m.x,m.y)&&m.state!=='down'){
    state.hits++; m.hp-=34;
    A.splat();
    if(m.hp<=0) downMonster();
    else{
      m.stun=.95; m.state='chase';
      m.target={x:p.x,y:p.y}; m.lastSeen={x:p.x,y:p.y};
      if(state.revealT<=0){ state.revealT=1; say('打中了——但它只是后退了一步。'); }
    }
  }
}

function downMonster(){
  const m=state.monster;
  m.state='down'; m.downT=DOWNT; m.hp=0; m.enraged=true;
  if(RAGE) m.rageLv=(m.rageLv||1)+1;   // 实验：每被打倒一次永久更快
  state.downs++;
  A.screech();
  say('它塌下去了。八秒，然后它会带着怒气回来。');
  state.shake=1.2;
}

function throwLure(){
  const p=state.player;
  if(p.lures<=0){ A.dry(); say('声诱器用完了。'); return; }
  p.lures--;
  const dx=Math.cos(p.a), dy=Math.sin(p.a);
  let lx=p.x, ly=p.y;
  for(let s=0.6;s<4.2;s+=0.3){
    const nx=p.x+dx*s, ny=p.y+dy*s;
    if(isWall(nx,ny)) break;
    lx=nx; ly=ny;
  }
  state.lures.push({x:lx,y:ly,life:11,ph:0});
  A.beacon();
  const m=state.monster;
  if(m.state!=='down'&&m.stun<=0){
    if(m.state!=='chase'){
      m.state='investigate';
      m.target={x:lx,y:ly};
    }else if(state.blackout){
      // 断电后连追击中的它也会被带偏一下；但只要还看得见你，下一帧会重新锁定
      m.state='investigate';
      m.target={x:lx,y:ly};
      m.path=null;
    }
  }
}

/* 装载样本、恢复供电：整层都会听见 */
function throwBreaker(){
  if(state.breaker.on) return;
  state.breaker.on=true;
  state.blackout=false;
  state.amb=1;
  state.brkHold=0;
  state.mimicT=Math.max(state.mimicT,6);
  A.alarm();
  state.shake=1.1;
  const m=state.monster;
  if(m.state!=='down'){
    m.state='chase';
    m.target={x:state.player.x,y:state.player.y};
    m.lastSeen={x:state.player.x,y:state.player.y};
    m.loseT=0;
    m.path=null;
  }
  say('样本锁解除。整层都听见了——跑向闸门。');
  HUD.white.style.opacity='.22';
  setTimeout(()=>{ HUD.white.style.opacity='0'; },200);
}

/* 断电段：第二份样本到手后，照明塌掉、它听觉翻倍 */
function triggerBlackout(){
  if(state.blackout) return;
  state.blackout=true;
  state.amb=0.52;
  state.mimicT=Math.min(state.mimicT,6);
  say('备用电源断了。剩下的路，只能让它一直听错方向。');
  A.powerDown();
  state.shake=0.9;
  HUD.white.style.opacity='.3';
  setTimeout(()=>{ HUD.white.style.opacity='0'; },200);
}

/* ---------------- 9. 更新 ---------------- */
function update(dt){
  const p=state.player, m=state.monster;
  state.t+=dt;
  state.runTime+=dt;

  // 手电闪烁
  state.flickT+=dt;
  let target=1+Math.sin(state.flickT*19)*.018+Math.sin(state.flickT*6.1)*.014;
  if(Math.random()<.0035) target*=.55;
  state.flick+=(target-state.flick)*Math.min(1,dt*14);

  state.muzzle=Math.max(0,state.muzzle-dt);
  state.shake=Math.max(0,state.shake-dt*3.2);
  p.cd=Math.max(0,p.cd-dt);
  m.atkCd=Math.max(0,m.atkCd-dt);
  if(state.msgT>0){ state.msgT-=dt; if(state.msgT<=0) HUD.msg.classList.remove('on'); }
  if(state.revealT>0) state.revealT-=dt;
  if(state.hintT>0) state.hintT-=dt;
  if(state.medWarnT>0) state.medWarnT-=dt;

  // 被咬的镜头拽动：角度和俯仰都快速回正
  if(state.camYaw&&!state.yankHold){
    state.camYaw*=Math.max(0,1-dt*7.5);
    if(Math.abs(state.camYaw)<0.002) state.camYaw=0;
  }
  if(state.yankP){
    state.yankP*=Math.max(0,1-dt*6);
    if(Math.abs(state.yankP)<0.4) state.yankP=0;
  }

  // 时间越久，收容失效越严重（上限由难度决定）
  const huntCap=state.d?state.d.hunt:0.42;
  state.hunt=1+Math.min(huntCap,state.runTime/260*huntCap);
  const bi=state.beatIdx||0;
  if(BEATS[bi]&&state.runTime>BEATS[bi][0]){
    say(BEATS[bi][1]);
    A.growl(.5,0);
    state.beatIdx=bi+1;
  }

  /* 移动 */
  let fwd=(key('w')?1:0)-(key('s')?1:0);
  let str=(key('d')?1:0)-(key('a')?1:0);
  const turn=(key('arrowright')?1:0)-(key('arrowleft')?1:0);
  p.a+=turn*2.5*dt;

  // 先把触屏摇杆的值接进来，再判断"要不要疾跑"——
  // 顺序反了的话，触屏的「跑」按钮永远不会生效
  if(TOUCH){ fwd=touch.my; str=touch.mx; }
  let wantSprint=((keys['shift']===true)||touch.sprint)&&(fwd!==0||str!==0)&&p.stam>1;
  if(botOn){
    const c=botThink(dt);
    fwd=c.fwd; str=c.str;
    wantSprint=c.sprint&&p.stam>6;
    if(BOTMODE==='loud') wantSprint=true;
  }
  // 潜行：按住 C 蹲下，视野压低、几乎不出声
  const crouching = keys['c']===true||FORCE_CROUCH||touch.crouch||(botOn&&BOTMODE==='quiet');
  if(crouching) wantSprint=false;
  p.eyeH=(p.eyeH||0.5)+((crouching?0.34:0.5)-(p.eyeH||0.5))*Math.min(1,dt*9);
  p.crouch=crouching;

  let speed=crouching?CROUCH:WALK;
  if(wantSprint){ speed=SPRINT; p.stam=Math.max(0,p.stam-32*dt); }
  else p.stam=Math.min(100,p.stam+12*dt);

  let vx=Math.cos(p.a)*fwd-Math.sin(p.a)*str;
  let vy=Math.sin(p.a)*fwd+Math.cos(p.a)*str;
  const len=Math.hypot(vx,vy);
  const px0=p.x, py0=p.y;
  if(len>0.0001){
    vx/=len; vy/=len;
    // 摇杆推多少走多快；键盘输入天然是满推
    const mag=Math.min(1,Math.hypot(fwd,str));
    const step=speed*dt*mag;
    const nx=p.x+vx*step, ny=p.y+vy*step;
    if(freeSpot(nx,p.y,PR)) p.x=nx;
    if(freeSpot(p.x,ny,PR)) p.y=ny;
    p.bob+=step*6.2;
    p.stepAcc+=step;
    state.mvCount=(state.mvCount||0)+1;
    state.mvFail=(state.mvFail||0)+(freeSpot(nx,p.y,PR)?0:1);
    const stride=crouching?1.05:(wantSprint?1.05:.78);
    if(p.stepAcc>stride){ p.stepAcc=0; A.step(crouching?.24:(wantSprint?1:.52),0); }
    // 开局宽限：它还没"注意到"你，走动声暂时减半（开枪依然是满噪声）
    const inGrace=state.runTime<((state.d&&state.d.grace)||0);
    // 噪声半径：蹲走 3.2 / 走路 9 / 疾跑 20（→ 参数扫描显示 6.5m 在 29×29 图里几乎"够不到"它）
    const nr=(crouching?3.2:(wantSprint?20:9)*(state.hunt||1))
             *(state.blackout?1.8:1)
             *(state.d?state.d.hear:1)
             *(inGrace?0.45:1);
    p.lastNoise=nr;
    noiseAt(p.x,p.y,nr);
  }else{
    // 站着不动时明确归零，否则调试面板会一直显示上次的噪声值（HUD 本来就靠 len 门控，不受影响）
    p.lastNoise=0;
  }

  // 玩家速度（平滑）：用于它"抄近路"预测你的位置
  if(!state.pvel) state.pvel={x:0,y:0};
  if(dt>0.0001){
    const k=Math.min(1,dt*7);
    state.pvel.x+=(((p.x-px0)/dt)-state.pvel.x)*k;
    state.pvel.y+=(((p.y-py0)/dt)-state.pvel.y)*k;
  }

  // 声音可视化：把噪声半径映射成 0~1（20m 封顶），让"有多吵"变成看得见的东西
  const nTarget=(len>0.0001)?clamp((p.lastNoise||0)/20,0,1):0;
  const nk=nTarget>(state.noiseVis||0)?16:2.4;
  state.noiseVis=(state.noiseVis||0)+(nTarget-(state.noiseVis||0))*Math.min(1,dt*nk);

  /* 拾取 */
  for(const it of state.items){
    if(it.taken) continue;
    if(Math.hypot(it.x-p.x,it.y-p.y)>0.78) continue;
    if(it.kind==='sample'){
      // 上限保护：调试参数 ?samples=3 会把计数先置满，地图上仍有 3 个样本，
      // 不夹住就会出现"样本 6/3"这种 HUD 文案（正常流程下不会有第 4 个样本）
      it.taken=true; p.samples=Math.min(3,p.samples+1); A.pickup();
      if(p.samples<3) say('收容样本 '+p.samples+' / 3');
      else if(state.breaker.on) say('三份样本齐了。闸门锁已解除，去开门。');
      else say('三份样本齐了。送回配电箱解除闸门锁。');
      if(p.samples>=3) state.hintT=4;
    }else if(it.kind==='ammo'){
      it.taken=true; p.ammo+=4; A.pickup(); say('手枪弹 +4');
    }else if(it.kind==='med'){
      // 满血时不消耗：急救包是稀缺资源，不该因为路过就被抹掉
      if(p.hp>=100&&!flag('nofix')){
        if(state.medWarnT<=0){ state.medWarnT=2.5; say('生命已满，急救包留着。'); }
        continue;
      }
      it.taken=true; p.hp=Math.min(100,p.hp+35); A.pickup(); say('急救包 · 生命 +35');
    }else if(it.kind==='lure'){
      it.taken=true; p.lures+=2; A.pickup(); say('声诱器 +2');
    }
  }

  if(!state.blackout&&!state.breaker.on&&p.samples>=2) triggerBlackout();

  /* 声诱器 */
  for(let i=state.lures.length-1;i>=0;i--){
    const l=state.lures[i];
    l.life-=dt; l.ph+=dt;
    if(l.life<=0){ state.lures.splice(i,1); continue; }
    if(Math.floor(l.ph*2)!==Math.floor((l.ph-dt)*2)) A.beacon();
    if(m.state!=='chase'&&m.state!=='down'&&m.stun<=0){
      if(Math.hypot(m.x-l.x,m.y-l.y)<16){ m.state='investigate'; m.target={x:l.x,y:l.y}; }
    }
  }

  updateMonster(dt);

  /* 拟声 */
  state.mimicT-=dt;
  if(state.mimicT<=0){
    state.mimicT=state.blackout?rand(8,16):rand(13,24);
    mimicCall();
  }

  /* 环境声：远处金属、滴水、门轴 */
  state.ambT=(state.ambT==null?rand(6,14):state.ambT)-dt;
  if(state.ambT<=0){ state.ambT=rand(16,34); A.distant(rand(-1,1)); }

  /* 心跳：它在附近，或者你快死了 */
  const md=Math.hypot(m.x-p.x,m.y-p.y);
  const nearK=md<13?clamp(1-md/13,0,1):0;
  const hurtK=p.hp<35?clamp(1-p.hp/35,0,1)*0.55:0;
  const hbK=Math.max(nearK,hurtK);
  if(hbK>0.02){
    state.heartT-=dt;
    if(state.heartT<=0){
      state.heartT=60/(62+70*hbK);
      A.stat.heart=(A.stat.heart||0)+1;
      A.heart(.05+.11*hbK);
    }
  }

  /* 喘息：体力见底时自己能听见 */
  if(p.stam<24&&len>0.0001){
    state.breathT=(state.breathT||0)-dt;
    if(state.breathT<=0){ state.breathT=0.95; A.breath(clamp(1-p.stam/24,0,1)*0.9,0); }
  }
  /* 耳鸣：血量越低越明显 */
  const tin=p.hp<35?(35-p.hp)/35*0.014:0;
  if(Math.abs(tin-(state.tin||0))>0.0012){ state.tin=tin; A.flatline(tin); }

  /* 配电箱：把样本装进去 */
  const bd=Math.hypot(state.breaker.x-p.x,state.breaker.y-p.y);
  if(bd<1.7&&!state.breaker.on&&p.samples>=3){
    state.brkHold=(state.brkHold||0)+(key('e')?dt:0);
    if(state.brkHold>1.4) throwBreaker();
  }else state.brkHold=0;

  /* 出口 */
  const ed=Math.hypot(state.exit.x-p.x,state.exit.y-p.y);
  const gateOpen=p.samples>=3&&state.breaker.on;
  if(ed<1.9&&gateOpen){
    state.exitHold+=key('e')?dt:0;
    if(state.exitHold>1.6){ winGame(); return; }
  }else if(ed<1.9){
    if(state.hintT<=0) state.hintT=1.5;
  }else state.exitHold=0;

  if(p.hp<=0) dieGame();
}

function updateMonster(dt){
  if(FREEZE) return;
  const m=state.monster, p=state.player;
  const d=Math.hypot(p.x-m.x,p.y-m.y);

  if(m.biteT>0) m.biteT-=dt;

  if(m.state==='down'){
    m.downT-=dt;
    if(m.downT<=0){
      m.state='chase'; m.hp=100; m.target={x:p.x,y:p.y}; m.stun=0; m.atkCd=1;
      A.growl(.55,0);
      if(state.revealT<=0){ state.revealT=1; say('它站起来了。'); }
    }
    return;
  }
  if(m.stun>0){ m.stun-=dt; return; }

  const los=d<16&&hasLOS(m.x,m.y,p.x,p.y);
  const sightRange=m.enraged?14:12;
  const litBonus=p.torch?11:4.6;
  // 近身感知：贴到 4.2m 内（断电后 5.4m），不看光线也能确定你的位置
  const sees=(los&&d<Math.min(sightRange,litBonus))||d<(state.blackout?5.4:4.2);

  // 定期扫荡：只要离得远，它就会主动往玩家这片摸过来
  // 开局有一段"它还没注意到你"的宽限（噩梦档更长），避免出生就被追死
  const grace=state.d?state.d.grace:6;
  m.huntT=(m.huntT||0)+dt;
  if(m.state==='patrol'&&m.huntT>(state.d?state.d.sweep:16)&&state.runTime>grace&&d>9){
    m.huntT=0;
    const t=freePoint(p.x+rand(-1.5,1.5),p.y+rand(-1.5,1.5))||{x:p.x,y:p.y};
    m.state='investigate';
    m.target=t;
    m.path=null;
    A.growl(.45,0);
  }

  // 调查超时：追不到就放弃，避免卡死在够不着的点
  if(m.state==='investigate') m.invT=(m.invT||0)+dt; else m.invT=0;

  if(sees||d<1.6){
    if(m.state!=='chase'){
      A.growl(.7,0);
      if(state.revealT<=0){ state.revealT=1.2; say('它看见你了。'); }
      // 第一次被看见：短暂定格（时间变慢 + 红边 + 低频重音），只放一次
      if(!state.revealed){
        state.revealed=true;
        state.revealSlow=0.75;
        state.shake=Math.max(state.shake,1.4);
        A.stinger();
        HUD.hurt.style.opacity='.6';
        setTimeout(()=>{ HUD.hurt.style.opacity='0'; },520);
      }
    }
    m.state='chase';
    m.lastSeen={x:p.x,y:p.y};
    m.loseT=0;
  }else if(m.state==='chase'){
    m.loseT+=dt;
    if(m.loseT>4.2){ m.state='investigate'; m.target=m.lastSeen?{x:m.lastSeen.x,y:m.lastSeen.y}:null; }
  }

  if(m.state==='chase'){
    // 听到大声响时，它不追"你现在在哪"，而是往你前方 1.6 秒的位置插过去
    if(m.interceptT>0&&state.pvel){
      m.interceptT-=dt;
      const lead=1.6;
      let tx=p.x+state.pvel.x*lead, ty=p.y+state.pvel.y*lead;
      tx=clamp(tx,1,MW-2); ty=clamp(ty,1,MH-2);
      if(isWall(tx,ty)){
        const f=freePoint(tx,ty);
        if(f){ tx=f.x; ty=f.y; } else { tx=p.x; ty=p.y; }
      }
      m.target={x:tx,y:ty};
    }else{
      m.target={x:p.x,y:p.y};
    }
  }else if(m.state==='patrol'){
    m.roamT-=dt;
    if(!m.target||m.roamT<=0||Math.hypot(m.x-m.target.x,m.y-m.target.y)<.6){
      m.roamT=rand(2.5,5.5);
      const cand=[];
      for(let i=0;i<12;i++){
        const bx=i<4?m.x:p.x+rand(-4,4);
        const by=i<4?m.y:p.y+rand(-4,4);
        const nx=bx+rand(-4,4), ny=by+rand(-4,4);
        if(!isWall(nx,ny)) cand.push({x:nx,y:ny});
      }
      m.target=cand.length?pick(cand):{x:p.x,y:p.y};
      m.path=null;
    }
  }else if(m.state==='investigate'){
    if(!m.target) m.state='patrol';
    else if(Math.hypot(m.x-m.target.x,m.y-m.target.y)<.45){ m.target=null; m.state='patrol'; m.roamT=0; m.invT=0; }
    else if(m.invT>9){ m.target=null; m.state='patrol'; m.roamT=0; m.invT=0; }
  }

  // 埋伏：走到你前方那个点，然后蹲着等你自投罗网
  if(m.state==='ambush'){
    m.ambT-=dt;
    const reached=!m.target||Math.hypot(m.x-m.target.x,m.y-m.target.y)<1.1;
    if(reached||m.ambT<=0){
      m.target=null; m.ambT=0;
      m.state='patrol'; m.roamT=2.5; m.path=null;
    }
  }

  if(m.target){
    m.pathT=(m.pathT||0)-dt;
    if(m.pathT<=0){
      m.pathT=0.55;
      m.path=(m.state==='chase'||m.state==='investigate'||m.state==='ambush')?bfsPath(m.x,m.y,m.target.x,m.target.y):null;
    }
    if(m.path&&m.path.length){
      while(m.path.length>1&&Math.hypot(m.path[0].x-m.x,m.path[0].y-m.y)<0.45) m.path.shift();
    }
    const aim=(m.path&&m.path.length)?m.path[0]:m.target;
    const dx=aim.x-m.x, dy=aim.y-m.y;
    const dl=Math.hypot(dx,dy);
    if(dl>.02){
      const rageK=RAGE?(1+0.12*Math.max(0,(m.rageLv||1)-1)):1;
  const spd=(m.state==='chase'?(m.enraged?3.6:3.35):(m.state==='investigate'?2.25:(m.state==='ambush'?2.35:1.45)))*rageK
                *(state.hunt||1)*(state.d?state.d.speed:1);
      const step=spd*dt;
      const ux=dx/dl*step, uy=dy/dl*step;
      let moved=false;
      if(freeSpot(m.x+ux,m.y,0.32)){ m.x+=ux; moved=true; }
      if(freeSpot(m.x,m.y+uy,0.32)){ m.y+=uy; moved=true; }
      if(!moved){
        if(freeSpot(m.x+uy*1.4,m.y+ux*1.4,0.32)){ m.x+=uy*1.2*step; m.y+=ux*1.2*step; }
        else if(freeSpot(m.x-uy*1.4,m.y-ux*1.4,0.32)){ m.x-=uy*1.2*step; m.y-=ux*1.2*step; }
        else if(m.state!=='chase'){ m.target=null; m.roamT=0; }
      }
      m.a=Math.atan2(dy,dx);

      // 脚步声：按画面方位声像平移，玩家能靠听判断它在哪边
      // 步幅 1.25m + 最小间隔 0.2s，避免追击时变成"机枪脚步"
      m.stepAcc=(m.stepAcc||0)+step;
      m.stepT=(m.stepT||0)-dt;
      if(m.stepAcc>1.25&&m.stepT<=0){
        m.stepAcc=0;
        m.stepT=0.2;
        const dd=Math.hypot(m.x-p.x,m.y-p.y);
        if(dd<15){
          const pan=clamp(angDiff(Math.atan2(m.y-p.y,m.x-p.x),p.a),-1,1);
          A.heavyStep(clamp(1-dd/15,0,1)*0.9,pan);
        }
      }
      // 远处的拖行声：补上 8~22m 这一段，玩家全程能"听出距离"
      m.dragAcc=(m.dragAcc||0)+step;
      if(m.dragAcc>1.5){
        m.dragAcc=0;
        const dd2=Math.hypot(m.x-p.x,m.y-p.y);
        if(dd2>8&&dd2<22){
          const pan=clamp(angDiff(Math.atan2(m.y-p.y,m.x-p.x),p.a),-1,1);
          A.drag(clamp(1-(dd2-8)/14,0,1),pan);
        }
      }
    }
  }

  // 攻击
  if(d<1.0&&m.atkCd<=0){
    m.atkCd=m.enraged?1.5:1.9;
    m.biteT=.45;
    const dmg=m.enraged?24:20;
    p.hp-=dmg; state.dmg+=dmg;
    state.shake=1.6;
    // 被咬的手感：镜头朝它的方向被拽一下 + 0.25 秒减速
    const relA=angDiff(Math.atan2(m.y-p.y,m.x-p.x),p.a);
    state.camYaw=clamp(relA,-1.4,1.4)*0.32;
    state.maxYank=Math.max(state.maxYank||0,Math.abs(state.camYaw)*57.3);
    state.yankP=6;
    state.hitSlow=0.25;
    A.hurt(); A.screech();
    HUD.hurt.style.opacity='1';
    setTimeout(()=>{ HUD.hurt.style.opacity='0'; },260);
    // 方向性受击提示：红边出现在被咬的那一侧
    if(HUD.hurtside){
      const rel=angDiff(Math.atan2(m.y-p.y,m.x-p.x),p.a)*180/Math.PI;
      HUD.hurtside.classList.remove('flash');
      void HUD.hurtside.offsetWidth;
      HUD.hurtside.style.transform='rotate('+(90+rel).toFixed(0)+'deg)';
      HUD.hurtside.classList.add('flash');
    }
    const ux=(p.x-m.x)/(d||1), uy=(p.y-m.y)/(d||1);
    for(let i=0;i<3;i++){
      if(freeSpot(p.x+ux*.16,p.y,PR)) p.x+=ux*.16;
      if(freeSpot(p.x,p.y+uy*.16,PR)) p.y+=uy*.16;
    }
    say('它咬到了你。跑。');
  }

  if(m.state==='chase'&&Math.random()<dt*1.6){
    const v=clamp(1-d/14,0,1);
    A.growl(.16+.2*v,clamp(angDiff(Math.atan2(m.y-p.y,m.x-p.x),p.a),-1,1));
  }
}

function mimicCall(){
  const p=state.player, m=state.monster;
  const fromMonster=Math.random()<0.6;
  const base=m.state==='chase'?Math.atan2(p.y-m.y,p.x-m.x):rand(0,TAU);
  const ang=base+rand(-0.9,0.9);
  const rel=angDiff(ang,p.a);
  const pan=clamp(Math.sin(rel)*1.1,-1,1);
  const dirIdx=Math.round(((((ang-p.a)%TAU)+TAU)%TAU)/(TAU/8))%8;
  A.mimic(pan,.85);
  say('「'+pick(MIMIC)+'」','声音来自 · '+DIRS[dirIdx]+(fromMonster?'':''));
}

/* ---------------- 10. 自动玩家（调试/演示） ---------------- */
const bot={path:[],downsSeen:0,retreat:0};

function botThink(dt){
  const p=state.player, m=state.monster;
  const mdNow=Math.hypot(m.x-p.x,m.y-p.y);

  // 被贴上来了：站定、转身、开枪（像人一样应对）
  if(m.state==='chase'&&mdNow<6&&hasLOS(p.x,p.y,m.x,m.y)){
    p.a=Math.atan2(m.y-p.y,m.x-p.x);
    if(p.lures>0&&mdNow<3.5&&rnd()<0.04) throwLure();
    if(AIMJ) p.a+=rand(-AIMJ,AIMJ);
    shoot();
    return {fwd:0,str:0,sprint:false};
  }

  let target=null;
  const left=state.items.filter(i=>i.kind==='sample'&&!i.taken);
  if(left.length){
    let best=null, bd=1e9;
    for(const it of left){
      const d=Math.hypot(it.x-p.x,it.y-p.y);
      if(d<bd){ bd=d; best=it; }
    }
    target={x:best.x,y:best.y};
  }else if(p.samples>=3){
    target=state.breaker.on
      ? {x:state.exit.x,y:state.exit.y}
      : {x:state.breaker.x,y:state.breaker.y};
  }
  // BFS 寻路（每帧重建，29×29 很便宜）。已知限制：极少数格子几何下，
  // 首航点会落在身后导致原地打转（seed 15 可复现），这属于测试工具的缺陷，不是游戏逻辑问题。
  if(target){
    bot.path=bfsPath(p.x,p.y,target.x,target.y);
    if(bot.path.length>1) bot.path.shift();
    while(bot.path.length>1&&Math.hypot(bot.path[0].x-p.x,bot.path[0].y-p.y)<0.5) bot.path.shift();
    // 航点在身后就丢掉，避免来回摆
    if(bot.path.length>1&&Math.abs(angDiff(Math.atan2(bot.path[0].y-p.y,bot.path[0].x-p.x),p.a))>1.4){
      bot.path.shift();
    }
    if(bot.path.length){
      const wp=bot.path[0];
      p.a=Math.atan2(wp.y-p.y,wp.x-p.x);
    }
  }
  const md=Math.hypot(m.x-p.x,m.y-p.y);
  const facing=Math.abs(angDiff(Math.atan2(m.y-p.y,m.x-p.x),p.a))<0.2;
  if(md<12&&facing&&hasLOS(p.x,p.y,m.x,m.y)&&m.state!=='down'){
    if(AIMJ) p.a+=rand(-AIMJ,AIMJ);   // 模拟手抖：角度偏了就会打空
    shoot();
  }
  if(md<6&&m.state==='chase'&&p.lures>0&&rnd()<0.02) throwLure();
  keys['e']=(
    (p.samples>=3&&state.breaker.on&&Math.hypot(state.exit.x-p.x,state.exit.y-p.y)<1.6)||
    (p.samples>=3&&!state.breaker.on&&Math.hypot(state.breaker.x-p.x,state.breaker.y-p.y)<1.5)
  );
  // ?bot2=1：它在倒地时不能行动，噪声没有代价——这段窗口里疾跑是纯粹的时间收益
  return {fwd:1,str:0,sprint:(m.state==='chase'&&md>2)||(BOT2&&m.state==='down')};
}

/* ---------------- 11. 渲染 ---------------- */
function lightAt(dist,angOff,torch,extra){
  const ad=Math.abs(angOff);
  const beam=ad<0.80?(1-ad/0.80)*(1-ad/0.80):0;
  const core=Math.exp(-ad*ad*70);
  const spill=0.06*Math.exp(-ad*ad*2.6);
  const near=1/(1.15+dist*dist*0.058);
  const fog=1/(1+dist*dist*0.05);
  return Math.min(2.3,(0.019+spill+(torch?(beam*1.25+core*1.5)*near:0)+(extra||0))*fog);
}

const BOXAR=BOX&&BOX.length===2&&BOX[0]>0&&BOX[1]>0?BOX[0]/BOX[1]:null;

function resize(){
  const SW=Math.max(1,window.innerWidth), SH=Math.max(1,window.innerHeight);
  let cssW=SW, cssH=SH;
  if(BOXAR){
    if(SW/SH>BOXAR){ cssH=SH; cssW=Math.round(SH*BOXAR); }
    else { cssW=SW; cssH=Math.round(SW/BOXAR); }
  }
  const frame=$('#frame');
  if(frame){
    frame.style.width=cssW+'px'; frame.style.height=cssH+'px';
    frame.style.left=Math.round((SW-cssW)/2)+'px';
    frame.style.top=Math.round((SH-cssH)/2)+'px';
  }
  const hudEl=$('#hud');
  if(hudEl) hudEl.classList.toggle('narrow', cssW<620);
  const s=R.scale;
  const px=300000*(s/0.62)*(s/0.62);
  const ar=cssW/cssH;
  let W=Math.round(Math.sqrt(px*ar)), H=Math.round(W/ar);
  if(RES&&RES[0]>0&&RES[1]>0){ W=RES[0]; H=RES[1]; }
  if(W>1180){ W=1180; H=Math.round(W/ar); }
  if(H>820){ H=820; W=Math.round(H*ar); }
  if(W<200){ W=200; H=Math.round(W/ar); }
  if(W===R.W&&H===R.H) return;
  R.W=W; R.H=H;
  view.width=W; view.height=H;
  R.focal=(W/2)/TAN;
  R.z=new Float32Array(W);
  R.rdF=new Float32Array(H); R.rkF=new Float32Array(H);
  R.rdC=new Float32Array(H); R.rkC=new Float32Array(H);
  R.img=ctx.createImageData(W,H);
  R.buf=new Uint32Array(R.img.data.buffer);
  ctx.imageSmoothingEnabled=false;
  perfSkip=3;
  vigC=null;
}

function render(){
  const W=R.W,H=R.H,p=state.player,m=state.monster,buf=R.buf,z=R.z,focal=R.focal;
  // 被咬时镜头会朝它甩一下：只在渲染里偏，不改玩家真实朝向
  const camA=p.a+(state.camYaw||0);
  R.camA=camA;
  const cosA=Math.cos(camA), sinA=Math.sin(camA);
  const dirX=cosA, dirY=sinA;
  const planeX=-sinA*TAN, planeY=cosA*TAN;
  const halfH=H*.5;
  const torch=p.torch?state.flick:0;
  // 抖动用 Math.random：渲染不该消耗种子随机流，否则"无渲染模拟"和真实运行会走向不同
  const shift=Math.round(Math.sin(p.bob*0.9)*2.0+(state.shake>0?(Math.random()*2-1)*state.shake*7:0)+(state.yankP||0)+(state.deathPitch||0));
  pitchPx=shift;
  const horizon=halfH+shift;

  // 逐行距离缓存（eye = 眼睛离地高度，蹲下时更低）
  const eye=p.eyeH||0.5;
  for(let y=0;y<H;y++){
    const df=y-horizon, dc=horizon-y;
    if(df>0.6){ const t=(focal*eye)/df; R.rdF[y]=t; R.rkF[y]=1/((1.15+t*t*0.058)*(1+t*t*0.05)); }
    else { R.rdF[y]=0; R.rkF[y]=0; }
    if(dc>0.6){ const t=(focal*(1-eye))/dc; R.rdC[y]=t; R.rkC[y]=1/((1.15+t*t*0.058)*(1+t*t*0.046)); }
    else { R.rdC[y]=0; R.rkC[y]=0; }
  }

  for(let x=0;x<W;x++){
    const camX=2*x/W-1;
    const rayX=dirX+planeX*camX, rayY=dirY+planeY*camX;

    let mapX=p.x|0, mapY=p.y|0;
    const ddx=rayX===0?1e30:Math.abs(1/rayX);
    const ddy=rayY===0?1e30:Math.abs(1/rayY);
    let stepX,stepY,sdx,sdy;
    if(rayX<0){ stepX=-1; sdx=(p.x-mapX)*ddx; } else { stepX=1; sdx=(mapX+1-p.x)*ddx; }
    if(rayY<0){ stepY=-1; sdy=(p.y-mapY)*ddy; } else { stepY=1; sdy=(mapY+1-p.y)*ddy; }

    let side=0, texIdx=0, g=0;
    while(g++<240){
      if(sdx<sdy){ sdx+=ddx; mapX+=stepX; side=0; }
      else { sdy+=ddy; mapY+=stepY; side=1; }
      if(mapX<0||mapY<0||mapX>=MW||mapY>=MH){ texIdx=0; break; }
      if(grid[mapY*MW+mapX]===1){ texIdx=wallType[mapY*MW+mapX]; break; }
    }
    let perp=side===0?((mapX-p.x+(1-stepX)/2)/(rayX||1e-6)):((mapY-p.y+(1-stepY)/2)/(rayY||1e-6));
    if(!isFinite(perp)||perp<0.05) perp=0.05;

    const angOff=Math.atan(camX*TAN);
    const ad=Math.abs(angOff);
    const beam=ad<0.80?(1-ad/0.80)*(1-ad/0.80):0;
    const core=Math.exp(-ad*ad*70);
    const spillC=torch*0.075*(state.amb||1)*Math.exp(-ad*ad*2.6);
    const bsum=torch*(beam*1.25+core*1.5);
    const extra=state.muzzle*1.7;
    const amb0=0.019*(state.amb||1);
    const L=Math.min(1.9,(amb0+spillC+bsum/(1.15+perp*perp*0.058)+extra)/(1+perp*perp*0.052));
    z[x]=perp;

    const lineH=focal/perp;
    const top=horizon-lineH*.5;
    const bot=top+lineH;
    const topI=Math.max(0,Math.ceil(top)), botI=Math.min(H,Math.ceil(bot));

    // 墙面
    if(L<0.02){
      for(let y=topI;y<botI;y++) buf[y*W+x]=0xff000000;
    }else{
      let wallX=side===0?(p.y+perp*rayY):(p.x+perp*rayX);
      wallX+=h1(mapX*57.3+mapY*91.7)*0.87;
      wallX-=Math.floor(wallX);
      let vx=(wallX*TEXN)|0;
      if(vx<0)vx=0; else if(vx>TEXN-1)vx=TEXN-1;
      const tex=TEX[texIdx]||TEX[0];
      const col=WALLC[texIdx]||WALLC[0];
      const sideMul=(side===1?0.82:1)*(0.94+0.12*h1(mapX*7+mapY*13));
      const LR=col[0]*L*sideMul*255, LG=col[1]*L*sideMul*255, LB=col[2]*L*sideMul*255;
      const invH=1/lineH;
      for(let y=topI;y<botI;y++){
        let vy=((y-top)*invH*TEXN)|0;
        if(vy<0)vy=0; else if(vy>TEXN-1)vy=TEXN-1;
        const sh=tex[vy*TEXN+vx];
        let r=LR*sh, gg=LG*sh, b=LB*sh;
        // 高光软压缩：贴近墙面时不糊成一片白，保住纹理层次
        if(r>165) r=165+(r-165)*0.42;
        if(gg>165) gg=165+(gg-165)*0.42;
        if(b>165) b=165+(b-165)*0.42;
        if(r>255)r=255; if(gg>255)gg=255; if(b>255)b=255;
        buf[y*W+x]=0xff000000|((b|0)<<16)|((gg|0)<<8)|(r|0);
      }
    }

    // 天花板
    for(let y=0;y<topI;y++){
      const t=R.rdC[y];
      if(t===0) continue;
      const Lf=amb0+spillC+bsum*R.rkC[y]+extra*0.45;
      if(Lf<0.016){ buf[y*W+x]=0xff000000; continue; }
      const fx=p.x+rayX*t, fy=p.y+rayY*t;
      let ux=((fx-Math.floor(fx))*TEXN)|0, uy=((fy-Math.floor(fy))*TEXN)|0;
      if(ux<0)ux=0; else if(ux>TEXN-1)ux=TEXN-1;
      if(uy<0)uy=0; else if(uy>TEXN-1)uy=TEXN-1;
      const k=FTEX[uy*TEXN+ux]*Lf;
      let r=17*k, gg=19*k, b=20*k;
      if(r>255)r=255; if(gg>255)gg=255; if(b>255)b=255;
      buf[y*W+x]=0xff000000|((b|0)<<16)|((gg|0)<<8)|(r|0);
    }
    // 地面
    for(let y=botI;y<H;y++){
      const t=R.rdF[y];
      if(t===0) continue;
      const Lf=amb0+spillC+bsum*R.rkF[y]+extra*0.45;
      if(Lf<0.016){ buf[y*W+x]=0xff000000; continue; }
      const fx=p.x+rayX*t, fy=p.y+rayY*t;
      let ux=((fx-Math.floor(fx))*TEXN)|0, uy=((fy-Math.floor(fy))*TEXN)|0;
      if(ux<0)ux=0; else if(ux>TEXN-1)ux=TEXN-1;
      if(uy<0)uy=0; else if(uy>TEXN-1)uy=TEXN-1;
      const k=FTEX[uy*TEXN+ux]*Lf;
      let r=62*k, gg=64*k, b=60*k;
      if(r>255)r=255; if(gg>255)gg=255; if(b>255)b=255;
      buf[y*W+x]=0xff000000|((b|0)<<16)|((gg|0)<<8)|(r|0);
    }
  }

  ctx.putImageData(R.img,0,0);

  // 精灵
  const list=[];
  for(const it of state.items){
    if(it.taken) continue;
    const spr=it.kind==='sample'?SPR.sample:(it.kind==='ammo'?SPR.ammo:(it.kind==='med'?SPR.med:SPR.lure));
    const hh=it.kind==='sample'?0.72:(it.kind==='med'?0.34:(it.kind==='lure'?0.22:0.34));
    const d=Math.hypot(it.x-p.x,it.y-p.y);
    if(d>20) continue;
    list.push({
      spr, x:it.x, y:it.y,
      h:hh+(it.kind==='sample'?Math.sin(state.t*1.6+it.ph)*0.02:0),
      glow: it.kind==='sample'?'#8ef0c4':(it.kind==='med'?'#ffd9d0':(it.kind==='lure'?'#ff7a6a':null)),
      minLight: it.kind==='sample'?0.3:(it.kind==='lure'?0.26:0.14),
      d
    });
  }
  // 道具
  for(const pr of state.props){
    const d=Math.hypot(pr.x-p.x,pr.y-p.y);
    if(d>16) continue;
    const spr=pr.kind==='cabinet'?SPR.cabinet:(pr.kind==='bag'?SPR.bag:SPR.pipe);
    const hh=pr.kind==='cabinet'?1.45:(pr.kind==='bag'?0.5:1.55);
    list.push({spr,x:pr.x,y:pr.y,h:hh,minLight:0.05,d});
  }
  // 应急灯（断电后只有少数几盏还亮着，作为地标）
  for(const lp of state.lamps){
    const d=Math.hypot(lp.x-p.x,lp.y-p.y);
    if(d>18) continue;
    const power=lp.keep?1:(state.blackout?0.14:1);
    const flick=(0.8+0.2*Math.sin(state.t*2.7+lp.ph))*power;
    list.push({spr:SPR.lamp,x:lp.x,y:lp.y,h:0.26,base:1.26,glow:'#ff6a52',glowRad:0.3,
               minLight:0.55*power,glowMul:flick,d});
  }
  const doorDist=Math.hypot(state.exit.x-p.x,state.exit.y-p.y);
  list.push({spr:SPR.door,x:state.exit.x,y:state.exit.y,h:1.55,
             glow:p.samples>=3?'#8ef0c4':'#7de0c0',minLight:0.3,d:doorDist});
  // 配电箱：装好样本后呼吸式发光，方便在黑暗里找到
  {
    const bk=state.breaker;
    const brkDist=Math.hypot(bk.x-p.x,bk.y-p.y);
    if(brkDist<18){
      const armed=p.samples>=3&&!bk.on;
      list.push({spr:SPR.breaker,x:bk.x,y:bk.y,h:1.35,minLight:0.14,
                 glow:bk.on?'#8ef0c4':(armed?'#8ef0c4':null),
                 glowRad:0.26,
                 glowMul:bk.on?0.5:(armed?0.5+0.35*Math.sin(state.t*3.2):0),
                 d:brkDist});
    }
  }
  for(const l of state.lures){
    list.push({spr:SPR.lure,x:l.x,y:l.y,h:0.2,glow:'#ff6a58',minLight:0.26,
               d:Math.hypot(l.x-p.x,l.y-p.y)});
  }
  {
    const down=m.state==='down';
    const lb=m.biteT>0?1.45:1;
    const md=Math.hypot(m.x-p.x,m.y-p.y);
    list.push({spr:SPR.monster,x:m.x,y:m.y,h:(down?0.7:1.95)*lb,
               glow:(down||md>12)?null:'#b9c9a0',glowRad:0.11,minLight:0.06,roundShade:true,
               d:md});
  }

  list.sort((a,b)=>b.d-a.d);
  for(const s of list) drawBillboard(s);

  // 光晕（带遮挡）
  for(const s of list){
    if(!s.glow||s.d>16) continue;
    const depth=s.d;
    const camA=R.camA!=null?R.camA:p.a;
    const angOff=Math.atan(angDiff(Math.atan2(s.y-p.y,s.x-p.x),camA));
    const lat=Math.cos(camA)*(s.y-p.y)-Math.sin(camA)*(s.x-p.x);
    const sx=W*.5+focal*lat/depth;
    const sy=H*.5+pitchPx+focal*((p.eyeH||0.5)-(s.base||0)-s.h*0.5)/depth;
    const rad=(focal*(s.glowRad||0.55))/depth;
    if(sx<-rad||sx>W+rad) continue;
    const cx=Math.round(sx);
    if(cx>=0&&cx<W&&depth>R.z[cx]+0.35) continue;
    const alpha=clamp(0.5/(1+depth*0.22),0.02,0.35)*(0.4+0.6*(1-Math.min(1,Math.abs(angOff)/0.9)))*(s.glowMul||1);
    const gr=ctx.createRadialGradient(sx,sy,0,sx,sy,rad);
    gr.addColorStop(0,hexA(s.glow,alpha));
    gr.addColorStop(1,hexA(s.glow,0));
    ctx.globalCompositeOperation='lighter';
    ctx.fillStyle=gr;
    ctx.beginPath(); ctx.arc(sx,sy,rad,0,TAU); ctx.fill();
    ctx.globalCompositeOperation='source-over';
  }

  drawPost();
}

const alphaCache={};
function hexA(hex,a){
  // alpha 量化到 0.01，否则每帧的新数值会让缓存无限增长
  const q=Math.round(clamp(a,0,1)*100)/100;
  const k=hex+':'+q.toFixed(2);
  if(alphaCache[k]) return alphaCache[k];
  const v=parseInt(hex.slice(1),16);
  const s='rgba('+((v>>16)&255)+','+((v>>8)&255)+','+(v&255)+','+q.toFixed(2)+')';
  alphaCache[k]=s;
  return s;
}

/* 只压暗精灵的不透明像素（按亮度分档缓存，避免透明区域糊出黑框） */
function tinted(spr,a){
  const q=Math.round(clamp(a,0,1)*10)/10;
  if(!spr.__tints) spr.__tints={};
  const hit=spr.__tints[q];
  if(hit) return hit;
  const c=mkCanvas(spr.width,spr.height);
  const g=c.getContext('2d');
  g.drawImage(spr,0,0);
  if(q>0){
    g.globalCompositeOperation='source-atop';
    g.fillStyle='rgba(2,5,7,'+q.toFixed(2)+')';
    g.fillRect(0,0,c.width,c.height);
  }
  spr.__tints[q]=c;
  return c;
}

function drawBillboard(s){
  const W=R.W,H=R.H,p=state.player,focal=R.focal;
  const dx=s.x-p.x, dy=s.y-p.y;
  const cosA=Math.cos(R.camA!=null?R.camA:p.a), sinA=Math.sin(R.camA!=null?R.camA:p.a);
  const depth=dx*cosA+dy*sinA;
  if(depth<0.72||depth>24) return;
  const lat=cosA*dy-sinA*dx;
  const sx=W*.5+focal*lat/depth;
  const hpx=focal*s.h/depth;
  const wpx=hpx*(s.spr.width/s.spr.height);
  if(hpx<2) return;
  const x0=Math.max(0,Math.floor(sx-wpx*.5)), x1=Math.min(W,Math.ceil(sx+wpx*.5));
  if(x1<=x0) return;
  const bottom=H*.5+pitchPx+focal*((p.eyeH||0.5)-(s.base||0))/depth;
  const top=bottom-hpx;
  const u0=sx-wpx*.5;
  const sw=s.spr.width;
  for(let x=x0;x<x1;x++){
    if(depth>R.z[x]+0.02) continue;
    const u=(x-u0)/wpx;
    if(u<0||u>1) continue;
    const angOff=Math.atan((x-W*.5)/focal);
    let L=lightAt(depth,angOff,p.torch?state.flick:0,state.muzzle*1.6);
    if(s.minLight) L=Math.max(L,s.minLight);
    let a=clamp(1-L,0,1);
    if(s.roundShade) a=clamp(a+(1-Math.sin(u*Math.PI))*0.45,0,0.92);
    if(a>=0.95) continue;
    const src=tinted(s.spr,a);
    const sxp=Math.floor(u*sw);
    ctx.drawImage(src,sxp,0,Math.max(1,Math.ceil(sw/wpx)),s.spr.height,x,top,1.02,hpx);
  }
}

let vigC=null, grainC=null;
function buildPost(){
  vigC=mkCanvas(Math.max(2,R.W),Math.max(2,R.H));
  const g=vigC.getContext('2d');
  const gr=g.createRadialGradient(R.W/2,R.H*.52,R.H*.18,R.W/2,R.H*.5,R.H*.95);
  gr.addColorStop(0,'rgba(0,0,0,0)');
  gr.addColorStop(.62,'rgba(0,0,0,.42)');
  gr.addColorStop(1,'rgba(0,0,0,.92)');
  g.fillStyle=gr; g.fillRect(0,0,R.W,R.H);

  grainC=mkCanvas(160,160);
  const gg=grainC.getContext('2d');
  const id=gg.createImageData(160,160);
  for(let i=0;i<id.data.length;i+=4){
    const v=(Math.random()*255)|0;
    id.data[i]=id.data[i+1]=id.data[i+2]=v;
    id.data[i+3]=14;
  }
  gg.putImageData(id,0,0);
}

function drawPost(){
  const W=R.W,H=R.H;
  if(!vigC) buildPost();
  if(state.player.torch){
    const gl=ctx.createRadialGradient(W*.5,H*.56,0,W*.5,H*.56,H*.8);
    gl.addColorStop(0,'rgba(255,238,208,0.052)');
    gl.addColorStop(.42,'rgba(226,220,192,0.026)');
    gl.addColorStop(1,'rgba(190,190,175,0)');
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    ctx.fillStyle=gl; ctx.fillRect(0,0,W,H);
    ctx.restore();
  }
  ctx.drawImage(vigC,0,0);
  if(grainC){
    ctx.save();
    ctx.globalAlpha=.38;
    const ox=-(Math.random()*160)|0, oy=-(Math.random()*160)|0;
    for(let y=oy;y<H;y+=160) for(let x=ox;x<W;x+=160) ctx.drawImage(grainC,x,y);
    ctx.restore();
  }
  if(state.muzzle>0){
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    const a=clamp(state.muzzle/0.09,0,1)*.28;
    const gr=ctx.createRadialGradient(W/2,H*.62,0,W/2,H*.62,H*.55);
    gr.addColorStop(0,'rgba(255,225,180,'+a+')');
    gr.addColorStop(1,'rgba(255,190,120,0)');
    ctx.fillStyle=gr; ctx.fillRect(0,0,W,H);
    ctx.restore();
  }
  const hp=state.player.hp;
  if(hp<45){
    const k=(1-hp/45)*(.18+.14*Math.sin(state.t*5));
    ctx.save();
    const gr=ctx.createRadialGradient(W/2,H/2,H*.28,W/2,H/2,H*.8);
    gr.addColorStop(0,'rgba(120,0,0,0)');
    gr.addColorStop(1,'rgba(140,10,6,'+k.toFixed(3)+')');
    ctx.fillStyle=gr; ctx.fillRect(0,0,W,H);
    ctx.restore();
  }
}

/* ---------------- 12. HUD ---------------- */
const HC={};
function setTxt(el,v){ if(el&&HC[el.id]!==v){ HC[el.id]=v; el.textContent=v; } }

function syncHUD(){
  const p=state.player;
  HUD.barHp.style.width=clamp(p.hp,0,100)+'%';
  HUD.barStam.style.width=clamp(p.stam,0,100)+'%';
  const nv=clamp(state.noiseVis||0,0,1);
  HUD.barNoise.style.width=(nv*100).toFixed(1)+'%';
  const ncol=nv>0.7?'linear-gradient(90deg,#8e2b25,#e2604f)'
           :(nv>0.35?'linear-gradient(90deg,#8a6f22,#e0c46a)'
                    :'linear-gradient(90deg,#3f8f6e,#7fdcb0)');
  if(HC.ncol!==ncol){ HC.ncol=ncol; HUD.barNoise.style.background=ncol; }
  HUD.meterNoise.classList.toggle('low',nv>0.7);
  HUD.meterHp.classList.toggle('low',p.hp<45);
  HUD.hud.classList.toggle('crouch',!!p.crouch);
  if(HUD.meterTorch){
    HUD.meterTorch.classList.toggle('off',!p.torch);
    setTxt(HUD.torchLamp,p.torch?'开':'关');
  }
  setTxt(HUD.nAmmo,String(p.ammo));
  setTxt(HUD.nLure,String(p.lures));
  setTxt(HUD.nSamp,String(p.samples));
  let objTxt;
  if(p.samples<3) objTxt='回收收容样本 <b>'+p.samples+' / 3</b>';
  else if(!state.breaker.on) objTxt='把样本送进<b>配电箱</b>';
  else objTxt='去打开<b>逃生闸门</b>';
  if(state.blackout&&!state.breaker.on) objTxt+=' · 备用电源中断';
  if(HC.obj!==objTxt){ HC.obj=objTxt; HUD.obj.innerHTML=objTxt; }

  // 扫描指示：样本 → 配电箱 → 闸门
  let near=1e9, target=null, sigLabel='样本信号';
  if(p.samples<3){
    for(const it of state.items){
      if(it.kind!=='sample'||it.taken) continue;
      const d=Math.hypot(it.x-p.x,it.y-p.y);
      if(d<near){ near=d; target=it; }
    }
  }else if(!state.breaker.on){
    target=state.breaker;
    near=Math.hypot(state.breaker.x-p.x,state.breaker.y-p.y);
    sigLabel='配电箱';
  }else{
    target=state.exit;
    near=Math.hypot(state.exit.x-p.x,state.exit.y-p.y);
    sigLabel='闸门信号';
  }
  if(target){
    const sig=clamp(100-near*4.2,0,100);
    HUD.sig.style.width=sig+'%';
    HUD.sigwrap.classList.toggle('hot',sig>62);
    setTxt(HUD.sigLabel,sigLabel);
    const rel=angDiff(Math.atan2(target.y-p.y,target.x-p.x),p.a);
    const sector=Math.round(((rel+TAU)%TAU)/(TAU/8))%8;
    setTxt(HUD.sigDir,'↑ ↗ → ↘ ↓ ↙ ← ↖'.split(' ')[sector]);
  }

  const ed=Math.hypot(state.exit.x-p.x,state.exit.y-p.y);
  const bd=Math.hypot(state.breaker.x-p.x,state.breaker.y-p.y);
  let hint='';
  if(bd<1.7&&!state.breaker.on){
    hint=p.samples>=3
      ? ('按住 E 装载样本 · '+Math.round(clamp((state.brkHold||0)/1.4,0,1)*100)+'%')
      : '样本锁 · 需要 3 份收容样本';
  }else if(ed<1.9){
    hint=state.breaker.on
      ? ('按住 E 打开逃生闸门 · '+Math.round(clamp(state.exitHold/1.6,0,1)*100)+'%')
      : '闸门已解锁 · 可以打开';
  }else if(state.hintT>0){
    hint='样本齐了 —— 送回配电箱解除锁';
  }
  // 窄屏没有顶部目标行，用底部单行补上
  if(!hint&&HUD.hud.classList.contains('narrow')){
    hint=p.samples<3
      ? ('样本 '+p.samples+'/3')
      : (state.breaker.on?'去闸门':'去配电箱');
  }
  if(hint){ HUD.hint.textContent=hint; HUD.hint.classList.add('on'); }
  else HUD.hint.classList.remove('on');
}

/* ---------------- 13. 流程 ---------------- */
const overlay=$('#overlay');
const panelIntro=$('#panelIntro');
const panelEnd=$('#panelEnd');

function startGame(){
  A.init();
  // 带 ?seed= 时每次都从种子重新开局，否则重开后的地图会和上一次不同
  if(QS.has('seed')){ _srand=((parseInt(QS.get('seed'),10)||1)>>>0)||1; rnd=srnd; }
  newState();
  // 上一局的自动玩家路径/状态也清掉，否则开局会朝旧航点走一小段
  bot.path=[]; bot.downsSeen=0; bot.retreat=0;
  applySpawn();
  applyDebugVars();
  state.phase='play';
  overlay.classList.remove('on');
  HUD.hud.classList.add('on');
  HUD.white.style.transition='opacity .5s ease';
  HUD.white.style.opacity='0';
  // 死亡演出会把红边推到 1，重开必须清掉，否则新一局整屏发红
  HUD.hurt.style.transition='opacity .45s ease';
  HUD.hurt.style.opacity='0';
  HUD.cross.classList.remove('kick');
  requestLock();
  say('走廊尽头有门。别跑，除非它已经在你旁边。');
  last=performance.now();
}

/* 本地最佳逃生记录：按难度分别存（沙盒里 localStorage 可能直接抛异常） */
function getBest(){
  try{ const v=Number(localStorage.getItem('rz_best_'+diffSel)); return isFinite(v)&&v>0?v:0; }catch(e){ return 0; }
}
function setBest(t){
  try{ localStorage.setItem('rz_best_'+diffSel,String(t)); return true; }catch(e){ return false; }
}
function refreshIntroFoot(){
  const el=$('#introFoot');
  if(!el) return;
  const b=getBest();
  el.textContent=(b?('最佳逃生记录 '+fmt(b)+' · '+DIFF[diffSel].label+' · '):'')+'建议戴耳机 · 键鼠操作 · 同人致敬，非商业用途';
}

function pause(){
  if(state.phase!=='play') return;
  state.phase='paused';
  panelIntro.style.display='none';
  panelEnd.style.display='';
  $('#endKicker').textContent='PAUSED';
  $('#endTitle').textContent='已暂停';
  $('#endLead').innerHTML='WASD 移动 · ← → 转向<br>Shift 疾跑（体力有限）· C 潜行（噪声最低）<br>左键 开枪 · Q 声诱器 · F 手电 · E 交互';
  $('#endStats').innerHTML='';
  $('#endBtn').textContent='继续';
  $('#endFoot').textContent='样本 '+state.player.samples+' / 3 · 存活 '+fmt(state.runTime)+' · '+DIFF[diffSel].label+' · '+(TOUCH?'点「继续」返回':'Esc 继续');
  overlay.classList.add('on');
  if(document.pointerLockElement===view) document.exitPointerLock();
}

function resume(){
  if(state.phase!=='paused') return;
  state.phase='play';
  overlay.classList.remove('on');
  requestLock();
  last=performance.now();
}

function statsHTML(){
  const s=state;
  return [
    ['存活',fmt(s.runTime)],
    ['开枪',s.shots+' 发'],
    ['命中',s.hits+' 发'],
    ['击倒',s.downs+' 次'],
    ['受伤',Math.round(s.dmg)],
    ['样本',s.player.samples+' / 3']
  ].map(a=>'<div><span>'+a[0]+'</span><b>'+a[1]+'</b></div>').join('');
}

function dieGame(){
  if(state.phase!=='play') return;
  // 先倒下去（1.2 秒），再出结算——直接弹面板没有"最后一口气"的重量
  state.phase='dying';
  state.dyingT=0;
  A.thud();
  A.lose();
  HUD.hurt.style.transition='opacity .3s ease';
  HUD.hurt.style.opacity='1';
  if(document.pointerLockElement===view) document.exitPointerLock();
}

function finishDeath(){
  if(state.phase!=='dying') return;
  state.phase='dead';
  panelIntro.style.display='none';
  panelEnd.style.display='';
  $('#endKicker').textContent='SIGNAL LOST';
  $('#endTitle').textContent='收容失败';
  $('#endLead').textContent='你听见自己的声音，从别人的喉咙里说出来。';
  $('#endStats').innerHTML=statsHTML();
  $('#endBtn').textContent='再来一次';
  $('#endFoot').textContent='样本 '+state.player.samples+' / 3 · 存活 '+fmt(state.runTime)+' · '+DIFF[diffSel].label;
  overlay.classList.add('on');
}

function winGame(){
  if(state.phase!=='play') return;
  // 先放一段"闸门打开、白到看不见"的演出，再出结算
  state.phase='ending';
  state.endT=0;
  HUD.white.style.transition='opacity 1.25s ease';
  HUD.white.style.opacity='1';
  A.doorOpen();
  A.win();
  state.shake=Math.max(state.shake,.6);
  if(document.pointerLockElement===view) document.exitPointerLock();
}

function finishWin(){
  if(state.phase!=='ending') return;
  state.phase='win';
  const prevBest=getBest();
  // 小于 5 秒的"通关"只可能是调试钩子触发的，不记入最佳成绩
  const isRecord=(!prevBest||state.runTime<prevBest)&&state.runTime>5;
  if(isRecord) setBest(state.runTime);
  panelIntro.style.display='none';
  panelEnd.style.display='';
  $('#endKicker').textContent=isRecord?'ANCHOR RELEASED · 新纪录':'ANCHOR RELEASED';
  $('#endTitle').textContent='你出去了';
  $('#endLead').textContent='闸门在身后合上时，雨声盖过了一切。它没有追出来——它在等你下次回来。';
  $('#endStats').innerHTML=statsHTML();
  $('#endBtn').textContent='再进一次';
  $('#endFoot').textContent='本局用时 '+fmt(state.runTime)+' · '+DIFF[diffSel].label+(getBest()?' · 最佳 '+fmt(getBest()):'');
  overlay.classList.add('on');
}

/* 单局模拟：固定步长跑到结束（或超时），返回结果 */
function simOne(seed,maxSec){
  const out={ok:false,died:false,stuck:false,err:'',runTime:0,shots:0,hits:0,downs:0,dmg:0,samples:0};
  try{
    _srand=(seed>>>0)||1; rnd=srnd;
    bot.path=[]; bot.key=''; bot.stuckT=0;
    bot.downsSeen=0; bot.retreat=0;
    newState();
    applyStateOverrides();   // 让 ?hp / ?ammo / ?samples 也能作用于模拟局
    state.phase='play';
    const MAX=Math.round((maxSec||180)*60);
    for(let i=0;i<MAX&&state.phase==='play';i++) update(1/60);
  }catch(e){
    out.err=(e&&e.message)||String(e);
  }
  out.ok=(state.phase==='ending'||state.phase==='win');
  out.died=(state.phase==='dead'||state.phase==='dying');
  out.stuck=!out.ok&&!out.died;
  out.runTime=state.runTime; out.shots=state.shots; out.hits=state.hits;
  out.downs=state.downs; out.dmg=state.dmg; out.samples=state.player.samples;
  return out;
}

/* 批量自测：不渲染、不等真实时间，直接把多张地图跑完并把结果打到页面上
   用法：?selftest=1&seeds=1,3,5,7  （可选 &secs=180 限制每局模拟时长） */
function runSelfTest(seeds,maxSec){
  const lines=[];
  let wins=0,deaths=0,errs=0,sumT=0;
  botOn=true;
  const wasReady=A.ready;
  A.ready=false;                       // 自测时不发声，避免堆一堆音频节点
  for(const s of seeds){
    const r=simOne(s,maxSec);
    if(r.ok){ wins++; sumT+=r.runTime; }
    else if(r.died) deaths++;
    if(r.err) errs++;
    lines.push(
      String(s).padStart(3)+'  '+(r.ok?'WIN ':r.died?'DIED':'STUCK')+
      ' '+fmt(r.runTime).padStart(5)+
      '  样本'+r.samples+'/3'+
      '  开枪'+r.shots+'/'+r.hits+
      '  击倒'+r.downs+
      '  伤'+Math.round(r.dmg)+
      (r.err?('  ERR: '+r.err):'')
    );
  }
  A.ready=wasReady;
  botOn=BOT;
  const head='SELFTEST  '+seeds.length+' 张地图 · 难度 '+DIFF[diffSel].label+' · 胜 '+wins+' / 败 '+deaths+' / 异常 '+errs+
             (wins?('  · 平均用时 '+fmt(sumT/wins)):'');
  return head+'\n'+lines.join('\n');
}

/* 参数扫描：跑一组参数值，看自动玩家的胜率怎么变
   用法：?sweep=1&param=sweep&vals=11,16,22&seeds=1,3,5,7,9 */
function runSweep(param,vals,seeds,maxSec){
  const d=DIFF.normal;
  if(!(param in d)||param==='label'||param==='note') return 'sweep: 不支持的参数 '+param;
  const backup=d[param];
  const prevSel=diffSel;
  diffSel='normal';                    // 扫描统一在标准档上比，才有可比性
  const wasBot=botOn, wasReady=A.ready;
  botOn=true; A.ready=false;
  const lines=[], detail=[];
  for(const v of vals){
    d[param]=v;
    let win=0,dmg=0,tm=0;
    for(const s of seeds){
      const r=simOne(s,maxSec);
      if(r.ok){ win++; tm+=r.runTime; }
      dmg+=r.dmg;
    }
    const pct=Math.round(win/seeds.length*100);
    lines.push(param+'='+String(v).padStart(2)+'  → 胜 '+win+'/'+seeds.length+
               '  ('+String(pct).padStart(3)+'%)'+
               (win?('  平均用时 '+fmt(tm/win)):'')+
               '  平均受伤 '+Math.round(dmg/seeds.length));
  }
  d[param]=backup;
  diffSel=prevSel; botOn=wasBot; A.ready=wasReady;
  return 'SWEEP  '+param+' · 每档 '+seeds.length+' 张地图 · 标准难度\n'+lines.join('\n');
}


/* 只改 state 的调试覆盖：正常开局和批量自测都要生效（?hp / ?torch / ?ammo / ?samples） */
function applyStateOverrides(){
  if(QS.has('hp')){
    const v=Number(QS.get('hp'));
    if(isFinite(v)) state.player.hp=clamp(v,1,100);
  }
  if(QS.has('torch')) state.player.torch=QS.get('torch')!=='0';
  if(QS.has('ammo')){
    const v=Number(QS.get('ammo'));
    if(isFinite(v)) state.player.ammo=clamp(Math.round(v),0,99);
  }
  if(QS.has('samples')){
    const v=Number(QS.get('samples'));
    if(isFinite(v)) state.player.samples=clamp(v,0,3);
  }
}

function applyDebugVars(){
  applyStateOverrides();
  // 定格红边（仅用于截图：真实咬击只亮 450ms，截图工具抓不住）
  if(flag('hurt')){ HUD.hurt.style.transition='none'; HUD.hurt.style.opacity='.55'; }
  if(flag('blackout')) triggerBlackout();
  if(flag('breaker')){ state.player.samples=3; throwBreaker(); }
  if(QS.has('yank')){ state.camYaw=(Number(QS.get('yank'))||0)*Math.PI/180; state.yankHold=true; }
  if(flag('over')&&!window.__overOnce){ window.__overOnce=true; setTimeout(()=>dieGame(),300); }
  // 定格倒地演出到中途（仅截图用）
  if(flag('dying')&&!window.__dyingOnce){
    window.__dyingOnce=true;
    setTimeout(()=>{ dieGame(); state.dyingHold=true; },300);
  }
  if(flag('pause')&&!window.__pauseOnce){ window.__pauseOnce=true; setTimeout(()=>pause(),400); }
  if(flag('win')&&!window.__winOnce){ window.__winOnce=true; setTimeout(()=>winGame(),300); }
  if(flag('map')){
    const mark=new Map();
    const put=(x,y,ch)=>{ mark.set((y|0)+','+(x|0),ch); };
    for(const it of state.items) if(!it.taken) put(it.x,it.y,it.kind==='sample'?'S':(it.kind==='ammo'?'a':(it.kind==='med'?'m':'l')));
    for(const lp of state.lamps) put(lp.x,lp.y,lp.keep?'L':'n');
    put(state.breaker.x,state.breaker.y,'B');
    put(state.exit.x,state.exit.y,'E');
    put(state.monster.x,state.monster.y,'M');
    put(state.player.x,state.player.y,'P');
    let out='';
    for(let y=0;y<MH;y++){
      let line='';
      for(let x=0;x<MW;x++){
        const k=(y+','+x);
        line += mark.has(k) ? mark.get(k) : (grid[y*MW+x]===1?'#':'.');
      }
      out+=line+'\n';
    }
    out+='P '+state.player.x.toFixed(2)+','+state.player.y.toFixed(2)+'  M '+state.monster.x.toFixed(2)+','+state.monster.y.toFixed(2);
    errBox.style.cssText='display:block;max-width:96vw;max-height:88vh;overflow:auto;font:9px/1.05 ui-monospace,monospace';
    errBox.textContent=out;
  }
}

/* 调试：?spawn=x,y,deg 或 ?spawn=sample|monster|exit */
function applySpawn(){
  if(!QS.has('spawn')) return;
  const raw=QS.get('spawn');
  if(/[a-z]/i.test(raw)){
    const k=raw.toLowerCase();
    if(k==='monster'){
      // 把怪物摆到玩家正前方，便于检查美术（?mdist=2.4 可指定距离）
      const ang=state.player.a;
      const far=QS.has('mdist')?clamp(Number(QS.get('mdist'))||3,1.2,8):4.6;
      for(let dist=far;dist>=1.2;dist-=0.4){
        const x=state.player.x+Math.cos(ang)*dist, y=state.player.y+Math.sin(ang)*dist;
        if(freeSpot(x,y,0.3)&&hasLOS(state.player.x,state.player.y,x,y)){
          state.monster.x=x; state.monster.y=y; state.monster.a=ang+Math.PI;
          return;
        }
      }
      return;
    }
    const tgt=k==='exit'?{x:state.exit.x,y:state.exit.y}
             :k==='breaker'?{x:state.breaker.x,y:state.breaker.y}
             :(state.items.find(it=>it.kind==='sample')||{x:state.player.x,y:state.player.y});
    let best=null;
    for(let a=0;a<8&&!best;a++){
      const ang=a*Math.PI/4;
      for(let dist=3.4;dist<=5.2&&!best;dist+=0.4){
        const x=tgt.x+Math.cos(ang)*dist, y=tgt.y+Math.sin(ang)*dist;
        if(!freeSpot(x,y,PR)||!hasLOS(x,y,tgt.x,tgt.y)) continue;
        best={x,y,a:Math.atan2(tgt.y-y,tgt.x-x)};
      }
    }
    if(best){ state.player.x=best.x; state.player.y=best.y; state.player.a=best.a; }
    return;
  }
  const v=raw.split(',').map(Number);
  if(v.length>=2&&isFinite(v[0])&&isFinite(v[1])&&freeSpot(v[0],v[1],PR)){
    state.player.x=v[0]; state.player.y=v[1];
  }
  if(v.length>=3&&isFinite(v[2])) state.player.a=v[2]*Math.PI/180;
}

/* 从结算/暂停面板回到标题：不用刷新页面就能换难度 */
function backToTitle(){
  state.phase='title';
  // 遮罩层靠 .on 显示，忘了加就会只剩游戏画面
  overlay.classList.add('on');
  panelEnd.style.display='none';
  panelIntro.style.display='';
  HUD.hud.classList.remove('on');
  HUD.white.style.opacity='0';
  HUD.hurt.style.opacity='0';
  if(document.pointerLockElement===view) document.exitPointerLock();
  refreshIntroFoot();
}

$('#startBtn').addEventListener('click',startGame);
$('#titleBtn').addEventListener('click',backToTitle);
$('#endBtn').addEventListener('click',()=>{
  if(state.phase==='paused') resume();
  else startGame();
});

/* ---------------- 14. 主循环 ---------------- */
let last=performance.now(), frames=0, ftime=0, fpsAcc=0, perfWarm=2.5, perfSkip=0, shotDone=false;

let dbgAcc=0, lastAvg=0.016;
/* 调试面板内容（0.2 秒刷新一次，FPS 仍取 1.5 秒的平均值） */
function writeDbg(avg){
  const d=$('#dbg');
  if(!d) return;
  d.style.display='block';
  d.textContent='FPS '+(1/avg).toFixed(0)+'  '+R.W+'×'+R.H+'  s'+R.scale.toFixed(2)+'\n'+
    'P '+state.player.x.toFixed(2)+','+state.player.y.toFixed(2)+' a'+(state.player.a*180/Math.PI).toFixed(0)+'\n'+
    'M '+state.monster.x.toFixed(2)+','+state.monster.y.toFixed(2)+' '+state.monster.state+'\n'+
    'NOISE '+(state.player.lastNoise||0).toFixed(1)+'  EYE '+(state.player.eyeH||0.5).toFixed(2)+'  BK '+(state.blackout?1:0)+
    '  BOT mv'+(state.mvCount||0)+'/f'+(state.mvFail||0)+'  RV '+(state.revealed?1:0)+'/'+((state.revealSlow||0).toFixed(2))+'  YNK '+((state.camYaw||0)*57.3).toFixed(1)+'/'+((state.maxYank||0).toFixed(0))+'  PN '+((A.stat.pan||0)).toFixed(2)+'\n'+
    'AUD step'+A.stat.step+' heavy'+A.stat.heavy+' drag'+A.stat.drag+' breath'+A.stat.breath+' heart'+(A.stat.heart||0)+' mim'+A.stat.mimic+' tin'+A.stat.tin+' amb'+(A.stat.distant||0)+(A.ready?'':'  (audio off')+'\n'+
    '  LURES '+state.lures.length+(state.lures.length?(' @'+state.lures[0].x.toFixed(1)+','+state.lures[0].y.toFixed(1)+' life'+state.lures[0].life.toFixed(1)):'')+
    '  EXIT '+state.exit.x.toFixed(1)+','+state.exit.y.toFixed(1)+'\n'+
    state.items.filter(it=>!it.taken).map(it=>it.kind[0].toUpperCase()+' '+it.x.toFixed(1)+','+it.y.toFixed(1)).join('  ');
}

function loop(now){
  const dt=Math.min(0.05,Math.max(0.0005,(now-last)/1000));
  last=now;
  if(perfSkip>0) perfSkip--;
  else { ftime+=dt; frames++; }
  if(perfWarm>0) perfWarm-=dt;

  if(state.phase==='play'){
    let rdt=dt;
    if(state.revealSlow>0){ state.revealSlow-=dt; rdt*=0.38; }   // 第一次被看见：慢镜头
    if(state.hitSlow>0){ state.hitSlow-=dt; rdt*=0.72; }         // 被咬：短暂顿感
    try{ update(rdt); }catch(e){
      errBox.style.display='block';
      errBox.textContent='update: '+e.message+'\n'+(e.stack||'').split('\n')[1];
      console.error(e);
    }
  }else if(state.phase==='dying'){
    // 倒地演出：视线下沉 + 头往下垂，1.2 秒后出结算
    state.dyingT=(state.dyingT||0)+dt;
    if(state.dyingHold&&state.dyingT>0.62) state.dyingT=0.62;
    const f=Math.min(1,state.dyingT/1.0);
    state.player.eyeH=0.5+(0.12-0.5)*f;
    state.deathPitch=Math.round(f*f*72);
    if(state.dyingT>1.2&&!state.dyingHold) finishDeath();
  }else if(state.phase==='ending'){
    state.endT=(state.endT||0)+dt;
    if(state.endT>1.45){ state.endT=0; finishWin(); }
  }else if(state.phase==='title'){
    state.t+=dt;
    state.player.a+=dt*0.05;
  }

  try{ render(); }catch(e){
    errBox.style.display='block';
    errBox.textContent='render: '+e.message+'\n';
  }
  if(state.phase==='play'||state.phase==='title') syncHUD();

  if(SHOT&&!shotDone&&state.phase==='play'&&state.runTime>SHOT){
    shotDone=true;
    try{ fetch('/_shot',{method:'POST',body:view.toDataURL('image/png')}).catch(()=>{}); }catch(e){}
  }

  fpsAcc+=dt;
  if(fpsAcc>1.5){
    const avg=ftime/Math.max(1,frames);
    lastAvg=avg;
    if(perfWarm<=0){
      if(avg>0.024&&R.scale>0.5){ R.scale=Math.max(0.5,R.scale-0.05); resize(); }
      else if(avg<0.0145&&R.scale<0.85){ R.scale=Math.min(0.85,R.scale+0.04); resize(); }
    }
    frames=0; ftime=0; fpsAcc=0;
  }
  // 调试面板 0.2 秒刷新一次（FPS 数字仍取 1.5 秒窗口），自动化测量才不会读到几秒前的状态
  if(DEBUG){ dbgAcc+=dt; if(dbgAcc>0.2){ dbgAcc=0; writeDbg(lastAvg); } }

  requestAnimationFrame(loop);
}

/* ---------------- 15. 启动 ---------------- */
buildTextures();
buildSprites();
if(DEBUG) document.body.classList.add('debug');
loadSpriteOverrides(QS.get('spr'));
// URL 上的 ?diff= 只影响本次会话，不写进 localStorage（测试参数不该改玩家的存档偏好）
if(QS.has('diff')&&DIFF[QS.get('diff')]){ diffSel=QS.get('diff'); applyDiffUI(diffSel); }
if(flag('clearbest')){
  try{ for(const k in DIFF) localStorage.removeItem('rz_best_'+k); }catch(e){}
}
newState();
resize();
initTouch();
/* 拖动窗口会连续触发 resize：先立刻改画布尺寸（便宜），
   暗角/噪点缓冲的重建防抖 140ms（每次都要重分配全屏画布） */
let postT=0;
window.addEventListener('resize',()=>{
  resize();
  clearTimeout(postT);
  postT=setTimeout(buildPost,140);
});

// 难度档位
(function(){
  const row=$('#diffRow');
  if(row){
    row.addEventListener('click',e=>{
      const b=e.target.closest?e.target.closest('.dbtn'):null;
      if(b) setDiff(b.getAttribute('data-diff'));
    });
  }
  applyDiffUI(diffSel);   // 只同步界面：启动时不该把偏好写回存档
})();

// 标题页显示最佳记录
if(typeof refreshIntroFoot==='function') refreshIntroFoot();

if(AUTOPLAY){
  A.init();
  applySpawn();
  applyDebugVars();
  state.phase='play';
  overlay.classList.remove('on');
  HUD.hud.classList.add('on');
}

requestAnimationFrame(loop);

// 批量自测：?selftest=1&seeds=1,3,5,7&secs=180  /  参数扫描：?sweep=1&param=sweep&vals=11,16,22
if(flag('selftest')||flag('sweep')){
  setTimeout(()=>{
    const seeds=(QS.get('seeds')||'1,3,5,7,9,11,15,21').split(',').map(v=>parseInt(v,10)||1);
    const secs=Number(QS.get('secs'))||180;
    let out='';
    try{
      if(flag('sweep')){
        const param=QS.get('param')||'sweep';
        const vals=(QS.get('vals')||'11,16,22').split(',').map(v=>Number(v));
        out=runSweep(param,vals,seeds,secs);
      }else{
        out=runSelfTest(seeds,secs);
      }
    }catch(e){
      out='TEST FAILED: '+(e&&e.stack||e);
    }
    errBox.style.cssText='display:block;max-width:96vw;max-height:90vh;overflow:auto;font:11px/1.5 ui-monospace,monospace;white-space:pre;text-align:left';
    errBox.textContent=out;
    try{ console.log(out); }catch(e){}
    // 收尾：把界面还原成标题页，别留着上一局打完之后的面板
    newState();
    overlay.classList.add('on');
    panelIntro.style.display='';
    panelEnd.style.display='none';
    HUD.hud.classList.remove('on');
  },400);
}

})();
