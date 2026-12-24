const fs=require('fs'),vm=require('vm'),assert=require('assert');
let sheets={};
const ctx={console,memo_:(k,t,f)=>f(),CACHE_TTL:1,Logger:{log(){}},
 str_:(v,d)=>{const s=v==null?'':String(v).trim();return s===''?(d===undefined?'':d):s},
 num_:(v,d)=>v===''||v==null?d:(isFinite(Number(v))?Number(v):d),
 sheet_:n=>{if(!sheets[n])throw new Error('no sheet');return{getDataRange:()=>({getValues:()=>sheets[n]})}},
 table_:n=>ctx.sheet_(n).getDataRange().getValues().slice(1)};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('minimongame/Ability.js','utf8'),ctx);
const run=c=>vm.runInContext(c,ctx);
// thứ tự cột đảo lộn, không có cột G..J
sheets.Ability=[['ChiSo2','ID','MaCode','Effect','Weight','Rule','ChiSo1'],
 [-6,'A','stat:atk{+1}; stat:def{+2}','stat:atk+1',8,'',14],
 ['','B','stat:spe{+1}','stat:spe+15',1,'',''],
 ['','C','','stat:hp+15',1,'',''],
 ['2,5','D','ON_HIT%{1}: atk+1@self; dmgin:{2}~fire','',1,'OAT:Fire',25],
 ['','E','stat:atk{x}','stat:atk+3',0,'','']];
let l=run('abilityRead_()');
assert.strictEqual(l[0].effect,'stat:atk+14; stat:def-6');
assert.strictEqual(l[1].effect,'stat:spe+15');assert.strictEqual(l[1].codeError,'ChiSo1');
assert.strictEqual(l[2].effect,'stat:hp+15');
assert.strictEqual(l[3].effect,'ON_HIT%25: atk+1@self; dmgin:2.5~fire');
assert.strictEqual(l[4].effect,'stat:atk+3');assert(l[4].codeError);
const st=run("abApplyStats_({hp:100,atk:100,def:100,crit:5},{ability:'A'},'raid')");
assert(Math.abs(st.atk-114)<1e-9&&Math.abs(st.def-94)<1e-9);
const ids=m=>run(`abPool_(${JSON.stringify(m)})`).map(a=>a.id).join();
assert.strictEqual(ids({id:'M1',he:'Water'}),'A,B,C');          // không có sheet AbilityOnly
sheets.AbilityOnly=[['MonID','AbilityOnly'],['M1','A; C'],['M2','SAI'],['M3','D']];
assert.strictEqual(ids({id:'M1',he:'Water'}),'A,C');
assert.strictEqual(ids({id:'M2',he:'Water'}),'A,B,C');          // gõ sai -> bỏ qua
assert.strictEqual(ids({id:'M3',he:'Water'}),'A,B,C');          // trái Rule -> bỏ qua
sheets.AbilityOnly=[['MonID','AbilityOnly'],['M1','A']];
assert.strictEqual(run("abRoll_({id:'M1'},'A')"),'');            // chỉ 1 ability: item không đổi ra ngoài danh sách
console.log('OK');

// MaCode_TD thay hiệu ứng riêng ở TD, chế độ khác giữ nguyên
sheets.Ability=[['ID','Effect','Weight','MaCode','MaCode_TD','ChiSo1','ChiSo2','ChiSo3'],
 ['P','dmgout:+50~electric?hp<34',1,'dmgout:+{1}~electric?hp<{2}','dmgout:+{3}~electric',50,34,30],
 ['Q','stat:atk+5',1,'','dmgout:+{9}~fire','','','']];
const td=run("abOf_({ability:'P'},'td')"), rpg=run("abOf_({ability:'P'},'rpg')");
assert.strictEqual(td.mods[0].v,30); assert.strictEqual(td.mods[0].c.length,0);
assert.strictEqual(rpg.mods[0].v,50); assert.strictEqual(rpg.mods[0].c.length,1);
assert.strictEqual(run("abOf_({ability:'Q'},'td')").stat.atk,5);   // mã TD thiếu số -> giữ hiệu ứng chung
assert(run('abilityRead_()')[1].codeError);
console.log('OK mode');

// Trần xu cả đội
ctx.configGet_=()=>'';
sheets.Ability=[['ID','Effect','Weight'],['G','gain:gold+60',1]];
assert.strictEqual(run("abGoldMul_([{ability:'G'},{ability:'G'},{ability:'G'}],'arena')"),2);
assert.strictEqual(run("abGoldMul_([{ability:'G'}],'rpg')"),1.6);
ctx.configGet_=()=>'250';
assert(Math.abs(run("abGoldMul_([{ability:'G'},{ability:'G'},{ability:'G'}],'arena')")-2.8)<1e-9);
console.log('OK cap');
