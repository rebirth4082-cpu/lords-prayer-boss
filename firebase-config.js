/* =====================================================================
 *  firebase-config.js — 실시간 Firebase 모드 설정 (선택 사항)
 *
 *  ▶ 아무것도 안 적으면?  "데모 모드"로 바로 동작해요!
 *      (같은 브라우저의 호스트 탭 ↔ 플레이어 탭끼리 연결 / 가상 친구 19명 테스트 가능)
 *
 *  ▶ 실제 휴대폰 여러 대와 연결하려면?
 *      1) 아래 databaseURL 에 Firebase Realtime Database 주소를 붙여넣으세요.
 *      2) 또는 host.html 오른쪽 위 "⚙ 설정" 창에서 주소를 넣어도 돼요.
 *         (⚙ 설정에 넣은 주소는 그 브라우저에만 저장되고, QR 링크에도 함께 담겨
 *          학생 휴대폰이 자동으로 같은 데이터베이스에 연결됩니다.)
 *
 *  자세한 순서는 같은 폴더의 FIREBASE_SETUP.md 를 보세요 (약 5분).
 * ===================================================================== */

window.LPB_FIREBASE_CONFIG = {
  // 예시: "https://daniel-lords-prayer-default-rtdb.asia-southeast1.firebasedatabase.app"
  databaseURL: "https://daniel-lords-prayer-default-rtdb.asia-southeast1.firebasedatabase.app"
};
