// Chạy trong minimon-stats: node apply-ui-fix.mjs
import fs from 'node:fs';
const F = 'Index.html';
let s = fs.readFileSync(F, 'utf8');
if (s.includes('id="mbl-ui"')) { console.log('Đã vá rồi.'); process.exit(0); }
if (!s.includes('</head>') || !s.includes('</body>')) { console.error('KHÔNG GHI GÌ: thiếu </head> hoặc </body>'); process.exit(1); }

const HEAD = `<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;600;800&display=swap" rel="stylesheet">
<style id="mbl-ui">
body{font:15px/1.55 'Be Vietnam Pro','Segoe UI',sans-serif}
.btn,.btn.sm,select,input[type=number],input[type=text],input[type=search]{font-size:15px;min-height:40px;padding:7px 14px}
.tabs button{font-size:16px;padding:12px 18px}
table,.mini th,.mini td{font-size:14px}th{font-size:13px}th,td{padding:9px 11px}
th,.card>h3,.kv small,.edit label,.dan b,.duel-pick label{text-transform:none;letter-spacing:0;font-size:13px}
.ico{width:44px;height:44px}.nm small{font-size:13px}.chip,.tp,.flag{font-size:13px}.hint,.row>label,.labbar label{font-size:13.5px}
.layout{grid-template-columns:minmax(0,1fr)}
.side{flex-direction:row;flex-wrap:wrap;position:static;max-height:none;overflow:visible;order:0}
.card{position:relative}
.card>h3,.labcard>h4{cursor:pointer;user-select:none;margin:0}
.card>h3{font-size:15px;padding:11px 16px;border:0;border-radius:var(--r);gap:10px}
.card>h3:after,.labcard>h4:after{content:' ▾';color:var(--accent)}
.card>.bd{display:none;position:absolute;top:calc(100% + 6px);left:0;z-index:40;width:min(400px,92vw);max-height:65vh;overflow:auto;background:var(--panel);border:1px solid var(--accent);border-radius:var(--r);box-shadow:0 14px 34px #0009}
.card.mbl-open>.bd{display:block}
.labcard:not(.mbl-open)>:not(h4){display:none!important}
.mbl-fold{display:none!important}
.mbl-filter{margin:0 0 10px}
.mbl-q{width:24px;height:24px;border-radius:50%;border:1px solid var(--accent);background:transparent;color:var(--accent);font-weight:800;cursor:help}
.mbl-note{display:none}
#mbl-pop{position:fixed;z-index:300;max-width:min(420px,92vw);max-height:60vh;overflow:auto;background:#0b1019;border:1px solid var(--accent);border-radius:10px;padding:10px 14px;font-size:14px}
@media(max-width:600px){.card>.bd{position:fixed;top:auto;left:8px;right:8px;bottom:8px;width:auto}}
</style>
`;

const BODY = `<script>
(function(){
  var openCard='',openFilter={},openLab={},queued=false;
  var pop=document.createElement('div');pop.id='mbl-pop';pop.hidden=true;pop.setAttribute('role','tooltip');document.body.appendChild(pop);
  function all(q){return Array.prototype.slice.call(document.querySelectorAll(q));}
  function key(h){return (h.firstChild&&h.firstChild.textContent||h.textContent).trim();}
  function asButton(h,fn){h.tabIndex=0;h.setAttribute('role','button');h.onclick=fn;h.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();fn();}};}
  function sync(){all('.side .card').forEach(function(c){var h=c.querySelector('h3');if(h){var on=key(h)===openCard;c.classList.toggle('mbl-open',on);h.setAttribute('aria-expanded',on);}});}
  function enhance(){
    queued=false;
    all('.side .card>h3').forEach(function(h){if(h.onclick)return;asButton(h,function(){openCard=openCard===key(h)?'':key(h);sync();});});
    sync();
    all('#view .labcard>h4').forEach(function(h){if(h.onclick)return;var k=key(h);h.parentNode.classList.toggle('mbl-open',!!openLab[k]);asButton(h,function(){openLab[k]=h.parentNode.classList.toggle('mbl-open');});});
    var on=document.querySelector('#tabs button.on'),tab=on?on.textContent:'';
    all('#view .bar').forEach(function(bar,i){
      if(bar.dataset.mbl)return;bar.dataset.mbl=1;var k=tab+i,b=document.createElement('button');b.className='btn mbl-filter';
      function paint(){bar.classList.toggle('mbl-fold',!openFilter[k]);b.textContent=openFilter[k]?'Ẩn bộ lọc ▴':'Bộ lọc ▾';b.setAttribute('aria-expanded',!!openFilter[k]);}
      b.onclick=function(){openFilter[k]=!openFilter[k];paint();};bar.parentNode.insertBefore(b,bar);paint();
    });
    all('.hint,.warn').forEach(function(el){
      if(el.dataset.mbl||el.id||el.closest('.duel-result,.kv,label')||el.querySelector('input,select,button,[id]'))return;
      if(el.textContent.trim().length<=(el.classList.contains('warn')?150:50))return;
      el.dataset.mbl=1;var n=document.createElement('span');n.className='mbl-note';while(el.firstChild)n.appendChild(el.firstChild);
      var q=document.createElement('button');q.type='button';q.className='mbl-q';q.textContent='?';q.setAttribute('aria-label',n.textContent);
      el.classList.remove('warn');el.appendChild(q);el.appendChild(n);
    });
  }
  function show(q){pop.innerHTML=q.nextSibling.innerHTML;pop.hidden=false;var r=q.getBoundingClientRect();pop.style.left=Math.max(8,Math.min(r.left,innerWidth-pop.offsetWidth-8))+'px';pop.style.top=(r.bottom+pop.offsetHeight+8<innerHeight?r.bottom+6:Math.max(8,r.top-pop.offsetHeight-6))+'px';}
  ['mouseover','focusin','click'].forEach(function(t){document.addEventListener(t,function(e){var q=e.target.closest&&e.target.closest('.mbl-q');if(q)show(q);else if(t==='click')pop.hidden=true;},true);});
  ['mouseout','focusout'].forEach(function(t){document.addEventListener(t,function(e){if(e.target.closest&&e.target.closest('.mbl-q'))pop.hidden=true;},true);});
  document.addEventListener('click',function(e){if(openCard&&!e.target.closest('.side .card')){openCard='';sync();}},true);
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){openCard='';pop.hidden=true;sync();}});
  new MutationObserver(function(){if(!queued){queued=true;requestAnimationFrame(enhance);}}).observe(document.body,{childList:true,subtree:true});
  enhance();
})();
</script>
`;

const noise = " + ' · ' + (f.cap ? 'Chưa đủ điều kiện tiến hóa tiếp ở level này' : 'Dừng tiến hóa tại dạng này')";
if (s.includes(noise)) s = s.replace(noise, () => ''); else console.log('Lưu ý: không thấy dòng "Chưa đủ điều kiện…", bỏ qua.');
s = s.replace('</head>', () => HEAD + '</head>');
const at = s.lastIndexOf('</body>');
s = s.slice(0, at) + BODY + s.slice(at);
fs.copyFileSync(F, F + '.bak-ui');
fs.writeFileSync(F, s);
console.log('Đã vá Index.html (sao lưu Index.html.bak-ui).');
