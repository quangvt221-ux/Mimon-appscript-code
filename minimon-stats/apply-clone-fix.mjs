// Chặn clone/summon vượt giới hạn trong phòng đấu và không để lỗi làm treo trận. Chạy sau apply-duel3-fix.mjs: node apply-clone-fix.mjs
import fs from 'node:fs';
const fail = (m) => { console.error('KHÔNG GHI GÌ: ' + m); process.exit(1); };
const f = 'Runtime_js_duel.html'; if (!fs.existsSync(f)) fail('thiếu ' + f);
const raw = fs.readFileSync(f, 'utf8'), crlf = raw.includes('\r\n'); let s = raw.replace(/\r\n/g, '\n');
if (s.includes('MBL_CLONE_GUARD')) { console.log('Đã vá rồi.'); process.exit(0); }
if (!s.includes('MBL_ROOM_V3')) fail('chưa chạy apply-duel3-fix.mjs');
const rep = (find, to) => { if (s.split(find).length !== 2) fail('không khớp đúng 1 chỗ: ' + find.slice(0, 70)); s = s.replace(find, () => to); };

rep('fixD=arenaApplyFixedDamage;', "fixD=arenaApplyFixedDamage,csp=(typeof cloneSpawn==='function'?cloneSpawn:null),ssp=(typeof summonSpawn==='function'?summonSpawn:null);");
rep('  /* ---- Hành vi ---- */', `  /* ---- MBL_CLONE_GUARD: giới hạn clone/summon theo gốc, không phụ thuộc phiên bản Runtime ---- */
  function capOk(a,max){
    var base=a.cloneBase||a.name,n=0,list=(B.units||[]).concat(B.creeps||[]);
    if(list.length>=24)return false;
    list.forEach(function(u){if(u.clone&&u.side===a.side&&(u.cloneBase||u.name)===base&&u.hp>0)n++;});
    return n<max;
  }
  function maxOf(){return (typeof FX_CFG!=='undefined'&&FX_CFG.cloneMax)||3;}
  if(csp)cloneSpawn=function(a){if(B&&B.duel&&!capOk(a,maxOf())){floater(a.x,a.y-a.r-14,'CLONE MAX','#c8c8c8',13);return;}return csp.apply(null,arguments);};
  if(ssp)summonSpawn=function(a){if(B&&B.duel&&!capOk(a,maxOf())){floater(a.x,a.y-a.r-14,'SUMMON MAX','#c8c8c8',13);return;}return ssp.apply(null,arguments);};
  function crash(e){
    paused=true;try{console.error(e);}catch(x){}
    var r=el('.dr');r.hidden=false;r.querySelector('b').textContent='Trận bị dừng vì lỗi';
    r.querySelector('p').textContent=String((e&&e.message)||e).slice(0,160)+' · '+((e&&e.stack)||'').split('\\n')[1];
  }
  /* ---- Hành vi ---- */`);
rep('update=function(dt){if(!B||!B.duel)return up(dt);if(paused||done)return;for(var i=0;i<speed;i++)up(dt);};',
    "update=function(dt){if(!B||!B.duel)return up(dt);if(paused||done)return;try{for(var i=0;i<speed;i++)up(dt);}catch(e){crash(e);}};");
fs.writeFileSync(f + '.bak-clone', raw); fs.writeFileSync(f, crlf ? s.replace(/\n/g, '\r\n') : s);
console.log('Đã vá Runtime_js_duel.html (sao lưu .bak-clone).');
