// Chạy trong minimon-stats (sau apply-vfx-fix.mjs): node apply-embed-fix.mjs [--dry]
import fs from 'node:fs';
const FILE = 'Index.html';
const raw = fs.readFileSync(FILE, 'utf8');
if (raw.includes('function mblArena(')) { console.log('Đã vá rồi.'); process.exit(0); }
let s = raw.replace(/\r\n/g, '\n');
const rep = (find, make) => {
  if (s.split(find).length !== 2) { console.error('KHÔNG GHI GÌ: không khớp đúng 1 chỗ: ' + find); process.exit(1); }
  s = s.replace(find, () => make(find));
};

const HELPERS = `/* ---- Nhúng arena thật (Runtime) ngay trong tab ---- */
function mblScriptUrl(cb){
  if(LAB.scriptUrl){cb(LAB.scriptUrl);return;}
  if(typeof google==='undefined'||!google.script){cb('');return;}
  google.script.run.withSuccessHandler(function(u){LAB.scriptUrl=u||'';cb(LAB.scriptUrl);})
    .withFailureHandler(function(){cb('');}).getScriptUrl();
}
function mblRunUrl(base,params){return base+(base.indexOf('?')<0?'?':'&')+'runtime=1&'+params;}
function mblArena(box,url,onClose){
  box.innerHTML='<div style="display:flex;gap:8px;align-items:center;justify-content:flex-end;margin:10px 0 6px"><a class="btn sm" target="_blank" rel="noopener">Mở tab mới ↗</a><button class="btn sm" data-a="reload">↻ Nạp lại</button><button class="btn sm" data-a="close">✕ Đóng</button></div><iframe title="Arena" allow="autoplay; fullscreen" allowfullscreen style="display:block;width:100%;height:78vh;min-height:520px;border:1px solid #34445a;border-radius:12px;background:#0d1420"></iframe>';
  var f=box.querySelector('iframe');f.src=url;
  box.querySelector('a').href=url;
  box.querySelector('[data-a="reload"]').onclick=function(){f.src=url;};
  box.querySelector('[data-a="close"]').onclick=function(){box.innerHTML='';if(onClose)onClose();};
}

`;
rep('function viewVfxGame(root){', f => HELPERS + f);

// Tab VFX: khung nằm ngay dưới nút
rep('Đang lấy địa chỉ web app…</span></div>\'+', f => f + '\n \'<div id="vg-frame"></div>\'+');
rep('Mở ở tab mới. Mã VfxTl hiện tại sẽ được áp cho lần chạy này.', () => 'Mở ngay bên dưới. Đổi mã hoặc CastTime thì bấm lại nút để áp dụng.');
rep(" function setOpts(){var c=$('#vg-cast')", f => ` function openFrame(){if(!LAB.scriptUrl)return;LAB.vgOpen=true;mblArena($('#vg-frame'),url(),function(){LAB.vgOpen=false;});}
 $('#vg-open').onclick=function(e){e.preventDefault();openFrame();};
 if(LAB.vgOpen)openFrame();
` + f);

// Tab Đối đầu: thay sân khấu tĩnh bằng arena thật
rep('id=\\"dSw\\">⇄ Đổi bên</button>'.replace(/\\"/g, '"'), f => f.replace('id="dSw"', 'id="dSw"') + '<button class="btn sm" id="dArena">\'+(LAB.duelArena===false?\'⚔ Arena thật\':\'Xem dạng tĩnh\')+\'</button>');
rep("    paintIcons(out);\n  }\n  $('#dA',v)", () => `    paintIcons(out);
    var stage=out.querySelector('.duel-stage');
    $('#dArena',out).onclick=function(){LAB.duelArena=LAB.duelArena===false;show();};
    if(LAB.duelArena!==false)mblScriptUrl(function(base){
      if(!base||!stage.isConnected)return;
      var box=document.createElement('div');stage.replaceWith(box);
      mblArena(box,mblRunUrl(base,'cast='+encodeURIComponent(A.r.mon.id)+'&target='+encodeURIComponent(B.r.mon.id)),function(){LAB.duelArena=false;show();});
    });
  }
  $('#dA',v)`);

// Lỗi có sẵn: #dSw được gắn sự kiện trước khi được vẽ -> chuyển vào trong show()
const swap = "  $('#dSw',v).onclick=function(){var t=U.dA;U.dA=U.dB;U.dB=t;t=$('#lA').value;$('#lA').value=$('#lB').value;$('#lB').value=t;show();};\n";
rep(swap, () => '');
rep("    var stage=out.querySelector('.duel-stage');\n", f => swap.replace("$('#dSw',v)", "$('#dSw',out)").replace(/^  /, '    ') + f);

if (process.argv.includes('--dry')) { console.log('Dry-run sạch, chưa ghi gì.'); process.exit(0); }
fs.copyFileSync(FILE, FILE + '.bak-embed');
fs.writeFileSync(FILE, raw.includes('\r\n') ? s.replace(/\n/g, '\r\n') : s);
console.log('Đã vá Index.html (sao lưu Index.html.bak-embed).');
