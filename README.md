# SmartThings UI Helper

SmartThings Edge 드라이버의 앱 화면을 미리 구상하는 웹 도구입니다.
capability를 끌어다 놓아 화면을 만들고, 드라이버에 바로 넣을 파일로 내보냅니다.

## 사용

https://oiouoio.github.io/Smartthings-UI-Helper/ 에서 바로 쓸 수 있습니다. (`main`에 푸시하면 자동 배포)

## 실행

```sh
npm install
npm run dev      # 개발 서버
npm run build    # dist/ 에 정적 파일 생성 (아무 웹 서버에 올리면 됨)
npm test         # export 로직 테스트
```

PC·태블릿 같은 큰 화면을 기준으로 만들었습니다.

## 기본 개념

SmartThings 앱은 capability를 **위에서 아래로 쌓아서** 그립니다. 자유 배치(x/y)는 안 됩니다.
그래서 이 도구에서 정하는 것은 다음과 같습니다.

| 정하는 것 | 결과 파일 |
| --- | --- |
| 컴포넌트(main, sub…)와 그 안의 capability 순서 | 프로필 YAML, device-config `detailView` |
| 상세 화면 표시 여부 | device-config `detailView` |
| 대시보드 상태 문구 / 버튼 | device-config `dashboard` |
| 자동화 조건 / 동작에 쓸지 | device-config `automation` |
| 값 범위·허용값 제한 | 프로필 `config.values` (+ device-config `values`) |
| 커스텀 capability (속성, 표시 방식, 버튼) | capability 정의 JSON + 프레젠테이션 JSON |
| 설정 화면 항목 (정수, 실수, 켜기/끄기, 선택, 텍스트) | 프로필 `preferences` |

표준·커스텀 capability 모두 **같은 구조(속성 + 위젯)** 로 표현합니다.
미리보기와 export는 이 구조 하나에서 규칙으로 만들어집니다. (`src/model/types.ts`)

## 화면

- **왼쪽 팔레트**: 표준 capability와 직접 만든 커스텀 capability. 끌어다 놓거나 `+`로 추가.
- **가운데 캔버스**: 상세 화면 / 대시보드 / 자동화 / 설정 탭. 편집·미리보기, 폰·태블릿, 라이트·다크 전환.
- **오른쪽 패널**: 기기 설정, 컴포넌트, 선택한 capability 설정.

단축키: `Ctrl+Z` 되돌리기, `Ctrl+Shift+Z` 다시하기, `Delete` 선택 항목 빼기.
작업은 브라우저에 자동 저장됩니다. `저장`으로 프로젝트 파일을 받고 `열기`로 다시 엽니다.
`열기`는 기존 드라이버의 `profiles/*.yml`도 읽을 수 있습니다. (설정 항목 포함)

## 설정 화면 (preferences)

`설정` 탭에서 항목을 추가하고 끌어서 순서를 바꿉니다. 자주 쓰는 항목(온도 보정, 보고 주기 등)은 템플릿으로 바로 넣을 수 있습니다.
드라이버에서는 `device.preferences.<이름>`으로 읽고, 값이 바뀌면 `infoChanged` 이벤트가 옵니다.
**기본 설정 참조**: SmartThings가 정의해 둔 설정(`tempOffset`, `reverse`, `leakSensitivity` 등)은 `기본 설정 참조…`로 넣습니다.
프로필에는 `preferenceId`와 `explicit: true`만 들어갑니다. 목록은 SmartThings 공식 드라이버에서 실제로 쓰는 것을 모았고, 목록에 없는 id도 직접 입력할 수 있습니다.
미리보기의 제목·범위는 추정값입니다. 범위를 직접 정하고 싶으면 `직접 정의로 바꾸기`를 누르세요.
`ns.myPref`처럼 네임스페이스가 붙은 설정은 Lua에서 `device.preferences["ns.myPref"]`로 읽습니다.

## 스케줄 (시간 + 요일)

SmartThings에는 시간 선택기나 요일 버튼이 없습니다. (공식 SDK `@smartthings/core-sdk`의 타입 기준: 화면 요소는 switch, slider, list, textField, numberField, stepper 등뿐이고, 설정 종류에도 시간·날짜가 없습니다.)
그래서 있는 요소를 묶은 템플릿을 제공합니다.

- **설정 화면**: `템플릿에서 추가… → 스케줄`. 켜기 + 시(00–23) + 분(5분 간격) + 요일 7개.
- **상세 화면**: 팔레트 `템플릿으로 만들기… → 스케줄`. 같은 구성의 커스텀 capability를 만들어 배치.
- Lua 예시에 `check_schedule` 판단 함수와 읽기 함수가 들어갑니다. 허브 시간이 UTC일 수 있으니 실제 기기에서 확인하세요.

단순한 일정이라면 앱의 '루틴'(시간·요일 조건 내장)을 쓰는 편이 더 쉽습니다.

## Export 결과 (ZIP)

```
profiles/<name>.yml                         프로필
presentation/<name>.device-config.json      화면 구성 (vid 발급용)
capabilities/<id>.json                      커스텀 capability 정의
capabilities/<id>.presentation.json         커스텀 capability 프레젠테이션
src/ui_helper_example.lua                   Lua 예시 (커스텀 명령 처리, 설정값 읽기·변경 감지)
SETUP.md                                    CLI 등록 순서
project.st-ui.json                          다시 편집할 때 여는 파일
```

등록 순서는 `SETUP.md`에 들어 있습니다. 요약:

1. `smartthings capabilities:create` / `capabilities:presentation:create` (커스텀이 있을 때)
2. `smartthings presentation:device-config:create` → `vid` 받기
3. 받은 `vid`를 Export 창에 넣거나 프로필 `metadata.vid`에 넣기
4. `smartthings edge:drivers:package` 후 설치

## 구조

```
src/model/     데이터 모델, 표준 capability 카탈로그, 상태 저장소
src/export/    프로필 / device-config / 커스텀 capability 생성, 검증, 가져오기
src/preview/   SmartThings 앱 모양 위젯
src/ui/        팔레트, 캔버스, 패널, 대화상자
```

표준 capability를 더 넣으려면 `src/model/catalog.ts`에 한 줄씩 추가하면 됩니다.
