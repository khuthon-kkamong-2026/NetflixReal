# Netflix Shuffle

본인 넷플릭스 계정의 추천을 무작위 순서로 다시 보여주는 Electron 앱.
넷플릭스 원본 뷰와 셔플된 카드 뷰를 토글로 전환.

## 구조

```
src/
├── main/index.js          ← Main 프로세스 (윈도우, BrowserView, IPC)
├── preload/index.js       ← Preload 브릿지
├── engine/
│   └── netflixExtractor.js ← 추출 스크립트 (BrowserView 안에서 실행될 코드)
└── renderer/index.html    ← UI (컨트롤 바 + 카드 그리드)
```

## 실행

```bash
npm install
npm start
```

## 1~3단계 검증 방법

### 1단계: 토글 동작
- 앱 실행
- 컨트롤 바의 [Netflix] / [🎲 Shuffle] 버튼 클릭
- 두 뷰가 즉시 전환되어야 함
- Shuffle 모드에서는 mock 카드 12개가 보임
- [↻ Reshuffle] 누르면 카드 순서가 바뀜

### 2단계: 세션 영속
- [Netflix] 모드 진입
- [Login] 버튼 클릭 → 넷플릭스 로그인 페이지 표시
- 직접 로그인 (이메일·비번·인증코드 모두 사용자가 입력)
- 앱 완전 종료 (Cmd+Q / 창 닫기)
- 다시 `npm start` → [Browse] 클릭 → 로그인 유지되어 있어야 함

### 3단계: 백그라운드 추출
- 위 2단계로 로그인된 상태여야 함
- Shuffle 모드에서 [⟳ Extract] 버튼 클릭
- 10~30초 대기 (백그라운드에서 넷플릭스 페이지 로드 + 스크롤 + 추출)
- 추출 성공 시:
  - 카드 그리드가 mock에서 실제 작품 데이터로 교체됨
  - 우측 메타에 `live` 표시
  - DevTools 콘솔(View > Toggle Developer Tools)에서 `[extract] result:` 객체 확인
  - 50개 이상 작품이 추출되면 OK
- 실패 시 사유 표시:
  - `not-logged-in` → 2단계 로그인부터
  - `no-titles` → 셀렉터가 안 맞음 (넷플릭스 구조 변경)

## 4단계로 넘어가기 전 체크리스트

- [ ] 두 모드 토글이 깔끔하게 동작
- [ ] 앱 재시작 후 로그인 유지
- [ ] [⟳ Extract] 한 번에 50+ 작품 추출
- [ ] 카드 클릭 시 콘솔에 mock 토스트 또는 외부 링크 동작 확인

## 참고

- 좌측 넷플릭스 뷰에는 어떤 코드도 주입하지 않음 (인젝션 금지 원칙)
- 추출용 BrowserView는 같은 세션 파티션을 공유 → 한 번 로그인하면 추출도 가능
- User-Agent를 Chrome으로 위장 (Electron 기본 UA면 일부 페이지가 차단)
