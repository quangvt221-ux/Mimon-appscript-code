// Ghép minimon-stats (kèm 2 bản vá Đối đầu) thành src/lib/lab.generated.js
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import { execFileSync } from 'node:child_process';import { fileURLToPath } from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'lab-')),src=path.join(tmp,'s');
fs.cpSync(path.join(repo,'minimon-stats'),src,{recursive:true});
const read=f=>fs.readFileSync(path.join(src,f),'utf8').replace(/\r\n/g,'\n');
const run=(s,...a)=>execFileSync('node',[s,...a],{cwd:src,stdio:'inherit'});
if(!read('Runtime_js_duel.html').includes('AC.labStart'))run('apply-sync-duel.mjs',path.join(repo,'minimongame'));
if(!read('Mã.js').includes('function saveDuelLog'))run('apply-duel-history.mjs');
const shim=`\n`;
const page=name=>{let h=read(name+'.html').replace(/<\?\s*try\s*\{\s*\?>|<\?\s*\}\s*catch\s*\(e\)\s*\{\s*\}\s*\?>/g,'');
h=h.replace(/<\?!=\s*include\('([^']+)'\);?\s*\?>/g,(_,n)=>read(n+'.html'))
.replace(/<\?!=\s*JSON\.stringify\(runtimeUrl\)\s*\?>/g,"(location.origin+'/lab?runtime=1')").replace(/<\?!=\s*params\s*\?>/g,'__PARAMS__');
// Cầu nối tương thích google.script.run khi Lab chạy trên Vercel.
const bridge=`<script>
(function(){
  var ok=null,fail=null,runner;
  runner=new Proxy({}, {get:function(_,fn){
    if(fn==='withSuccessHandler')return function(f){ok=f;return runner;};
    if(fn==='withFailureHandler')return function(f){fail=f;return runner;};
    return function(){
      var args=[].slice.call(arguments);
      fetch('/lab',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fn:String(fn),args:args})})
      .then(function(r){return r.json().then(function(j){if(!r.ok||j.error)throw new Error(j.error||('HTTP '+r.status));return j.result;});})
      .then(function(v){if(ok)ok(v);},function(e){if(fail)fail(e);else console.error('[Minimon Lab]',e);});
    };
  }});
  window.google=window.google||{};
  window.google.script=window.google.script||{};
  window.google.script.run=runner;
})();
</script>`;
h=h.replace('</head>',bridge+'</head>');
return '\\n'+shim+h;};
const server=read('Mã.js')+'\n'+(fs.existsSync(path.join(src,'AudioStub.js'))?read('AudioStub.js'):'');
const fns=[...server.matchAll(/^function (\w+)\(/gm)].map(m=>m[1]).filter(n=>!n.endsWith('_')&&!/^(test|doGet|include|capQuyen)/.test(n));
fs.mkdirSync(path.join(here,'../src/lib'),{recursive:true});
fs.writeFileSync(path.join(here,'../src/lib/lab.generated.js'),
`export const INDEX=${JSON.stringify(page('Index'))};
export const RUNTIME=${JSON.stringify(page('RuntimeLab'))};
export const FNS=${JSON.stringify(fns)};
export function server(SpreadsheetApp,CacheService,UrlFetchApp,DriveApp,Utilities,LockService,ScriptApp,Logger,HtmlService){
${server}
return {${fns.join(',')}};
}\n`);
console.log('Lab: '+fns.join(', '));