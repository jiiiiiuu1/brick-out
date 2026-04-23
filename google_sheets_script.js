/**
 * Google Apps Script (글로벌 리더보드용 - 최종 정밀 수정본)
 */

function doPost(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    var data = JSON.parse(e.postData.contents);
    
    // 데이터 추가 순서: [타임스탬프, 이름, 완료시간]
    sheet.appendRow([
      data.timstamp,   // A열
      data.name,       // B열
      data.finishtime  // C열
    ]);
    
    return ContentService.createTextOutput(JSON.stringify({"result": "success"}))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (f) {
    return ContentService.createTextOutput(JSON.stringify({"result": "error", "error": f.toString()}))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    // getDisplayValues()를 사용하여 셀에 보이는 텍스트 그대로 가져오기 (날짜 변환 문제 방지)
    var rows = sheet.getDataRange().getDisplayValues(); 
    var data = [];
    
    if (rows.length === 0) return ContentService.createTextOutput(JSON.stringify([])).setMimeType(ContentService.MimeType.JSON);

    // 헤더 건너뛰기 로직
    var startIdx = 0;
    if (rows.length > 0) {
      var firstCell = rows[0][0].toLowerCase();
      // 첫 칸이 'timestamp'거나 한글 '타임스탬프', '날짜' 등인 경우 헤더로 간주
      if (firstCell.includes("time") || firstCell.includes("날짜") || firstCell.includes("번호")) {
        startIdx = 1;
      }
    }

    for (var i = startIdx; i < rows.length; i++) {
      var row = rows[i];
      if (row.length < 3) continue;

      var name = row[1];    // B열: 이름
      var timeStr = row[2]; // C열: 완료시간 (00:00 형식)

      if (!name || !timeStr) continue;

      data.push({
        name: name.toString(),
        timeStr: timeStr.toString(),
        timeValue: parseTimeToSeconds(timeStr.toString())
      });
    }
    
    return ContentService.createTextOutput(JSON.stringify(data))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (f) {
    return ContentService.createTextOutput(JSON.stringify([])).setMimeType(ContentService.MimeType.JSON);
  }
}

function parseTimeToSeconds(timeStr) {
  try {
    if (!timeStr) return 999999;
    // 만약 데이터가 "0:00:08" 처럼 시:분:초로 되어있을 경우를 대비
    var parts = timeStr.split(':');
    var mins = 0;
    var secs = 0;
    
    if (parts.length === 3) { // HH:MM:SS
      mins = parseInt(parts[1], 10);
      secs = parseInt(parts[2], 10);
    } else if (parts.length === 2) { // MM:SS
      mins = parseInt(parts[0], 10);
      secs = parseInt(parts[1], 10);
    } else {
      return 999999;
    }
    
    return (mins * 60) + secs;
  } catch (e) {
    return 999999;
  }
}
