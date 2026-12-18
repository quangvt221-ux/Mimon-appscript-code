/* =====================================================================
 *  KIỂM TRA NHANH (chạy trong trình soạn thảo, xem Nhật ký thực thi)
 * ===================================================================== */

function selfTest() {
  var out = {
    ss: getSS_().getName(),
    sheets: getSS_().getSheets().map(function (s) { return s.getName() + ' (' + Math.max(0, s.getLastRow() - 1) + ' dòng)'; }),
    minimon: minimonList_().length,
    moves: moveList_().length,
    items: itemList_().length,
    weather: weatherList_().length,
    stages: stageList_().length,
    typeChartRows: Object.keys(typeChart_()).length
  };
  Logger.log(JSON.stringify(out, null, 2));
  return out;
}
