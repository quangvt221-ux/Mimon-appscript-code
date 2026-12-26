/* Engine máy chủ (.js) và engine trình duyệt (js_*.html) phải giống hệt nhau. Chạy: node tests/EngineSync.selftest.cjs */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=path.resolve(__dirname,'..','minimongame'),bare=f=>fs.readFileSync(path.join(dir,f),'utf8').replace(/\r/g,'').replace(/^<script>\s*/,'').replace(/\s*<\/script>\s*$/,'').trim();
for(const [s,c] of [['DamageCore.js','js_damagecore.html'],['Rpgengine.js','js_rpgengine.html'],['Tsengine.js','js_tsengine.html'],['Tdenegine.js','js_tdengine.html']]){
  const a=bare(s).split('\n'),b=bare(c).split('\n');let i=0;while(i<a.length&&a[i]===b[i])i++;
  assert.ok(i===a.length&&i===b.length,`${s} khác ${c} từ dòng ${i+1}`);console.log('PASS '+s+' = '+c);
}
