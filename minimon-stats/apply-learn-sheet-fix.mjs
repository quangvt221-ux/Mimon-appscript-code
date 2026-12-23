// Đọc sheet "Learn" theo project_knowledge/05_MOVE_LEARNING.md (bản mới). Chạy sau apply-learnset-fix.mjs.
import fs from 'node:fs';
const fail = (m) => { console.error('KHÔNG GHI GÌ: ' + m); process.exit(1); };
const M = 'Mã.js', raw = fs.readFileSync(M, 'utf8'), crlf = raw.includes('\r\n');
let s = raw.replace(/\r\n/g, '\n');
if (s.includes("getSheetByName('Learn')")) { console.log('Đã vá rồi.'); process.exit(0); }
if (!s.includes('moveLearnLevels')) fail('chưa chạy apply-learnset-fix.mjs');
const rep = (find, to) => { if (s.split(find).length !== 2) fail('không khớp đúng 1 chỗ: ' + find.slice(0, 70)); s = s.replace(find, () => to); };

rep("var CACHE_KEY = 'mbl_data_v4';", "var CACHE_KEY = 'mbl_data_v5';");
rep("  var ms = ss.getSheetByName('Movesheet');", `  // Sheet Learn (nguồn chuẩn): MinimonID | MoveID | LearnType | RequiredLevel. Hỗ trợ Any, hệ, Category; luật cụ thể thắng luật chung.
  var learnSh = ss.getSheetByName('Learn'), learnWarn = [];
  if (learnSh) {
    hasMovesheet = true;
    var lVals = learnSh.getDataRange().getValues(), lIx = {};
    (lVals.length ? lVals[0] : []).forEach(function (h, i) { lIx[String(h || '').trim().toLowerCase()] = i; });
    if (['minimonid', 'moveid', 'learntype', 'requiredlevel'].some(function (k) { return lIx[k] === undefined; })) {
      learnWarn.push('Sheet Learn thiếu cột MinimonID / MoveID / LearnType / RequiredLevel.');
    } else {
      var lMonIds = mons.map(function (m) { return m.id; }), lMoves = Object.keys(moves).map(function (k) { return moves[k]; }), lCand = {};
      for (var lr = 1; lr < lVals.length; lr++) {
        var lRow = lVals[lr], lSid = str_(lRow[lIx.minimonid]), lSel = str_(lRow[lIx.moveid]), lType = str_(lRow[lIx.learntype]).toLowerCase();
        var lTxt = String(lRow[lIx.requiredlevel] == null ? '' : lRow[lIx.requiredlevel]).trim();
        if (!lSid || !lSel || lType === 'b' || lType === 'y') continue;   // b/y suy ra từ Minimon + Evolution
        var lBad = '', lLvl = /^[1-9][0-9]*$/.test(lTxt) ? Number(lTxt) : 0, lAny = lSid.toLowerCase() === 'any', lSelL = lSel.toLowerCase(), lHit = [];
        if (lType !== '' && lType !== 'x') lBad = 'LearnType không hợp lệ: ' + lType;
        else if (lTxt && !/^(0|[1-9][0-9]*)$/.test(lTxt)) lBad = 'RequiredLevel phải là số nguyên không âm';
        else if (lType === 'x' && lLvl) lBad = 'LearnType=x không được kèm RequiredLevel';
        else if (!lAny && lMonIds.indexOf(lSid) < 0) lBad = 'MinimonID không tồn tại: ' + lSid;
        if (!lBad) {
          if (lSelL === 'any') lHit = lMoves;
          else if (moves[lSel]) lHit = [moves[lSel]];
          else {
            lHit = lMoves.filter(function (m) { return String((m.g && m.g.he) || m.he || '').toLowerCase() === lSelL || String((m.g && m.g.category) || m.cat || '').toLowerCase() === lSelL; });
            if (!lHit.length) lBad = 'MoveID/hệ/Category không hợp lệ: ' + lSel;
          }
        }
        if (lBad) { learnWarn.push('Learn dòng ' + (lr + 1) + ': ' + lBad); continue; }
        if (lType !== 'x' && !lLvl) continue;                             // trống/0 = không có quyền
        var lSpec = (lAny ? 0 : 2) + (lSelL === 'any' ? 0 : (moves[lSel] ? 2 : 1));
        (lAny ? lMonIds : [lSid]).forEach(function (monId) {
          lHit.forEach(function (m) {
            var key = monId + '|' + m.id, prev = lCand[key];
            if (!prev || lSpec > prev.spec) lCand[key] = { lvl: lLvl, spec: lSpec, row: lr + 1 };
            else if (lSpec === prev.spec && prev.lvl !== lLvl) learnWarn.push('Learn: xung đột cho ' + key + ' (dòng ' + prev.row + ' và ' + (lr + 1) + '), giữ dòng đầu.');
          });
        });
      }
      Object.keys(lCand).forEach(function (key) {
        var p = key.split('|');
        (movePool[p[0]] || (movePool[p[0]] = [])).push(p[1]);
        if (lCand[key].lvl > 0) (moveLearnLevels[p[0]] || (moveLearnLevels[p[0]] = {}))[p[1]] = lCand[key].lvl;
      });
    }
  }
  var ms = learnSh ? null : ss.getSheetByName('Movesheet');`);
rep("  } else {\n    var mp = ss.getSheetByName('Move Pool')", "  } else if (!learnSh) {\n    var mp = ss.getSheetByName('Move Pool')");
rep('moveLearnLevels: moveLearnLevels, hasMovesheet: hasMovesheet,', 'moveLearnLevels: moveLearnLevels, hasMovesheet: hasMovesheet, learnWarnings: learnWarn,');
fs.writeFileSync(M + '.bak-learnsheet', raw);
fs.writeFileSync(M, crlf ? s.replace(/\n/g, '\r\n') : s);

/* Index: báo dòng Learn lỗi trong khối Đối đầu */
const I = 'Index.html'; let ix = fs.readFileSync(I, 'utf8'); const ixCrlf = ix.includes('\r\n'); ix = ix.replace(/\r\n/g, '\n');
const a = `<div data-a="msg"></div></div><div data-a="frame">`;
if (ix.split(a).length === 2) {
  ix = ix.replace(a, () => `<div data-a="msg">'+((S.data.learnWarnings||[]).length?'<span style="color:#ffc857" title="'+esc((S.data.learnWarnings||[]).slice(0,20).join('\\n'))+'">⚠ Sheet Learn có '+S.data.learnWarnings.length+' dòng có vấn đề (rê chuột để xem)</span>':'')+'</div></div><div data-a="frame">`);
  fs.writeFileSync(I + '.bak-learnsheet', fs.readFileSync(I)); fs.writeFileSync(I, ixCrlf ? ix.replace(/\n/g, '\r\n') : ix);
} else console.log('Lưu ý: không thêm được cảnh báo Learn vào Index.html (bỏ qua, không ảnh hưởng).');
console.log('Đã vá Mã.js để đọc sheet Learn (khóa cache v5). Nhớ clasp push và tạo Phiên bản mới.');
