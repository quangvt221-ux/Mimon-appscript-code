/* Raid trên Vercel dùng đúng engine của Apps Script và đọc được tên cột của sheet thật. Chạy: node tests/RaidVercel.selftest.cjs */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
assert.equal(read('vercel-app/src/lib/raid-engine.js'),read('minimongame/Raidengine.js'),'chạy `npm run build` trong vercel-app để chép lại engine Raid');console.log('PASS engine Raid đồng bộ');
const R=require(path.join(root,'minimongame/Raidengine.js'));
const d=R.parseSheets({config:[['Key','Value']],events:[],items:[],enemies:[],catalog:[['EventID','EventName','EventFamily','DisplayText','Weight','Enabled','EffectParams'],['REST_1','Nghỉ','REST','Đội nghỉ chân.','1','1','{"healPct":[10,10]}']]});
assert.equal(d.events.length,1);const out=R.run(d,{seed:'x',squad:[{id:'a',name:'A',level:5,maxHp:100,atk:10,def:5}],durationSec:600,elapsedSec:600});
assert.ok(out.log.length&&out.log.every(l=>l.eventId==='REST_1'&&!/yên ắng/.test(l.text)));console.log('PASS đọc được cột sheet thật, có sự kiện');
