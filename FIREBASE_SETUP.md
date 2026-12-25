# 🔥 실시간 Firebase 모드 설정 가이드 (약 5분)

> **꼭 필요한가요?**
> - **데모 모드(기본값)** — 설정 없이 바로 동작해요. 같은 브라우저(PC)에서 진행자 화면과 플레이어 탭을 함께 열어 연습하거나, **가상 친구 19명**으로 혼자서 20명처럼 테스트할 때 씁니다.
> - **실시간 Firebase 모드** — 학생 **휴대폰 여러 대**가 각자 무선 인터넷으로 접속하는 실제 겨울성경학교 진행에 필요해요. (무료 Spark 요금제로 충분합니다)

---

## 1. Firebase 프로젝트 만들기 (1분)

1. <https://console.firebase.google.com> 에 구글 계정으로 로그인
2. **프로젝트 추가** → 이름 입력 (예: `daniel-lords-prayer`) → Google Analytics는 **사용 안 함** → **만들기**

## 2. Realtime Database 만들기 (1분)

1. 왼쪽 메뉴 **빌드 > Realtime Database** → **데이터베이스 만들기**
2. 데이터베이스 위치: **Singapore (asia-southeast1)** 추천 → 다음
3. 보안 규칙: **잠금 모드**로 시작 → **사용 설정**

## 3. 주소(databaseURL) 복사하기

**데이터** 탭 맨 위에 있는 주소를 복사하세요.

```
https://daniel-lords-prayer-default-rtdb.asia-southeast1.firebasedatabase.app
```

> 끝에 `/` 는 붙이지 않아도 됩니다. (붙어도 자동으로 정리돼요)

## 4. 규칙(Rules) 붙여넣기 (1분)

**규칙** 탭을 열고 아래 내용을 그대로 붙여넣은 뒤 **게시**를 누르세요.

```json
{
  "rules": {
    "rooms": {
      ".read": true,
      ".write": true,
      "$roomCode": {
        "state": {
          ".validate": "newData.hasChildren(['phase','bossHp','bossMaxHp','timeLeft','phaseIdx','startedAt'])"
        },
        "players": {
          "$playerId": {
            ".validate": "newData.hasChildren(['name','icon','score','hits','lastActive']) && newData.child('name').isString() && newData.child('name').val().length <= 16 && newData.child('score').isNumber() && newData.child('score').val() >= 0 && newData.child('score').val() <= 100000 && newData.child('hits').isNumber() && newData.child('hits').val() >= 0 && newData.child('hits').val() <= 100000"
          }
        }
      }
    }
  }
}
```

**이 게임의 데이터 구조 (충돌이 없는 이유)**

| 경로 | 쓰는 사람 | 내용 |
|---|---|---|
| `/rooms/{방코드}/players/{플레이어ID}` | **플레이어 본인만** | `name`, `icon`, `score`, `hits`, `lastActive` |
| `/rooms/{방코드}/state` | **진행자 화면만** | `phase`, `bossHp`, `bossMaxHp`, `timeLeft`, `phaseIdx`, `startedAt` … |

> 규칙은 간단한 공개 행사용이에요. 게임 코드는 "플레이어는 자기 칸에만, 진행자만 state에" 쓰도록 만들어져 있어 두 사람이 같은 값을 덮어쓰는 충돌이 없습니다.
> 방 코드(4자리)를 아는 사람은 접속할 수 있으니 **QR/방 코드는 행사 참가자에게만** 보여 주세요. 끝난 방은 진행자 설정의 **명단·점수 초기화**로 정리할 수 있습니다.
> Spark(무료) 요금제: 저장 1GB, 월 다운로드 10GB. 이 게임은 한 판에 몇 MB도 쓰지 않아요.

## 5. 게임에 주소 연결하기 (2가지 방법 중 하나)

### 방법 A — 진행자 화면에서 바로 (가장 쉬움)

1. `host.html` 을 엽니다 (예: `https://내사이트/host.html` 또는 GitHub Pages 주소)
2. 오른쪽 위 **⚙ 설정** 클릭
3. `databaseURL` 칸에 3단계에서 복사한 주소를 붙여넣고 **저장하고 연결**
4. 화면 위 배지가 **실시간 Firebase** 로 바뀌면 성공!
   - 이 주소는 그 브라우저에 저장되고, **QR 링크에도 함께 담겨**(`&db=...`) 학생 휴대폰이 자동으로 같은 데이터베이스에 연결됩니다.

### 방법 B — 파일에 미리 적어 두기 (모든 기기 공통)

`firebase-config.js` 파일을 열어 `databaseURL` 에 주소를 적고 저장하세요. 배포(업로드) 전에 적어 두면 진행자·학생 모두 자동으로 실시간 모드로 열립니다.

```js
window.LPB_FIREBASE_CONFIG = {
  databaseURL: "https://daniel-lords-prayer-default-rtdb.asia-southeast1.firebasedatabase.app"
};
```

> ⚠️ **학생 휴대폰은 인터넷이 되는 웹 주소(https)** 로 열어야 해요. PC 파일을 직접 열거나(`file://`), 같은 PC의 `localhost` 로만 열면 휴대폰이 접속할 수 없습니다.
> GitHub Pages 등 무료 정적 호스팅에 폴더를 그대로 올리면 됩니다. (README의 "웹에 올리기" 참고)

## 6. 연결 확인

1. 진행자 화면에 뜬 **QR 코드**를 학생 휴대폰 카메라로 찍기 (또는 같은 주소에 방 코드 입력)
2. 닉네임·빛의 문장을 고르고 **입장하기!**
3. 진행자 화면 오른쪽 **빛의 용사들** 목록에 그 이름이 뜨면 성공!
4. 학생이 큰 버튼을 누르면 진행자 화면의 벽 체력이 줄어드는지 확인

## 문제 해결

| 증상 | 확인할 것 |
|---|---|
| 배지가 "데모 모드" 그대로 | 주소 오타(https://, `.firebasedatabase.app`), ⚙ 설정에서 다시 저장 |
| "실시간 Firebase 연결에 실패해 데모 모드로 시작했어요" 토스트 | 주소 확인 후 ⚙ 설정에서 다시 시도. 콘솔(F12)에 나온 주소를 확인 |
| 학생이 입장했는데 명단에 안 뜸 | 학생이 **다른 데이터베이스**에 연결됐을 수 있음 → 호스트 화면의 QR로 다시 입장 (QR에 db 주소가 들어 있음). 그래도 안 되면 `firebase-config.js` 에 주소를 적고 다시 배포 |
| "PERMISSION_DENIED" | 4단계 규칙을 **게시**했는지 확인 |
| 아이폰에서 흔들기 센서가 안 됨 | https 주소인지 확인 + **흔들기 센서 켜기** 버튼을 누르고 "동작 및 방향 접근" 허용. 안 되면 큰 버튼으로 공격! |
| Firebase 없이 연습만 하고 싶다 | ⚙ 설정 → **데모 모드로 되돌리기** (또는 주소 비우기) |
