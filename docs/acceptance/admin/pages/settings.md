# `pages/settings/` (설정) 인수 조건

[`docs/refactor/admin.md`](../../../refactor/admin.md) 3~5절, [`docs/acceptance/core/schema-config.md`](../../core/schema-config.md), [`docs/acceptance/admin/README.md`](../README.md)를 바탕으로 정한 설정 화면(`/settings/$tab` · `/settings/$plugin/$tab`)의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 탭 · 통합 초안 · 플러그인 설정 탭 | 상단 `설정` 헤더(개발 서버 내장 탭 4종 공통으로 항상 고정되는 `되돌리기` · `저장(primary)`, 운영 서버 개발 전용 탭 `읽기 전용` 배지)와 탭 줄(`사이트` · `언어` · `컬렉션` · `관리자` · 등록된 플러그인 `settingsTabs`, 첫 탭 시작선을 `설정` 제목과 맞추고 아래에 `880px` 전체 가로 구분선 표시)을 표시한다. 개발 서버에서 `사이트` · `언어` · `컬렉션`의 모든 편집은 하나의 **통합 초안**에 쌓이고 탭·컬렉션·필드를 오가도 유지되며, 상단 `저장` 한 번으로 변경된 스키마(`schema.update`)·사이트 이름(`config.update`)을 저장하고 `되돌리기` 한 번으로 전체 초안을 저장 상태로 복원한다 | 탭 이동 시 `되돌리기` · `저장` 버튼 깜빡임 없음, 등록되지 않은 플러그인 설정 탭이면 탭 줄을 유지한 채 `페이지를 찾을 수 없어요` 표시, 플러그인 설정 탭 본문 오류 시 다른 탭 유지 및 `다시 시도` 복구, 미저장 통합 초안이 있을 때 설정 밖 이탈 보호(`leaveGuard`), 스키마 성공·사이트 이름 실패 부분 실패 시 저장된 스키마만 초안에서 정리해 재시도 시 `config.update`만 재전송 |
| 사이트 (`site`) | `config.get`으로 현재 사이트 이름을 표시하고, 개발 서버(`config.dev === true`)에서 사이트 이름 입력을 통합 초안에 반영해 상단 헤더 `되돌리기` · `저장`(`config.update`)으로 저장한다 | 운영 서버(`config.dev !== true`)에서는 `읽기 전용` 표시와 함께 읽기 전용으로 보이고 수정 컨트롤 미표시, `config.get` 응답의 내부 설정(`plugins` 등) 미노출, 빈/공백 이름 저장 거절, 서버 거절(`FORBIDDEN` 등) 시 입력값 유지 및 오류 안내, 저장 진행 중 중복 클릭 및 `되돌리기` 차단, 초기 조회 실패 시 오류 안내 및 `다시 시도` 복구, 백그라운드 재조회 실패 시 입력 중인 초안 유지 |
| 언어 (`languages`) | `schema.get`으로 콘텐츠 언어 목록과 첫 번째 언어(새 글의 기본 언어)의 `원문` 라벨을 보여 주고, 개발 서버(`config.dev === true`)에서 목록 아래 `+ 언어 추가`의 이름 검색 선택(중복 제목·바깥 스크롤바 없는 단일 스크롤 팝오버, 표준 BCP-47 언어·지역 변형, 보조 `직접 코드 입력` 포함) · 보조 언어 순서 변경(`위로` · `아래로`) · `원문으로 정하기` · `빼기`를 통합 초안에 반영한 뒤 상단 헤더 `저장`(`schema.update`, `locales`와 `expected: { locales }` 포함)으로 저장한다 | 운영 서버(`config.dev !== true`)에서는 `읽기 전용` 표시와 함께 읽기 전용으로 보이고 `+ 언어 추가`·편집 메뉴 미표시, 첫 번째 언어(`원문`)는 순서 이동에서 고정하고 저장된 원문 변경·저장된 언어 빼기는 상단 `저장` 시 통합 확인 대화창 필수(취소 시 미호출, 미저장 새 언어 제거는 확인 없음), 빈 값·`??` 등 표준 BCP-47 형식이 아닌 문자열·대소문자 무시 중복 코드 추가 거절(관리자 입력 규칙, 대소문자 정규화), 마지막 1개 언어 빼기 불가, 다른 수정이 먼저 저장되어 `CONFLICT`가 나면 자동 재시도 없이 최신 스키마를 다시 불러오고 충돌 안내 표시, 쓰기 진행 중 다른 변경 차단 및 서버 거절 시 초안 유지, 초기 조회 실패 시 오류 안내 및 `다시 시도` 복구 |
| 컬렉션 (`collections`) | `schema.get`으로 컬렉션 레일(`기본 \| 필드` 전환, 기본 진입은 `기본` 보기)과 컬렉션 기본 정보(삭제 구역 역참조 링크 이동 포함) 및 8종 필드 목록(대표 제목 필드 `글 제목` 표시 · 조건부 기본 접힘 · 행 맨 앞 펼침 화살표와 분기 수 표시 · 펼침 시 분기별 하위 필드 표시) · 오른쪽 상세 패널(상단 고정 속성 → `이름` · `설명` → `선택지`/`분기`[`28px` 균일 높이] → `필수` · `최대 글자`, 편집 패널은 실시간 통합 초안 반영이라 중복 저장 바닥 없음)을 보여 준다. 개발 서버(`config.dev === true`)에서 컬렉션 생성·기본 정보 수정·삭제, 8종 필드 생성·수정·순서 변경·삭제, 조건부 분기 추가·순서 변경·삭제 및 하위 필드 편집을 통합 초안에 반영한 뒤 상단 헤더 `저장`(`schema.update`, `collections`와 `expected: { collections }` 포함)으로 저장한다 | 운영 서버(`config.dev !== true`)에서는 `읽기 전용` 표시와 함께 읽기 전용으로 보이고 편집·추가·순서·삭제 컨트롤 미표시(필드 클릭 시 읽기 전용 패널 · 생성 주소 진입 시 읽기 전용 유지), `기본`의 키와 필드 수정 패널의 `key`·`type`·`relation.to`·`many`는 생성 후 고정, 저장된 서버 데이터가 지워지거나 바뀌는 파괴적 변경(컬렉션 삭제 · 필드 삭제 · 분기 삭제 · 본문 끄기 · 언어 삭제 · 원문 언어 변경)은 상단 `저장` 시 단일 통합 확인 대화창 필수(취소 시 미호출 · 미저장 초안 항목 제거는 확인 없음), 다른 컬렉션이 참조 중인 컬렉션 삭제 차단 및 삭제 구역에 참조 링크 표시, 마지막 분기·선택지 제거 및 조건부 중첩 차단, 잘못된 키·예약어·중복·식별자 바이트 초과·빈 선택지/분기·없는 관계 대상·잘못된 `max` 거절(관리자 입력 규칙), `CONFLICT` 시 자동 재시도 없이 최신 스키마를 불러오고 초안 유지(다시 저장 시 키 중복·삭제 범위·고정 구조 재검증 후 변경분과 분기 순서 변경만 병합 · 삭제 범위 확대 시 재확인), 미제출 `새 컬렉션`/`새 필드` 폼 이탈 시 확인 창, 쓰기 중 중복 요청 및 `되돌리기` 차단, 세션 변경 뒤 늦은 저장 응답의 캐시·토스트 차단, `config.get`/`schema.get` 초기 조회 실패 복구 및 편집 중 백그라운드 재조회 실패 시 초안 유지, 빈 스키마 시 안내 및 개발 서버 바로 만들기 |
| 관리자 (`admin`) | 이 브라우저의 개인 설정(`화면 모드` · `화면 언어`)과 현재 로그인 계정 이메일·`로그아웃`(`session.delete`)을 왼쪽 구역 제목(`화면` · `계정`)과 오른쪽 가로 행(`좌 라벨 ↔ 우 컨트롤` + 행 구분선)의 2단 구역 및 구역 간 가로 구분선으로 배치해 `localStorage`에 즉시 반영하고 실제 테마·언어에 연동한다 | `화면 모드` 변경 시 `data-theme` 즉시 반영, `화면 언어` 변경 시 라벨 즉시 전환, 로그아웃 실패 시 오류 안내와 현재 화면 유지, 로그아웃 진행 중 중복 클릭 차단 |

> **공통 계약**:
> - **탭과 주소**: 내장 탭은 `site`(`사이트`), `languages`(`언어`), `collections`(`컬렉션`), `admin`(`관리자`) 넷이다. 플러그인 설정 탭은 `AdminPlugin.settingsTabs`(`"/settings/$plugin/$tab"`)로 내장 탭 뒤에 등록 순서대로 붙는다. 탭 식별과 오류 경계 키에는 인코딩된 경로 쌍(`routeKey`)을 써서 콜론(`:`)이 포함된 이름끼리도 충돌하지 않는다.
> - **통합 설정 초안과 상단 헤더 (`PageHeader`)**: 개발 서버(`config.dev === true`)에서 `사이트` · `언어` · `컬렉션`의 모든 편집(사이트 이름 수정, 언어 추가·순서 변경·원문 변경·빼기, 컬렉션 생성·수정·삭제, 필드 생성·수정·순서 변경·삭제, 조건부 분기 편집)은 `SettingsPage`가 소유한 **단일 통합 초안**에 쌓인다. 내장 탭 4종(`사이트` · `언어` · `컬렉션` · `관리자`)에서는 상단 `PageHeader` 우측(`page-header-actions`)에 `[저장 전 변경 있음(변경 있을 때)] [되돌리기] [저장(primary)]`가 탭을 바꿔도 사라지지 않고 항상 고정 표시된다(플러그인 설정 탭은 자체 `PageSection` 우측 액션을 쓰므로 중복 `저장`을 피하기 위해 헤더의 내장 `되돌리기 · 저장`을 숨기고, 내장 탭으로 돌아오면 초안과 헤더 액션을 그대로 유지한다). 운영 서버(`config.dev !== true`)의 `관리자` 탭에는 통합 저장 액션과 `읽기 전용` 배지를 모두 표시하지 않으며 개인 설정과 로그아웃은 정상 동작한다. 설정 내장 탭·컬렉션·필드·패널 닫기 사이를 오가도 통합 초안(기존 필드의 잘못된 `max`나 미확정 `pending` 선택지/분기 입력 포함)은 유지되며 확인 창을 띄우지 않는다. 좁은 화면(`1024px` 미만)에서 오버레이 `FieldEditPanel`이 `main`을 가릴 때도 `×`·`Escape`로 패널을 닫으면 입력이 그대로 보존되어 상단 헤더 `저장`으로 이어서 저장할 수 있다. 설정 화면 밖으로 나가거나 아직 초안에 추가하지 않은 `새 컬렉션`/`새 필드` 생성 폼에서 입력을 남긴 채 이동할 때만 `leaveGuard` 이탈 확인 창을 띄운다.
> - **통합 저장 · 확인 대화창 · 충돌 · 부분 실패**:
>   - 상단 `되돌리기`는 확인 대화창 없이 서버 호출 `0`회로 `사이트` · `언어` · `컬렉션` 전체 초안을 마지막 저장 기준 상태로 즉시 되돌린다(현재 열어 둔 컬렉션이나 필드가 미저장 초안에만 있던 것이면 남은 첫 컬렉션/목록으로 안전하게 이동).
>   - 아직 초안에 제출하지 않은 `새 컬렉션` 또는 `새 필드` 생성 폼에 입력값이 남아 있는 상태에서 상단 `저장`을 누르면, 서버를 호출하지 않고 생성 폼을 먼저 제출(`만들기` · `필드 추가`)하거나 취소하도록 안내한다.
>   - 상단 `저장`은 먼저 변경된 모든 항목(`siteName` 비어 있음, 닫혀 있거나 다른 탭에 있는 기존 필드의 잘못된 `max`·빈 선택지/분기·미확정 `pending` 입력 포함)을 검증한다. 유효한 `pending` 입력은 함께 확정해 저장하고, 오류가 하나라도 있으면 `schema.update`와 `config.update`를 모두 호출하지 않고 해당 탭/필드 패널로 이동해 오류를 안내한다.
>   - 이어서 서버 저장 기준선 대비 **파괴적·영향 큰 변경 6종**(저장된 언어 빼기 · 저장된 원문 언어 변경 · 저장된 컬렉션 삭제 · 저장된 컬렉션 본문 끄기 · 저장된 필드 삭제 · 저장된 조건부 분기 삭제)이 하나 이상 있으면 **단일 통합 확인 대화창**으로 영향 항목을 모두 요약해 확인한다(취소 시 서버 호출 없음, 아직 저장하지 않은 새 초안 항목을 지우는 것은 확인 없음, 선택지 빼기와 텍스트 `max` 축소도 확인 없음).
>   - 확인을 마치면 세션 단위 쓰기 잠금(`useScopedWriteLock`) 안에서 ① `locales` 또는 `collections`가 바뀌었으면 바뀐 키만 담아(둘 다 바뀌었으면 한 번의 호출에 함께 담아) `schema.update`를 기준 `expected`와 함께 1회 호출하고, ② 같은 활성 세션(`isSameActiveSession`)이고 `schema.update`가 성공(또는 스키마 변경 없음)한 뒤 `siteName`이 바뀌었으면 `config.update({ name })`를 호출한다.
>   - `schema.update`가 `CONFLICT`를 돌려주면 자동 재시도하지 않고 `config.update`도 호출하지 않으며, 진행 중 `schema.get`을 취소하고 최신 스키마를 불러와 충돌 안내를 표시한다.
>     - **언어 충돌 병합**: 기준 `baseLocales` 대비 서버 최신 `latestLocales`와 사용자 초안 `mineLocales`를 3-way 병합한다. ① **원문(`locales[0]`)**: 서버가 원문을 바꿨으면(`latest[0] !== base[0]`) 서버 최신 원문 `latest[0]`을 최우선으로 유지하고(사용자가 그 언어를 제거했더라도 원문 보호를 위해 제거하지 않는다), 서버 원문이 그대로이고 사용자가 원문을 바꿨으며 그 언어가 생존 집합에 있으면 사용자 원문 `mine[0]`을 채택한다. ② **생존 집합과 보조 언어 순서**: 서버가 제거한 언어(`base \ latest`)는 사용자 초안에 그대로 남아 있더라도 되살리지 않고 제외하며, 서버가 새로 추가한 언어(`latest \ base`)와 사용자가 새로 추가한 언어(`mine \ base`, 대소문자 무시 정규화 중복 제거)는 모두 보존하고, 사용자가 제거한 언어(`base \ mine`)는 위 원문 보호 및 최소 1개 유지 규칙에 걸리지 않을 때만 제외한다. 원문을 제외한 보조 언어는 생존 집합 중 `mine`에 있는 언어들을 `mine`의 상대 순서대로 먼저 두고, 그 뒤에 서버가 새로 추가한 언어(`latest \ base`)들을 `latest`의 상대 순서대로 이어 붙인다. 병합 결과를 화면에 즉시 보여 주고 충돌 안내로 재검토하게 하며, 사용자가 상단 `저장`을 다시 누르면 최신 `expected.locales`로 전송한다.
>     - **컬렉션 충돌 병합 · 저장된 키 재사용 차단**: 최신 스키마 위에 변경분·분기 증감·분기 상대 순서만 병합하고(기존 `schema-merge` 규칙 유지), 키 선점·삭제 대상/상위 분기 소실·고정 구조 변경·삭제 범위 확대(재확인)를 재검증한다. 다른 관리자가 새 외부 참조를 추가해 삭제가 막힌 컬렉션이 있으면 해당 컬렉션의 삭제 변경만 초안에서 해제해 레일과 기본 보기를 복원하고(다른 초안 변경은 유지) 최신 외부 참조 링크를 표시하며, 이후 재저장에서도 해당 컬렉션 삭제는 전송하지 않는다. 또한 서버 저장 기준선(`baseline`)에 아직 남아 있는 컬렉션·필드 키는 초안에서 삭제했더라도 삭제를 먼저 저장하기 전에는 같은 키로 새 컬렉션·필드를 다시 만들 수 없게 거절해 고정 속성 변경·삭제 확인 우회를 막는다(아직 서버에 저장하지 않은 새 초안 키는 삭제 뒤 바로 다시 만들 수 있다).
>   - `schema.update`가 성공한 뒤 `config.update`가 실패하면, 이미 저장된 스키마 기준선과 캐시는 최신으로 갱신해 스키마 변경은 정리하고 `siteName` 초안만 남긴 채 오류를 안내한다(이후 재시도 시 `schema.update`를 다시 보내지 않고 `config.update`만 호출한다).
>   - 저장 진행 중 세션이 바뀌면(`!isSameActiveSession`) 먼저 끝난 `schema.update` 뒤 후속 `config.update`를 호출하지 않고 캐시 갱신·무효화·재조회·토스트를 모두 건너뛰며, 이전 세션의 초안도 새 세션에 남기지 않는다.
> - **개발 서버 판정 (`config.dev === true`)**: 사이트 이름 수정(`config.update`), 언어 구성 수정(`schema.update`), 컬렉션·필드·분기 수정(`schema.update`)은 코어의 `config.get()`이 돌려준 `dev === true`일 때만 편집 컨트롤을 연다. 운영 서버(`dev !== true`)에서는 같은 화면이 읽기 전용으로 유지되고 편집 컨트롤만 사라지며, 개발 전용 탭(`사이트` · `언어` · `컬렉션`) 헤더 우측(`PageHeader` `actions`)에 `Lock` 아이콘과 `읽기 전용` 배지(툴팁으로 이유 안내)를 두고 탭 하단 안내 문장은 표시하지 않는다. `config.get()` 응답에 내부 설정(`storage`·`plugins` 등)이 포함되어 있어도 UI에는 `name`만 표시한다.
> - **언어 변경 규칙**: 코어의 `schema.locales` 첫 번째 언어는 새 글의 기본 언어다(기존 글의 `source_locale`은 글별로 유지된다). 목록 아래 `+ 언어 추가` 팝오버는 검색 단계에서 중복 제목(`언어 추가`)을 두지 않고 `SearchInput size="sm"`과 단일 스크롤 목록(`max-h-52` 이하, 바깥 `Popover` 스크롤바 없음)으로 표준 BCP-47 언어(지역 변형 포함)를 검색해 통합 초안에 추가하며 보조 `직접 코드 입력`으로 추가한다. 관리자 입력 규칙으로 언어 코드는 표준 기본 태그 형식 **`language[-Script][-Region]`**(확장 서브태그 `-u-*` · `-x-*` 제외)과 `Intl.getCanonicalLocales` 통과 값으로 제한하며, 빈 값·제어 문자·공백·슬래시·역슬래시·`??` 등 비표준 문자열·정규화 기준 대소문자 무시 중복(입력 코드와 기존 초안 목록 코드 모두 `Intl.getCanonicalLocales`로 정규화해 양방향 비교, 비표준 기존 코드 `ko_KR` 폴백 안전)·마지막 1개 언어 제거 차단은 초안 반영 전에 거절하고, 유효한 코드는 `Intl.getCanonicalLocales`의 표준 대소문자(`en-us` → `en-US`)로 정규화한다. 첫 번째 언어(`원문`)는 `위로`·`아래로` 이동 대상에서 고정해 첫 자리가 바뀌는 경로를 `원문으로 정하기` 하나로 통일한다.
> - **컬렉션 · 필드 편집과 패널 순서**: 컬렉션 탭에 별도 보기 쿼리 없이 진입하면 `기본`(`info`) 보기가 먼저 열리고, `필드`(`?view=fields` 또는 `?field=...` · `?new=field`)로 전환하면 필드 목록과 오른쪽 상세 패널을 보여 준다(`field`나 `new=field`가 잘못된 `view`와 함께 와도 `필드` 보기가 우선하며, 패널을 닫거나 열린 필드를 삭제할 때는 `?view=fields`를 유지해 `기본` 보기로 튀지 않는다). `필드` 보기에서 컬렉션의 대표 제목 필드(`representativeTextFieldKey` 규칙: 최상위 `title` → `name` → 첫 번째 최상위 `text` 필드, 조건부 하위 필드는 제외)에는 `글 제목` 연결 표시를 두고, 조건부 필드는 **행 맨 앞(왼쪽)의 트리 펼침 화살표(`28×28px`, `aria-expanded`)**로 펼치고 접으며 이름 뒤에 분기 수(`분기 N`)를 표시한다. 다른 컬렉션이 참조 중인 컬렉션(현재 초안 기준)은 별도 구역을 두지 않고 `컬렉션 삭제` 구역에 삭제 버튼 대신 **외부 컬렉션의 참조 관계 필드 링크만** 표시해 클릭 시 해당 컬렉션·분기 펼침·필드 상세 패널로 이동하게 한다(자기 자신만 참조하는 컬렉션은 삭제를 막지 않는다). 분기·선택지·하위 필드·최상위 필드의 추가 버튼 이름은 서로 구분되는 라벨(`분기 추가` · `선택지 추가` · `하위 필드 추가` · `필드 추가`)을 쓰며, `OptionList`의 행·추가 버튼·인라인 입력(`Input`·`Button`)은 모두 `28px`(`size="sm"`) 균일 높이로 정렬해 시프트가 없게 한다. 새 컬렉션·새 필드 생성 폼은 영문 이름 입력 시 `suggestSchemaKey`로 키를 자동 제안하되 직접 수정 뒤에는 덮어쓰지 않고, 제출 시 통합 초안에 추가해 새 대상을 바로 연다. 기존 필드 편집 패널(`FieldEditPanel`)은 상단에 고정 속성(`키` · `종류` · `대상` · `여러 개`)을 읽기 전용으로 두고 이어서 `이름` · `설명` → `선택지`/`분기` → `필수` · `최대 글자` 순으로 배치하며(생성 패널도 `종류` → `이름` · `키` · `설명` → `대상` → `선택지`/`분기` → `필수` · `최대 글자` · `여러 개` 순), 실시간으로 통합 초안에 반영하므로 패널 하단에 중복 `되돌리기 · 저장` 바닥을 두지 않는다. 조건부 필드 안의 하위 필드에는 `conditional` 종류를 둘 수 없다(1 depth 고정). `+ 선택지 추가`/`+ 분기 추가` 입력칸에 적어 두고 추가 버튼을 누르지 않은 값도 상단 `저장` 시 함께 검증·반영한다.
> - **코어 검증과 관리자 입력 규칙 구분**: 코어 `schema-file.ts`는 빈 문자열·`"`·`.`·`__`·예약 컬렉션/필드 키·63바이트 식별자 한도(합성 열 이름 포함)·존재하지 않는 `relation.to`를 거절하지만, 숫자만 있는 키·빈 선택지/분기 목록·`0` 이하 또는 소수 `max`는 허용한다. 관리자는 객체 키 순서 안정성과 편집 안전을 위해 새로 입력하거나 수정 저장할 때 숫자만 있는 키·빈 선택지/분기 목록·`1` 미만 또는 정수가 아닌 `max`도 관리자 입력 규칙으로 거절하며, 기존 스키마에 빈 선택지·빈 분기가 들어 있어 다른 속성만 바꿔 저장하려 할 때도 유효한 선택지·분기를 채우도록 거절한다.
> - **라벨 어휘 · 글자 위계**: `원문`과 `글 제목`은 일반 라벨(`Badge` 등)로 표시하고 `StatusDot`은 발행 상태 3종(`초안` · `발행됨` · `바뀜`)에만 쓴다. 글자 위계는 `docs/design/admin/design.md` 토큰을 따른다: 구역 제목(`PageSection` · `StackSection`)은 `heading`(14px Bold), 탭(`Tab`) · 컬렉션 전환 바(`SwitchBarItem`) · 목록 행(`SiteTab` · `LanguagesTab` · `AdminTab` · `FieldRow`) · 조건부 분기 제목(`FieldBranch`)은 `control`/`menu`(13px), 필드 라벨은 `label`(12px Semibold), 보조 문구는 `caption`(12px).
> - **백그라운드 재조회 보존**: `config.get`이나 `schema.get`의 초기 로딩(`data === undefined`)이 실패했을 때만 오류 안내와 `다시 시도`를 표시한다. 컬렉션·언어 탭에서 `schema.get`은 성공하고 `config.get`만 실패하면 스키마를 읽기 전용으로 유지한 채 오류 안내와 `다시 시도`를 표시한다. 이미 데이터가 로드된 뒤의 백그라운드 재조회 실패나 성공으로는 미저장 통합 초안을 덮어쓰거나 화면을 언마운트하지 않는다.
> - **캐시 무효화와 쓰기 잠금**: `config.update` 성공 뒤 `config` 쿼리를 무효화해 사이드바 사이트 이름을 함께 갱신하고, `schema.update` 성공 뒤 `schema` 쿼리를 무효화해 사이드바 컬렉션 목록까지 함께 갱신한다. 모든 서버 쓰기(`config.update` · `schema.update` · `session.delete`)는 세션 단위 쓰기 잠금(`useScopedWriteLock`)으로 진행 중 중복 클릭과 `되돌리기`·다른 변경을 막고, 세션이 바뀐 뒤 늦게 도착한 응답으로는 캐시 갱신이나 토스트를 실행하지 않는다.
> - **개인 설정 경계 (`localStorage`)**: `화면 모드`(`monti.admin.screenMode`)와 `화면 언어`(`monti.admin.language`)는 서버 API를 호출하지 않고 브라우저 `localStorage`에만 저장한다. 화면 모드 전환은 사이드바 하단 임시 컨트롤에서 `설정 > 관리자`로 옮긴다.
> - **시각 · 촉감 검증**: 여백·크기·색·모션 감각은 이 문서에 적지 않고 [`docs/refactor/admin.md`](../../../refactor/admin.md) 6절의 브라우저 3단계 검수와 오너 `agentation` 리뷰에서 확인한다.

---

## 화면 구성

- **메인 영역 (`PageShell`, `width="content"`, `flushBottom`)**:
  - **폭 (`width`)**: 헤더(`PageHeader`) · 탭 줄(`Tabs`) · 본문 전체를 흰 판 왼쪽 기준선(`px-6`, `글` · `미디어` · `도구`와 같은 시작선)에서 시작하는 최대 **`880px`(`max-w-220`) 왼쪽 정렬 열**로 묶는다. 첫 탭 글자 시작선을 `설정` 제목 왼쪽 끝과 맞추고 탭 아래에 `880px` 전체 가로 구분선을 두며, `컬렉션 > 필드`에서 `FloatingPanel`(`sidePanel`)이 열리면 메인 판 남는 폭 안에서 자연스럽게 맞춰져 패널과 `8px`(`gap-2`) 간격으로 바로 붙어 선다.
  - **상단 헤더 (`PageHeader`)**: `880px` 열 안에서 왼쪽 `설정` 제목, 오른쪽 `actions`에 개발 서버 내장 탭 4종 공통으로 **항상 고정된 통합 초안 액션**(`[저장 전 변경 있음] [되돌리기] [저장(primary)]`)을 둔다(운영 서버의 개발 전용 탭에서는 `Lock` + `읽기 전용` 배지·툴팁). 플러그인 설정 탭(예: `설정 > AI`)은 해당 탭의 `PageSection` 우측 상단 `actions`에 자체 `되돌리기` · `저장`(`primary`)을 두고 헤더의 내장 저장 버튼은 숨긴다.
  - **탭 줄 (`Tabs` · `TabList`)**: `사이트` · `언어` · `컬렉션` · `관리자` 뒤에 등록된 플러그인 `settingsTabs`를 등록 순서대로 배치한다.
  - **`사이트` · `언어` · `관리자` 2단 구역 (`PageSection layout="split"`)**: `컬렉션`의 왼쪽 `168px` 레일과 같은 세로축으로 왼쪽 `168px`에 구역 제목(`사이트`, `콘텐츠 언어`, `화면`, `계정`), 오른쪽에 컨트롤·목록을 나란히 두고 구역 사이는 `880px` 전체 가로 구분선으로 나눈다(좁은 폭에서는 위아래로 접힘).
  - **컬렉션 2단 레일 (`RailLayout`)**: `컬렉션` 탭은 왼쪽 `168px` 컬렉션 레일(컬렉션 이름·필드 수/`+ 새 컬렉션`)과 오른쪽 컬렉션 상세 영역(상단 컬렉션 이름·모노 키 + `[기본 | 필드]` 전환, 아래 `기본` 보기 또는 `필드` 목록)으로 나눈다(1024px 미만에서는 위로 접힘).
  - **오른쪽 패널 (`sidePanel`)**: `컬렉션 > 필드`에서 필드 선택 · 새 필드 생성 시 `FloatingPanel`을 연다(`FieldEditPanel`은 통합 초안에 실시간 반영되므로 바닥 저장 줄이 없으며, `1024px` 미만에서 패널을 닫아도 입력이 통합 초안에 보존되어 상단 `저장`으로 이어서 저장한다. `FieldCreatePanel`은 `[취소] [필드 추가]`로 통합 초안에 추가).
  - **상태 줄 (`StatusBarScope`)**: 앱 공통 하단 상태 줄에 연결된다(`{ screen: "other" }`).

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-SET-1</code></strong> <code>[story]</code> 기본 설정 화면에서 현재 사이트 이름과 내장 탭과 등록된 플러그인 설정 탭을 순서대로 표시하고 내부 설정은 노출하지 않는다</summary>

- **전제**: `config.get`이 `{ name: "Monti 블로그", dev: true, plugins: [{ name: "internal-secret-plugin" }] }`을 돌려주는 클라이언트와 플러그인 설정 탭 `검색`(`search:index`)이 등록되어 있다
- **행동**: 설정 화면의 `사이트` 탭을 연다
- **결과**:
  - `ADM-SET-1.1` 탭 줄에 `사이트`, `언어`, `컬렉션`, `관리자`, `검색` 탭이 순서대로 표시된다
  - `ADM-SET-1.2` `사이트` 탭이 활성 상태(`aria-selected="true"`)다
  - `ADM-SET-1.3` 사이트 이름 입력칸에 `"Monti 블로그"`가 표시된다
  - `ADM-SET-1.4` 내부 설정 값(`"internal-secret-plugin"`)은 화면에 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-2</code></strong> <code>[story]</code> 개발 서버에서 사이트 이름을 수정해 헤더 우측 저장으로 저장하면 서버 설정과 화면이 갱신된다</summary>

- **전제**: 사이트 이름이 `"Monti 블로그"`인 개발 서버(`dev: true`)의 `사이트` 탭이 열려 있다
- **행동**: 사이트 이름 입력칸을 `"  Monti 저널  "`로 바꾸고 헤더 우측(`page-header-actions`)의 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-2.1` `config.update`가 앞뒤 공백이 정리된 `{ name: "Monti 저널" }`로 호출된다
  - `ADM-SET-2.2` 사이트 이름 입력칸 값이 `"Monti 저널"`로 유지된다
  - `ADM-SET-2.3` 헤더 우측 `저장`(`primary`) 버튼이 다시 비활성화된다
  - `ADM-SET-2.4` 설정 저장 완료 토스트가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-3</code></strong> <code>[story]</code> 사이트 이름을 수정한 뒤 되돌리기를 누르면 저장된 이름으로 복원된다</summary>

- **전제**: 사이트 이름이 `"Monti 블로그"`인 개발 서버(`dev: true`)의 `사이트` 탭에서 입력칸 값을 `"임시 이름"`으로 바꾼 상태다
- **행동**: `되돌리기` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-3.1` `config.update`가 호출되지 않는다
  - `ADM-SET-3.2` 사이트 이름 입력칸이 `"Monti 블로그"`로 돌아간다

</details>

<details>
<summary><strong><code>ADM-SET-4</code></strong> <code>[story]</code> 운영 서버에서는 사이트 이름이 읽기 전용으로 표시되고 수정 컨트롤이 나타나지 않는다</summary>

- **전제**: 사이트 이름이 `"Monti 블로그"`인 운영 서버(`dev: false`) 클라이언트가 준비되어 있다
- **행동**: 설정 화면의 `사이트` 탭을 연다
- **결과**:
  - `ADM-SET-4.1` 사이트 이름 `"Monti 블로그"`와 헤더 우측(`page-header-actions`)의 `읽기 전용` 배지가 화면에 표시되고, 하단 `"개발 서버에서만 수정할 수 있어요."` 문장은 표시되지 않는다
  - `ADM-SET-4.2` 사이트 이름 입력칸과 `저장` 버튼이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-5</code></strong> <code>[story]</code> 언어 탭에서 콘텐츠 언어 목록과 원문 라벨을 보여 주고 이름 검색으로 새 언어를 초안에 추가해 상단 저장으로 저장한다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`이고 컬렉션 정의가 들어 있는 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 목록 아래의 `언어 추가` 버튼을 열어 언어 검색칸에 `"일본"`을 입력하고 검색 결과에서 `일본어` (`ja`) 항목을 선택한 뒤, 상단 헤더 우측(`page-header-actions`)의 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-5.1` 첫 번째 언어(`ko`)에 `원문` 라벨이 표시되고, `ja`를 선택한 직후(저장 전)에는 `schema.update`가 호출되지 않으며 목록에 `ja`가 초안으로 먼저 반영된다
  - `ADM-SET-5.2` 상단 `저장` 클릭 시 `schema.update`가 `collections` 없이 `locales: ["ko", "en", "ja"]`와 기준 `expected: { locales: ["ko", "en"] }`만 담아 호출된다
  - `ADM-SET-5.3` 목록에 `ja` 언어가 유지된다
  - `ADM-SET-5.4` 설정 저장 완료 토스트가 표시된다
  - `ADM-SET-5.5` 저장 뒤 스키마의 기존 `collections`가 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-105</code></strong> <code>[story]</code> 개발 서버의 언어 탭에서 지역 변형 언어와 직접 입력 정규화 코드를 초안에 추가해 한 번에 저장한다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: `언어 추가`를 열어 `"브라질"`을 검색해 지역 변형 `pt-BR`을 선택한 뒤, 다시 `언어 추가`의 `직접 코드 입력`에서 `"  zh-hant-tw  "`를 입력해 초안에 추가하고 상단 헤더 우측의 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-105.1` 두 언어를 추가하는 동안에는 `schema.update`가 호출되지 않고 목록에 `pt-BR`과 정규화된 `zh-Hant-TW`가 모두 표시된다
  - `ADM-SET-105.2` 상단 `저장` 클릭 시 `schema.update`가 `locales: ["ko", "en", "pt-BR", "zh-Hant-TW"]`와 기준 `expected: { locales: ["ko", "en"] }`로 1회 호출된다

</details>

<details>
<summary><strong><code>ADM-SET-6</code></strong> <code>[story]</code> 개발 서버의 언어 탭에서 보조 언어 순서를 옮겨 상단 저장으로 저장하고 첫 번째 원문 언어 자리는 고정한다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en", "ja"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 세 번째 언어(`ja`)의 `…` 메뉴에서 `위로`를 클릭한 뒤 상단 헤더 우측의 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-6.1` 상단 `저장` 클릭 시 `schema.update`가 `collections` 없이 `locales: ["ko", "ja", "en"]`과 기준 `expected: { locales: ["ko", "en", "ja"] }`만 담아 호출된다
  - `ADM-SET-6.2` 목록에서 `ja`가 `en`보다 앞에 표시되고 `ko`가 첫 번째(`원문`)를 유지한다

</details>

<details>
<summary><strong><code>ADM-SET-7</code></strong> <code>[story]</code> 개발 서버의 언어 탭에서 원문으로 정한 뒤 상단 저장 확인 대화창에서 승인하면 첫 번째 언어로 반영된다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 두 번째 언어(`en`)의 `…` 메뉴에서 `원문으로 정하기`를 눌러 초안에 반영한 뒤, 상단 헤더 우측의 `저장` 버튼을 누르고 통합 확인 대화창에서 승인한다
- **결과**:
  - `ADM-SET-7.1` 상단 `저장` 클릭 시 새 글 기본 언어 변경 안내가 담긴 확인 대화창이 표시되고 승인 전에는 `schema.update`가 호출되지 않는다
  - `ADM-SET-7.2` 승인하면 `schema.update`가 `collections` 없이 `locales: ["en", "ko"]`와 기준 `expected: { locales: ["ko", "en"] }`만 담아 호출된다
  - `ADM-SET-7.3` `en`이 첫 번째 언어(`원문`)로 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-34</code></strong> <code>[story]</code> 개발 서버의 언어 탭에서 원문으로 정한 뒤 상단 저장 확인 대화창에서 취소하면 서버에 반영되지 않고 되돌리기로 복원할 수 있다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 두 번째 언어(`en`)의 `…` 메뉴에서 `원문으로 정하기`를 누르고 상단 `저장`을 눌렀다가 확인 대화창에서 `취소`를 클릭한 뒤, 상단 `되돌리기`를 클릭한다
- **결과**:
  - `ADM-SET-34.1` `schema.update`가 호출되지 않는다
  - `ADM-SET-34.2` `되돌리기` 뒤 `ko`가 첫 번째 언어(`원문`)로 복원된다

</details>

<details>
<summary><strong><code>ADM-SET-8</code></strong> <code>[story]</code> 개발 서버의 언어 탭에서 언어를 뺀 뒤 상단 저장 확인 대화창에서 취소하면 서버에 반영되지 않고 되돌리기로 복원할 수 있다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 두 번째 언어(`en`)의 `…` 메뉴에서 빼기를 누르고 상단 `저장`을 눌렀다가 확인 대화창에서 `취소`를 클릭한 뒤, 상단 `되돌리기`를 클릭한다
- **결과**:
  - `ADM-SET-8.1` `schema.update`가 호출되지 않는다
  - `ADM-SET-8.2` `되돌리기` 뒤 목록에 `ko`와 `en`이 그대로 복원된다

</details>

<details>
<summary><strong><code>ADM-SET-9</code></strong> <code>[story]</code> 개발 서버의 언어 탭에서 언어를 뺀 뒤 상단 저장 확인 대화창에서 승인하면 해당 언어가 제외된다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 두 번째 언어(`en`)의 `…` 메뉴에서 빼기를 누른 뒤 상단 `저장`을 누르고 확인 대화창에서 승인한다
- **결과**:
  - `ADM-SET-9.1` `schema.update`가 `collections` 없이 `locales: ["ko"]`와 기준 `expected: { locales: ["ko", "en"] }`만 담아 호출된다
  - `ADM-SET-9.2` 목록에서 `en`이 사라지고 `ko`만 남는다

</details>

<details>
<summary><strong><code>ADM-SET-10</code></strong> <code>[story]</code> 운영 서버의 언어 탭에서는 언어 목록이 읽기 전용으로 표시되고 편집 메뉴가 나타나지 않는다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 운영 서버(`dev: false`) 클라이언트가 준비되어 있다
- **행동**: 설정 화면의 `언어` 탭을 연다
- **결과**:
  - `ADM-SET-10.1` `ko`(원문 라벨 포함)와 `en`과 헤더 우측(`page-header-actions`)의 `읽기 전용` 배지가 화면에 표시되고, 하단 `"개발 서버에서만 수정할 수 있어요."` 문장은 표시되지 않는다
  - `ADM-SET-10.2` `언어 추가` 버튼과 행의 `…` 편집 메뉴가 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-11</code></strong> <code>[story]</code> 운영 서버의 컬렉션 필드 보기에서는 8종 필드와 조건부 하위 필드가 읽기 전용으로 표시되고 편집 컨트롤이 나타나지 않는다</summary>

- **전제**: 운영 서버(`dev: false`) 스키마에 설명과 본문이 있는 컬렉션(`posts`, `text`·`number`·`boolean`·`date`·`select`·`media`·`relation`·`conditional` 8종 필드와 조건부 분기 하위 필드·빈 분기 포함)이 정의되어 있다
- **행동**: 설정 화면의 `컬렉션` 탭에서 `posts`의 `필드` 보기를 열어 조건부 필드를 펼치고 필드를 클릭해 상세 패널을 확인한다
- **결과**:
  - `ADM-SET-11.1` `posts` 필드 목록에 8종 필드의 이름·필수·종류가 표시되고 헤더 우측(`page-header-actions`)에 `읽기 전용` 배지가 표시된다
  - `ADM-SET-11.2` 조건부 필드는 처음 접혀 있다가 펼치면 분기별 하위 필드와 빈 분기 안내(`비어 있음`)가 표시된다
  - `ADM-SET-11.3` 필드를 클릭하면 오른쪽 상세 패널에 읽기 전용 정보(필수·세부 옵션·분기 요약·키·종류·대상·여러 개)가 표시되고 수정 입력칸과 저장 버튼이 없다
  - `ADM-SET-11.4` 새 컬렉션 `+`, 필드 추가, 순서 변경, 삭제 컨트롤과 하단 `"개발 서버에서만 수정할 수 있어요."` 문장이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-77</code></strong> <code>[story]</code> 운영 서버의 컬렉션 기본 보기는 읽기 전용으로 표시되고 수정·삭제 컨트롤이 나타나지 않는다</summary>

- **전제**: 운영 서버(`dev: false`) 스키마에 본문이 있는 `posts`(설명 `"블로그"`) 컬렉션이 정의되어 있다
- **행동**: `posts`의 `기본` 보기를 연다
- **결과**:
  - `ADM-SET-77.1` 이름·키·설명·본문 사용 여부와 헤더 우측(`page-header-actions`)의 `읽기 전용` 배지가 화면에 표시되고, 하단 `"개발 서버에서만 수정할 수 있어요."` 문장은 표시되지 않는다
  - `ADM-SET-77.2` 이름 입력칸과 `저장` 버튼과 컬렉션 삭제 버튼이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-90</code></strong> <code>[story]</code> 운영 서버의 컬렉션 필드 보기에서 다른 컬렉션을 선택하면 필드 보기를 유지한 채 해당 컬렉션의 필드가 읽기 전용으로 표시된다</summary>

- **전제**: 운영 서버(`dev: false`) 스키마에 `posts`와 본문이 없는 `tags` 컬렉션이 정의되어 있고 `posts`의 `필드` 보기(`view: "fields"`)가 열려 있다
- **행동**: 컬렉션 막대의 `tags`를 클릭한다
- **결과**:
  - `ADM-SET-90.1` `view: "fields"`가 유지되어 `tags`의 필드 목록이 표시된다
  - `ADM-SET-90.2` 필드 추가와 편집 컨트롤이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-106</code></strong> <code>[story]</code> 컬렉션에 진입하면 기본 보기가 먼저 열리고 필드 보기에서 대표 제목 필드에 글 제목 연결 표시가 나타난다</summary>

- **전제**: `posts`(최상위 텍스트 필드 `summary`가 맨 앞에 있고, 조건부 필드 `hero`[분기 `영상`의 하위 텍스트 필드 `caption`] 뒤에 최상위 텍스트 필드 `title`이 있는 스키마)가 있는 개발 서버(`dev: true`)의 `컬렉션` 탭이다
- **행동**: 보기 쿼리 없이 `posts` 컬렉션을 열어 확인한 뒤 `필드` 보기로 전환해 `hero`를 펼친다
- **결과**:
  - `ADM-SET-106.1` 처음 진입하면 `기본` 보기가 선택되어 컬렉션 이름·설명·본문 설정이 표시된다
  - `ADM-SET-106.2` `필드` 보기로 전환하면 편집기 대표 제목 규칙(`title` → `name` → 첫 최상위 `text`)에 따라 실제 대표 필드인 `title` 행에 `글 제목` 표시가 나타난다
  - `ADM-SET-106.3` 앞에 놓인 텍스트 필드 `summary`와 조건부 하위 텍스트 필드 `caption` 행에는 `글 제목` 표시가 나타나지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-45</code></strong> <code>[story]</code> 개발 서버에서 새 컬렉션을 초안에 만들고 상단 저장으로 저장하면 컬렉션 목록에 추가되고 해당 컬렉션이 열린다</summary>

- **전제**: 콘텐츠 언어 `["ko", "en"]`과 기존 컬렉션(`posts`)이 있는 개발 서버(`dev: true`)의 `컬렉션` 탭이 열려 있다
- **행동**: 컬렉션 레일의 `+ 새 컬렉션`을 눌러 이름 `"공지"`, 키 `"notices"`, 설명 `"안내 글"`, 본문 사용을 설정하고 `만들기`를 눌러 초안에 추가한 뒤, 상단 헤더 우측의 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-45.1` 상단 `저장` 클릭 시 `schema.update`가 `locales` 없이 새 컬렉션 `notices`가 포함된 `collections`와 기준 `expected.collections`만 담아 호출된다
  - `ADM-SET-45.2` 컬렉션 레일에 `공지`가 추가되고 활성 컬렉션이 `notices`로 전환된다
  - `ADM-SET-45.3` 설정 저장 완료 토스트가 표시된다
  - `ADM-SET-45.4` 저장 뒤 스키마의 기존 `locales`가 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-46</code></strong> <code>[story]</code> 개발 서버의 컬렉션 기본 보기에서 이름과 설명을 고쳐 헤더 우측 저장으로 저장하면 반영되고 키는 고정된다</summary>

- **전제**: 컬렉션 `posts`(이름 `"글"`, 설명 `"블로그"`, 본문 켜짐)가 있는 개발 서버(`dev: true`)의 `컬렉션` 탭에서 `기본` 보기가 열려 있다
- **행동**: 이름을 `"아티클"`, 설명을 `"기술 글"`로 바꾸고 헤더 우측(`page-header-actions`)의 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-46.1` 컬렉션 키(`posts`)는 읽기 전용으로 표시되고 수정 입력칸이 없다
  - `ADM-SET-46.2` `schema.update`가 `locales` 없이 `posts`의 `label: "아티클"`, `description: "기술 글"`, `body: true`와 기준 `expected.collections`를 담아 호출된다
  - `ADM-SET-46.3` 컬렉션 막대의 이름이 `아티클`로 바뀌고 헤더 우측 `저장`(`primary`) 버튼이 비활성화된다

</details>

<details>
<summary><strong><code>ADM-SET-47</code></strong> <code>[story]</code> 개발 서버의 컬렉션 기본 보기에서 변경 내용을 되돌리면 저장된 값으로 돌아간다</summary>

- **전제**: 컬렉션 `posts`(이름 `"글"`)가 있는 개발 서버(`dev: true`)의 `기본` 보기에서 이름을 `"임시 이름"`으로 바꾼 상태다
- **행동**: `되돌리기` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-47.1` `schema.update`가 호출되지 않는다
  - `ADM-SET-47.2` 이름 입력칸이 `"글"`로 돌아간다

</details>

<details>
<summary><strong><code>ADM-SET-48</code></strong> <code>[story]</code> 컬렉션의 본문 사용을 끌 때 확인 대화창에서 취소하면 본문 설정이 유지된다</summary>

- **전제**: 본문이 켜진(`body: true`) 컬렉션 `posts`의 `기본` 보기가 개발 서버(`dev: true`)에서 열려 있다
- **행동**: `본문 사용` 스위치를 끄고 `저장`을 누른 뒤 확인 대화창에서 `취소`를 클릭한다
- **결과**:
  - `ADM-SET-48.1` 본문 삭제 경고 확인 대화창이 표시된다
  - `ADM-SET-48.2` `schema.update`가 호출되지 않는다
  - `ADM-SET-48.3` 스키마의 `posts.body`가 `true`로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-49</code></strong> <code>[story]</code> 컬렉션의 본문 사용을 끌 때 확인 대화창에서 승인하면 본문이 꺼진다</summary>

- **전제**: 본문이 켜진(`body: true`) 컬렉션 `posts`의 `기본` 보기가 개발 서버(`dev: true`)에서 열려 있다
- **행동**: `본문 사용` 스위치를 끄고 `저장`을 누른 뒤 확인 대화창에서 승인한다
- **결과**:
  - `ADM-SET-49.1` `schema.update`가 `locales` 없이 `posts.body`가 꺼진 `collections`와 기준 `expected.collections`를 담아 호출된다
  - `ADM-SET-49.2` 저장 후 `본문 사용` 스위치가 꺼진 상태로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-50</code></strong> <code>[story]</code> 다른 컬렉션에서 쓰지 않는 컬렉션은 자기참조 관계가 있어도 초안 삭제 뒤 저장 확인 창에서 취소하면 서버에 반영되지 않고 되돌리기로 복원할 수 있다</summary>

- **전제**: 다른 컬렉션의 관계 필드가 가리키지 않고 자기 자신을 가리키는 관계 필드(`parent -> tags`)만 있는 `tags` 컬렉션의 `기본` 보기가 개발 서버(`dev: true`)에서 열려 있다
- **행동**: 컬렉션 삭제 버튼을 눌러 초안에서 제외한 뒤 상단 `저장`을 눌러 확인 대화창에서 `취소`를 클릭하고, 상단 `되돌리기`를 클릭한다
- **결과**:
  - `ADM-SET-50.1` `schema.update`가 호출되지 않는다
  - `ADM-SET-50.2` `되돌리기` 뒤 컬렉션 레일에 `tags`가 그대로 복원된다

</details>

<details>
<summary><strong><code>ADM-SET-51</code></strong> <code>[story]</code> 다른 컬렉션에서 쓰지 않는 컬렉션은 자기참조 관계가 있어도 초안 삭제 뒤 상단 저장 확인 대화창에서 승인하면 스키마에서 제거된다</summary>

- **전제**: `posts`와 외부 참조 없이 자기참조 관계(`parent -> tags`)만 있는 `tags` 컬렉션이 있는 개발 서버(`dev: true`)에서 `tags`의 `기본` 보기가 열려 있다
- **행동**: 컬렉션 삭제 버튼을 눌러 초안에서 제외한 뒤 상단 `저장`을 누르고 확인 대화창에서 승인한다
- **결과**:
  - `ADM-SET-51.1` `schema.update`가 `locales` 없이 `tags`가 제외된 `collections`와 기준 `expected.collections`를 담아 호출된다
  - `ADM-SET-51.2` 컬렉션 레일에서 `tags`가 사라지고 남은 컬렉션(`posts`)으로 전환된다

</details>

<details>
<summary><strong><code>ADM-SET-52</code></strong> <code>[story]</code> 개발 서버에서 새 필드를 초안에 추가하고 상단 저장으로 저장하면 종류별 옵션과 설명이 반영되고 목록과 상세 패널에 나타난다</summary>

- **전제**: 컬렉션 `posts`와 `authors`가 있는 개발 서버(`dev: true`)의 `컬렉션` 탭 `필드` 보기가 열려 있다
- **행동**: `필드 추가`를 눌러 종류 `선택`, 이름 `"카테고리"`, 키 `"category"`, 설명 `"글 분류"`, 선택지 `"공지"`·`"소식"`, 필수 켜기, `여러 개` 켜기를 입력하고 새 필드 패널의 `필드 추가`를 눌러 초안에 추가한 뒤, 상단 헤더 우측의 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-52.1` 상단 `저장` 클릭 시 `schema.update`가 `locales` 없이 `posts.fields.category`에 `{ type: "select", label: "카테고리", description: "글 분류", required: true, many: true, options: ["공지", "소식"] }`이 담긴 `collections`와 기준 `expected.collections`로 호출된다
  - `ADM-SET-52.2` 필드 목록에 `카테고리`(`필수` · `선택`)가 추가되고 오른쪽 패널에 새 필드가 열린다

</details>

<details>
<summary><strong><code>ADM-SET-53</code></strong> <code>[story]</code> 개발 서버에서 기존 선택 필드를 수정해 상단 저장으로 저장하면 반영되고 고정 속성은 패널 상단에 읽기 전용으로 유지된다</summary>

- **전제**: `posts`에 `select` 필드(`kind`, `options: ["공지", "소식", "후기"]`)가 있는 개발 서버(`dev: true`)의 `컬렉션` 탭이 열려 있다
- **행동**: `kind`를 열어 이름 `"구분"`, 설명 `"말머리"`, 필수 켜기로 바꾸고 선택지 `"후기"`를 뺀 뒤 새 선택지 `"안내"`를 입력(추가 버튼을 누르지 않은 상태)하고 상단 헤더 우측의 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-53.1` 오른쪽 패널 상단에 `키`, `종류`, `여러 개`가 읽기 전용으로 표시되고 수정 컨트롤 및 패널 하단 중복 저장 버튼이 없다
  - `ADM-SET-53.2` 선택지 빼기에 별도 확인 대화창 없이 `schema.update`가 `locales` 없이 `kind`의 `label: "구분"`, `description: "말머리"`, `required: true`, `options: ["공지", "소식", "안내"]`와 기준 `expected.collections`로 호출된다
  - `ADM-SET-53.3` 필드 목록에서 이름이 `구분`으로 바뀌고 `필수`가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-54</code></strong> <code>[story]</code> 개발 서버에서 텍스트 필드의 최대 글자를 줄여 상단 저장으로 저장하면 확인 대화창 없이 바로 저장된다</summary>

- **전제**: `posts`에 `text` 필드(`title`, `max: 80`)가 있는 개발 서버(`dev: true`)의 `컬렉션` 탭이 열려 있다
- **행동**: `title`을 열어 `최대 글자`를 `40`으로 바꾸고 상단 헤더 우측의 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-54.1` 확인 대화창 없이 `schema.update`가 `locales` 없이 `title.max: 40`과 기준 `expected.collections`로 호출된다
  - `ADM-SET-54.2` 저장 후 `최대 글자` 입력칸이 `40`으로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-78</code></strong> <code>[story]</code> 개발 서버에서 기존 관계 필드를 열면 대상 컬렉션과 여러 개 속성이 패널 상단에 읽기 전용으로 고정된다</summary>

- **전제**: `posts`에 `relation` 필드(`author`, `to: "authors"`, `many: false`)가 있는 개발 서버(`dev: true`)의 `컬렉션` 탭이 열려 있다
- **행동**: `author` 필드를 클릭해 오른쪽 상세 패널을 연다
- **결과**:
  - `ADM-SET-78.1` 패널 상단에 `대상`(`authors` 라벨)과 `여러 개`가 읽기 전용으로 표시된다
  - `ADM-SET-78.2` 대상 컬렉션 선택 드롭다운과 `여러 개` 스위치가 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-55</code></strong> <code>[story]</code> 개발 서버에서 조건부 필드를 행 앞 화살표로 펼쳐 분기 아래 하위 필드를 추가해 저장하면 조건부 종류는 선택할 수 없고 새 하위 필드가 저장된다</summary>

- **전제**: `posts`에 조건부 필드(`hero`, 분기 `영상` · `그림`)가 있는 개발 서버(`dev: true`)의 `컬렉션` 탭 `필드` 보기가 열려 있다
- **행동**: 처음 접혀 있는 `hero`의 행 맨 앞 펼침 화살표를 눌러 `영상일 때` 옆 `하위 필드 추가`를 클릭해 종류 목록을 확인한 뒤, 종류 `텍스트`, 이름 `"자막"`, 키 `"caption"`을 입력해 `하위 필드 추가`로 초안에 넣고 상단 헤더 우측의 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-55.1` 처음에는 `hero`의 하위 필드가 접혀 있고 행 앞 펼침 화살표로 펼친 뒤에야 분기별 하위 필드가 표시된다
  - `ADM-SET-55.2` 하위 필드 종류 선택 목록에 `조건부`가 포함되지 않는다
  - `ADM-SET-55.3` `schema.update`가 `locales` 없이 `hero.options.영상.fields.caption`이 추가된 `collections`와 기준 `expected.collections`로 호출된다
  - `ADM-SET-55.4` 목록의 `영상일 때` 아래에 `자막`이 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-56</code></strong> <code>[story]</code> 개발 서버에서 조건부 필드 패널에서 분기 순서를 바꾸고 새 분기를 추가해 상단 저장으로 저장하면 재조회 뒤에도 순서와 하위 필드가 유지된다</summary>

- **전제**: `posts`에 조건부 필드(`hero`, 분기 `영상`[하위 필드 `url`] · `그림`[하위 필드 `file`])가 있는 개발 서버(`dev: true`)의 `컬렉션` 탭이 열려 있다
- **행동**: `hero`를 열어 분기 순서를 `그림`이 먼저 오게 바꾸고 새 분기 입력칸에 `"인용"`을 입력(추가 버튼을 누르지 않은 상태)한 뒤 상단 헤더 우측의 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-56.1` `schema.update`가 `locales` 없이 `hero.options`의 분기 키 순서가 `["그림", "영상", "인용"]`이고 `영상`의 `url`과 `그림`의 `file` 하위 필드가 보존된 `collections`와 편집 시작 시점의 `expected.collections`로 호출된다
  - `ADM-SET-56.2` `schema.get` 재조회 뒤에도 왼쪽 목록의 조건부 분기가 `그림일 때`, `영상일 때`, `인용일 때` 순서로 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-57</code></strong> <code>[story]</code> 조건부 필드 패널에서 분기를 빼고 상단 저장할 때 확인 대화창에서 취소하면 서버에 반영되지 않고 되돌리기로 분기가 유지된다</summary>

- **전제**: `posts`에 조건부 필드(`hero`, 분기 `영상`[하위 필드 `url`] · `그림`)가 있는 개발 서버(`dev: true`)의 `컬렉션` 탭이 열려 있다
- **행동**: `hero` 패널에서 `영상` 분기를 빼고 상단 `저장`을 누른 뒤 확인 대화창에서 `취소`를 클릭하고, 상단 `되돌리기`를 클릭한다
- **결과**:
  - `ADM-SET-57.1` 분기 및 하위 필드 삭제 확인 대화창이 표시된다
  - `ADM-SET-57.2` `schema.update`가 호출되지 않는다
  - `ADM-SET-57.3` `되돌리기` 뒤 왼쪽 목록에 `영상일 때` 분기와 `url`이 그대로 남는다

</details>

<details>
<summary><strong><code>ADM-SET-58</code></strong> <code>[story]</code> 조건부 필드 패널에서 분기를 빼고 상단 저장 확인 대화창에서 승인하면 해당 분기와 하위 필드가 삭제된다</summary>

- **전제**: `posts`에 조건부 필드(`hero`, 분기 `영상`[하위 필드 `url`] · `그림`)가 있는 개발 서버(`dev: true`)의 `컬렉션` 탭이 열려 있다
- **행동**: `hero` 패널에서 `영상` 분기를 빼고 상단 `저장`을 누른 뒤 확인 대화창에서 승인한다
- **결과**:
  - `ADM-SET-58.1` `schema.update`가 `locales` 없이 `hero.options`에서 `영상`이 제외된 `collections`와 편집 시작 시점의 `expected.collections`로 호출된다
  - `ADM-SET-58.2` 왼쪽 목록에서 `영상일 때` 분기와 `url` 하위 필드가 사라진다

</details>

<details>
<summary><strong><code>ADM-SET-59</code></strong> <code>[story]</code> 개발 서버에서 최상위 필드 순서를 옮겨 상단 저장으로 저장하면 스키마 재조회 뒤에도 새 순서가 유지된다</summary>

- **전제**: `posts`에 최상위 필드 `title`, `kind`, `hero`가 순서대로 있는 개발 서버(`dev: true`)의 `컬렉션` 탭이 열려 있다
- **행동**: `kind`의 `…` 메뉴에서 `위로`를 클릭해 초안 순서를 바꾼 뒤 상단 헤더 우측의 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-59.1` 상단 `저장` 클릭 시 `schema.update`가 `locales` 없이 `posts.fields` 키 순서 `["kind", "title", "hero"]`와 기준 `expected.collections`로 호출된다
  - `ADM-SET-59.2` `schema.get` 재조회 뒤에도 목록에서 `kind`가 `title`보다 앞에 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-79</code></strong> <code>[story]</code> 개발 서버에서 조건부 하위 필드 순서를 옮겨 상단 저장으로 저장하면 스키마 재조회 뒤에도 새 순서가 유지된다</summary>

- **전제**: `posts`의 조건부 필드 `hero`의 `영상` 분기에 하위 필드 `url`, `source`가 순서대로 있고 `hero`가 펼쳐진 개발 서버(`dev: true`)의 `컬렉션` 탭이 열려 있다
- **행동**: `source`의 `…` 메뉴에서 `위로`를 클릭해 초안 순서를 바꾼 뒤 상단 헤더 우측의 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-79.1` 상단 `저장` 클릭 시 `schema.update`가 `locales` 없이 `hero.options.영상.fields` 키 순서 `["source", "url"]`과 기준 `expected.collections`로 호출된다
  - `ADM-SET-79.2` `schema.get` 재조회 뒤에도 `영상일 때` 아래에서 `source`가 `url`보다 앞에 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-60</code></strong> <code>[story]</code> 개발 서버에서 필드를 삭제한 뒤 상단 저장 확인 대화창에서 취소하면 서버에 반영되지 않고 되돌리기로 필드가 유지된다</summary>

- **전제**: `posts`에 `kind` 필드가 있는 개발 서버(`dev: true`)의 `컬렉션` 탭이 열려 있다
- **행동**: `kind`의 `…` 메뉴에서 `삭제`를 눌러 초안에서 제외한 뒤 상단 `저장`을 누르고 확인 대화창에서 `취소`를 클릭한 다음, 상단 `되돌리기`를 클릭한다
- **결과**:
  - `ADM-SET-60.1` `schema.update`가 호출되지 않는다
  - `ADM-SET-60.2` `되돌리기` 뒤 목록에 `kind`가 그대로 남아 있다

</details>

<details>
<summary><strong><code>ADM-SET-61</code></strong> <code>[story]</code> 개발 서버에서 필드를 삭제해 상단 저장 확인 대화창에서 승인하면 해당 필드가 제거되고 패널이 닫힌 채 필드 보기를 유지한다</summary>

- **전제**: `posts`에 `kind` 필드가 열려 있는 개발 서버(`dev: true`)의 `컬렉션` 탭이다
- **행동**: `kind` 패널 헤더의 `…` 메뉴에서 `삭제`를 눌러 초안에서 제외한 뒤 상단 `저장`을 누르고 확인 대화창에서 승인한다
- **결과**:
  - `ADM-SET-61.1` `schema.update`가 `locales` 없이 `posts.fields`에서 `kind`가 제거된 `collections`와 기준 `expected.collections`로 호출된다
  - `ADM-SET-61.2` 목록에서 `kind`가 사라지고 오른쪽 패널이 닫힌 뒤 `기본` 보기로 튀지 않고 `필드` 보기(`view: "fields"`)가 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-62</code></strong> <code>[story]</code> 컬렉션 기본 보기의 삭제 구역에 표시된 최상위 및 조건부 하위 외부 참조 링크를 누르면 각 관계 필드 패널이 열린다</summary>

- **전제**: `posts`의 최상위 관계 필드 `author`와 `pages`의 조건부 필드 `blocks`(분기 `card` 하위 관계 필드 `writer`)가 `authors`를 가리키는 개발 서버(`dev: true`) 스키마에서 `authors`의 `기본` 보기가 열려 있다
- **행동**: `컬렉션 삭제` 구역의 최상위 참조 링크 `글 › 작성자`를 클릭해 확인한 뒤 `authors`의 `기본` 보기로 돌아와 조건부 하위 참조 링크 `페이지 › 작성자`를 클릭한다
- **결과**:
  - `ADM-SET-62.1` `글 › 작성자` 클릭 시 활성 컬렉션이 `posts`의 `필드` 보기로 바뀌고 `author` 필드의 오른쪽 상세 패널이 열린다
  - `ADM-SET-62.2` `페이지 › 작성자` 클릭 시 활성 컬렉션이 `pages`의 `필드` 보기로 바뀌고 `blocks` 조건부 분기가 펼쳐진 채 `writer` 하위 필드의 오른쪽 상세 패널이 열린다

</details>

<details>
<summary><strong><code>ADM-SET-110</code></strong> <code>[story]</code> 새 컬렉션과 새 필드 폼에서 이름을 입력하면 키가 자동 제안되고 직접 수정한 키는 덮어쓰지 않으며 규칙 위반 키는 저장을 거절한다</summary>

- **전제**: 컬렉션 `posts`(필드 `title` 포함)가 있는 개발 서버(`dev: true`)의 `컬렉션` 탭이다
- **행동**: ① 새 컬렉션 폼에서 이름에 `"Blog Post"`를 입력해 자동 제안된 키를 확인하고, 이름을 `"Admin"`으로 바꿔 예약어 제안 키로 제출해 거절을 확인한 뒤, 키를 `"custom_posts"`로 직접 수정하고 이름을 `"Edited Collection"`으로 바꾼 다음 `취소`(이탈 확인 시 `나가기`)로 초안을 버리고 `posts`로 돌아온다. ② 이어서 `posts`의 `필드` 보기로 전환해 `새 필드` 패널을 열고 이름에 `"Author Name"`을 입력해 자동 제안된 키를 확인하고, 이름을 `"Body"`로 바꿔 예약어 제안 키로 제출해 거절을 확인한 뒤, 키를 `"custom_writer"`로 직접 수정하고 이름을 `"Edited Label"`로 바꾼다
- **결과**:
  - `ADM-SET-110.1` 새 컬렉션 폼에서 `"Blog Post"` 입력 시 키가 `"blog_post"`로 채워지고, 예약어 `"admin"` 제안 제출은 `schema.update` 없이 거절되며, 직접 수정한 `"custom_posts"`는 이름 변경 뒤에도 유지된다
  - `ADM-SET-110.2` 새 필드 패널에서 `"Author Name"` 입력 시 키가 `"author_name"`으로 채워지고, 예약어 `"body"` 제안 제출은 `schema.update` 없이 거절되며, 직접 수정한 `"custom_writer"`는 이름 변경 뒤에도 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-111</code></strong> <code>[story]</code> 사이트와 언어와 컬렉션을 한 세션에서 함께 수정하면 내장 탭과 플러그인 탭을 오가도 초안이 유지되고 한 번의 저장과 되돌리기로 동작한다</summary>

- **전제**: 사이트 이름이 `"Monti 블로그"`, 언어가 `["ko", "en"]`, 컬렉션 `posts`(이름 `"글"`, 필드 `title` 포함)가 있고 플러그인 설정 탭(`search:index`)이 등록된 개발 서버(`dev: true`) 설정 화면이다
- **행동**: ① `사이트` 탭에서 이름을 `"Monti 저널"`로 고치고 `언어` → `컬렉션` → `관리자` → 플러그인 탭(`검색`) → `사이트` 탭 순으로 이동하며 상단 헤더 우측의 `되돌리기` · `저장` 버튼 표시와 초안 유지를 확인한다. ② `언어` 탭에서 `ja`를 추가하고, `컬렉션` 탭에서 `posts` 이름을 `"아티클"`로 고친 뒤 상단 `되돌리기`를 눌러 3개 탭의 원복을 확인한다. ③ 다시 3개 탭(`사이트` `"Monti 저널"`, `언어` `ja` 추가, `컬렉션` `posts` 이름 `"아티클"`)을 수정하고 상단 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-111.1` 내장 탭 4종(`사이트` · `언어` · `컬렉션` · `관리자`)에서는 상단 헤더 우측의 `되돌리기` · `저장` 버튼이 사라지지 않고, 플러그인 탭에서는 헤더 내장 액션이 숨겨지며, 내장 탭으로 돌아와도 이탈 확인 창 없이 수정한 초안이 유지된다
  - `ADM-SET-111.2` `되돌리기` 클릭 시 서버 호출 없이 `사이트` · `언어` · `컬렉션` 초안이 모두 원래 저장값으로 복원된다
  - `ADM-SET-111.3` 상단 `저장` 클릭 시 `schema.update`가 `locales: ["ko", "en", "ja"]`와 수정된 `collections`(`posts.label: "아티클"`) 및 기준 `expected: { locales, collections }`를 담아 1회 호출되고, 이어서 `config.update({ name: "Monti 저널" })`가 1회 호출된다

</details>

<details>
<summary><strong><code>ADM-SET-112</code></strong> <code>[story]</code> 미저장 새 초안 항목의 삭제는 확인 창 없이 저장되고 저장된 항목 여러 개를 지우면 상단 저장 시 단일 통합 확인 대화창이 열린다</summary>

- **전제**: 언어가 `["ko", "en"]`, 컬렉션 `posts`(조건부 필드 `hero`, 분기 `영상`[하위 필드 `url`] · `그림`)가 있는 개발 서버(`dev: true`) 설정 화면이다
- **행동**: ① `언어` 탭에서 새 언어 `ja`를 초안에 추가한 뒤 저장 전에 다시 `ja`를 빼고, `컬렉션` 탭에서 새 필드 `temp`를 초안에 추가한 뒤 저장 전에 다시 삭제해 확인 창 유무를 확인한다. ② 이어서 기존 저장 언어 `en`을 빼고 `hero`의 기존 분기 `영상`도 뺀 뒤 상단 `저장` 버튼을 누르고 통합 확인 대화창에서 승인한다
- **결과**:
  - `ADM-SET-112.1` 미저장 초안 항목(`ja`, `temp`)만 추가 후 삭제할 때는 확인 대화창이 열리지 않고 초안이 깨끗한 상태로 돌아온다
  - `ADM-SET-112.2` 기존 저장 언어 `en`과 기존 분기 `영상`을 함께 뺀 뒤 상단 `저장`을 누르면 두 영향 항목을 함께 안내하는 확인 대화창이 1회 열리고, 승인 시 `schema.update`가 변경된 `locales`와 `collections`로 1회 호출된다

</details>

<details>
<summary><strong><code>ADM-SET-113</code></strong> <code>[story]</code> 스키마와 사이트 이름을 함께 저장할 때 스키마만 성공하고 사이트 이름 저장이 실패하면 재시도 시 사이트 이름만 다시 저장한다</summary>

- **전제**: `schema.update`는 성공하지만 첫 번째 `config.update`는 `INTERNAL_ERROR`로 실패하고 두 번째 `config.update`는 성공하는 개발 서버(`dev: true`) 설정 화면이다
- **행동**: `사이트` 이름을 `"Monti 저널"`로, `언어`에 `ja`를 추가한 뒤 상단 `저장` 버튼을 눌러 실패를 확인하고, 다시 상단 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-113.1` 첫 `저장` 뒤 `schema.update`와 `config.update`가 각 1회 호출되고, 오류 안내가 표시된 채 `언어` 목록에는 저장된 `ja`가 유지되고 `사이트` 이름 초안 `"Monti 저널"`만 미저장 상태로 남는다
  - `ADM-SET-113.2` 두 번째 `저장` 클릭 시 `schema.update`는 추가 호출되지 않고(누적 1회) `config.update({ name: "Monti 저널" })`만 다시 호출되어 저장을 완료한다

</details>

<details>
<summary><strong><code>ADM-SET-114</code></strong> <code>[story]</code> 닫힌 편집 패널이나 다른 탭에 남아 있는 미확정 선택지 입력은 유효하면 함께 저장되고 잘못된 최대 글자나 잘못된 미확정 입력은 두 쓰기를 모두 막고 해당 필드로 돌아가 오류를 안내한다</summary>

- **전제**: 사이트 이름과 `posts`의 `title`(텍스트) · `kind`(선택, `["공지", "소식"]`) 필드가 있는 개발 서버(`dev: true`) 설정 화면이다
- **행동**: ① `kind` 편집 패널에서 `+ 선택지 추가`에 `"안내"`를 입력(추가 버튼을 누르지 않은 상태)한 뒤 패널을 닫고 `사이트` 탭으로 옮겨 상단 `저장`을 클릭한다. ② 이어서 `title` 편집 패널에서 `최대 글자`를 `"0"`으로 바꾼 뒤 패널을 닫고 `사이트` 탭에서 사이트 이름을 `"Monti 저널"`로 바꿔 상단 `저장`을 클릭한다. ③ `title`의 `최대 글자`를 비워 고친 뒤, `kind` 편집 패널에서 `+ 선택지 추가`에 중복값 `"공지"`를 입력하고 패널을 닫은 채 `사이트` 탭으로 돌아와 상단 `저장`을 클릭한다
- **결과**:
  - `ADM-SET-114.1` ①에서 패널이 닫힌 상태의 유효한 미확정 선택지 `"안내"`가 `schema.update`에 포함되어 저장된다
  - `ADM-SET-114.2` ②에서 `schema.update`와 `config.update`가 모두 호출되지 않고 `posts`의 `title` 편집 패널로 이동해 `최대 글자` 값 `"0"`과 오류 안내가 표시된다
  - `ADM-SET-114.3` ③에서 `schema.update`와 `config.update`가 모두 호출되지 않고 `posts`의 `kind` 편집 패널로 이동해 미확정 입력 `"공지"`와 중복 오류 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-116</code></strong> <code>[story]</code> 저장된 필드를 초안에서 삭제한 뒤 삭제를 저장하기 전에 같은 키로 새 필드를 다시 만들려 하면 거절한다</summary>

- **전제**: `posts`에 저장된 `text` 필드 `title`이 있는 개발 서버(`dev: true`)의 `컬렉션` 탭이다
- **행동**: `title` 필드를 초안에서 삭제한 뒤(상단 `저장` 전) `새 필드` 패널을 열어 종류 `숫자`, 키 `"title"`을 입력하고 `필드 추가`를 클릭한다
- **결과**:
  - `ADM-SET-116.1` `schema.update`가 호출되지 않고 새 필드가 초안에 추가되지 않는다
  - `ADM-SET-116.2` 키 입력칸에 삭제를 먼저 저장해야 같은 키를 다시 쓸 수 있다는 오류 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-12</code></strong> <code>[story]</code> 관리자 탭에서 화면 모드를 바꾸면 운영 서버에서도 읽기 전용 배지 없이 개인 설정에 저장되고 문서 테마에 즉시 적용된다</summary>

- **전제**: 화면 모드가 `"system"`인 상태에서 테마 동기화가 연결된 운영 서버(`dev: false`) 설정 화면의 `관리자` 탭이 열려 있다
- **행동**: 헤더 우측 액션을 확인한 뒤 화면 모드를 `어둡게`로 바꾼다
- **결과**:
  - `ADM-SET-12.1` 운영 서버 `관리자` 탭 헤더에 통합 저장 버튼과 `읽기 전용` 배지가 모두 표시되지 않고 `localStorage`의 `monti.admin.screenMode`가 `"dark"`로 저장된다
  - `ADM-SET-12.2` 문서 루트(`document.documentElement`)의 `data-theme`이 `"dark"`가 된다

</details>

<details>
<summary><strong><code>ADM-SET-35</code></strong> <code>[story]</code> 관리자 탭에서 화면 언어를 바꾸면 개인 설정에 저장되고 화면 라벨이 즉시 전환된다</summary>

- **전제**: 화면 언어가 `"ko"`인 상태에서 설정 화면의 `관리자` 탭이 열려 있다
- **행동**: 화면 언어를 `English`로 바꾼다
- **결과**:
  - `ADM-SET-35.1` `localStorage`의 `monti.admin.language`가 `"en"`으로 저장된다
  - `ADM-SET-35.2` 설정 화면 제목과 탭 라벨이 영어로 바뀐다

</details>

<details>
<summary><strong><code>ADM-SET-16</code></strong> <code>[story]</code> 관리자 탭에서 로그인한 계정 이메일을 표시하고 로그아웃을 누르면 세션을 종료한다</summary>

- **전제**: `admin@example.dev` 계정으로 로그인된 상태에서 설정 화면의 `관리자` 탭이 열려 있다
- **행동**: `로그아웃` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-16.1` 계정 구역에 `admin@example.dev`가 표시된다
  - `ADM-SET-16.2` `session.delete`가 1회 호출된다

</details>

<details>
<summary><strong><code>ADM-SET-17</code></strong> <code>[story]</code> 등록된 플러그인 설정 탭에서 해당 내용을 볼 수 있다</summary>

- **전제**: `api.resource("search").status({})`를 호출해 결과를 표시하는 플러그인 설정 탭(`search:index`)이 등록되어 있다
- **행동**: 설정 화면에서 `search:index` 플러그인 탭을 연다
- **결과**:
  - `ADM-SET-17.1` `search:index` 탭이 활성 상태(`aria-selected="true"`)다
  - `ADM-SET-17.2` 플러그인 설정 탭이 `AdminPluginApi`로 조회한 본문을 표시한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-SET-18</code></strong> <code>[story]</code> 사이트 이름이 비어 있거나 공백만 있으면 저장을 거절하고 입력 안내를 보여 준다</summary>

- **전제**: 개발 서버(`dev: true`)의 `사이트` 탭이 열려 있다
- **행동**: 사이트 이름 입력칸을 `"   "`으로 바꾸고 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-18.1` `config.update`가 호출되지 않는다
  - `ADM-SET-18.2` 입력칸 근처에 필수 입력 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-19</code></strong> <code>[story]</code> 사이트 이름 저장이 서버에서 거절되면 입력 중인 이름을 유지하고 오류 안내를 표시한다</summary>

- **전제**: `config.update`가 `FORBIDDEN`을 돌려주는 개발 서버(`dev: true`)의 `사이트` 탭이 열려 있다
- **행동**: 사이트 이름을 `"새 이름"`으로 바꾸고 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-19.1` 입력칸에 `"새 이름"`이 그대로 유지된다
  - `ADM-SET-19.2` 권한 오류 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-20</code></strong> <code>[story]</code> 사이트 이름 저장이 진행 중일 때 저장과 되돌리기를 막고 요청을 한 번만 보낸다</summary>

- **전제**: `config.update` 응답이 보류되는 개발 서버(`dev: true`)의 `사이트` 탭에서 사이트 이름을 `"진행 중 이름"`으로 바꾼 상태다
- **행동**: `저장` 버튼을 연속으로 두 번 클릭한다
- **결과**:
  - `ADM-SET-20.1` `config.update`가 1회만 호출된다
  - `ADM-SET-20.2` 요청이 진행 중인 동안 `저장` 버튼이 비활성화된다
  - `ADM-SET-20.3` 요청이 진행 중인 동안 `되돌리기` 버튼이 비활성화된다

</details>

<details>
<summary><strong><code>ADM-SET-36</code></strong> <code>[story]</code> 사이트 이름을 고치는 중 백그라운드 설정 재조회가 실패해도 입력 중인 초안이 유지된다</summary>

- **전제**: 개발 서버(`dev: true`)의 `사이트` 탭을 열어 사이트 이름을 `"작성 중인 이름"`으로 수정한 상태이며 이후 `config.get` 재조회가 오류를 돌려준다
- **행동**: `config` 쿼리를 다시 조회한다
- **결과**:
  - `ADM-SET-36.1` 초기 불러오기 오류 화면으로 덮이지 않고 사이트 이름 입력칸이 유지된다
  - `ADM-SET-36.2` 입력칸의 값 `"작성 중인 이름"`이 그대로 남는다

</details>

<details>
<summary><strong><code>ADM-SET-21</code></strong> <code>[story]</code> 언어 탭에서 이미 있는 언어 코드는 대소문자가 달라도 직접 코드 입력에서 추가를 거절한다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: `언어 추가`를 열어 `직접 코드 입력`에 `"EN"`을 입력하고 제출한다
- **결과**:
  - `ADM-SET-21.1` `schema.update`가 호출되지 않는다
  - `ADM-SET-21.2` 중복 언어 안내 문구가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-37</code></strong> <code>[story]</code> 언어 탭에서 표준 BCP-47 형식이 아닌 언어 코드는 추가를 거절한다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: `언어 추가`를 열어 `직접 코드 입력`에 `"??"`와 `"fr / 1"`을 각각 입력하고 제출한다
- **결과**:
  - `ADM-SET-37.1` `schema.update`가 호출되지 않는다
  - `ADM-SET-37.2` 올바른 언어 코드 형식이 아니라는 안내 문구가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-38</code></strong> <code>[story]</code> 언어 변경을 포함한 상단 저장이 진행 중이거나 서버에서 거절되면 중복 요청을 막고 초안과 오류 안내를 유지한다</summary>

- **전제**: `schema.update`가 응답을 보류했다가 `FORBIDDEN`으로 거절하는 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: `언어 추가`를 열어 `직접 코드 입력`에 `"ja"`를 입력해 초안에 추가한 뒤 상단 `저장` 버튼을 연속으로 두 번 누르고 실패 응답을 완료한다
- **결과**:
  - `ADM-SET-38.1` `schema.update`가 1회만 호출된다
  - `ADM-SET-38.2` 요청이 진행 중인 동안 상단 `저장`과 `되돌리기` 버튼이 비활성화된다
  - `ADM-SET-38.3` 거절 뒤 권한 오류 안내가 표시된다
  - `ADM-SET-38.4` 초안에 추가한 `"ja"`가 목록에 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-22</code></strong> <code>[story]</code> 콘텐츠 언어가 하나뿐이면 언어 빼기를 실행할 수 없다</summary>

- **전제**: 콘텐츠 언어가 `["ko"]` 하나뿐인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있다
- **행동**: 유일한 언어(`ko`)의 `…` 메뉴를 연다
- **결과**:
  - `ADM-SET-22.1` `빼기` 메뉴 항목이 비활성화되어 있다

</details>

<details>
<summary><strong><code>ADM-SET-23</code></strong> <code>[story]</code> 사이트 설정을 처음 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재조회로 복구한다</summary>

- **전제**: 첫 번째 `config.get` 호출은 실패하고 두 번째 호출은 성공하는 클라이언트로 설정 화면의 `사이트` 탭을 연다
- **행동**: 오류 안내의 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-23.1` 재시도 전에는 불러오기 오류 안내와 `다시 시도` 버튼이 표시된다
  - `ADM-SET-23.2` 재시도 후 사이트 이름이 정상 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-39</code></strong> <code>[story]</code> 스키마를 처음 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재조회로 복구한다</summary>

- **전제**: 첫 번째 `schema.get` 호출은 실패하고 두 번째 호출은 성공하는 클라이언트로 설정 화면의 `언어` 탭을 연다
- **행동**: 오류 안내의 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-39.1` 재시도 전에는 불러오기 오류 안내와 `다시 시도` 버튼이 표시된다
  - `ADM-SET-39.2` 재시도 후 콘텐츠 언어 목록이 정상 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-24</code></strong> <code>[story]</code> 운영 서버의 컬렉션 탭에 등록된 컬렉션이 없으면 빈 상태 안내를 표시하고 만들기 버튼은 보이지 않는다</summary>

- **전제**: `collections`가 빈 객체인 운영 서버(`dev: false`) 클라이언트가 준비되어 있다
- **행동**: 설정 화면의 `컬렉션` 탭을 연다
- **결과**:
  - `ADM-SET-24.1` 등록된 컬렉션이 없다는 빈 상태 안내가 표시된다
  - `ADM-SET-24.2` 새 컬렉션 만들기 버튼이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-80</code></strong> <code>[story]</code> 개발 서버의 컬렉션 탭에 등록된 컬렉션이 없으면 빈 상태 안내와 새 컬렉션 만들기 버튼을 표시한다</summary>

- **전제**: `collections`가 빈 객체인 개발 서버(`dev: true`) 클라이언트가 준비되어 있다
- **행동**: 설정 화면의 `컬렉션` 탭을 연다
- **결과**:
  - `ADM-SET-80.1` 등록된 컬렉션이 없다는 빈 상태 안내가 표시된다
  - `ADM-SET-80.2` 새 컬렉션 만들기 버튼이 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-63</code></strong> <code>[story]</code> 다른 컬렉션에서 참조 중인 컬렉션은 기본 보기에서 삭제할 수 없고 외부 참조 링크만 표시한다</summary>

- **전제**: `posts`의 `author` 관계 필드와 `authors` 자신의 자기참조 관계 필드 `mentor`가 모두 `authors`를 가리키는 개발 서버(`dev: true`)에서 `authors`의 `기본` 보기가 열려 있다
- **행동**: `기본` 보기의 컬렉션 삭제 구역을 확인한다
- **결과**:
  - `ADM-SET-63.1` 컬렉션 삭제 버튼이 표시되지 않는다
  - `ADM-SET-63.2` 삭제 구역에 외부 참조 링크 `글 › 작성자`가 표시되고 자기참조(`mentor`) 링크는 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-64</code></strong> <code>[story]</code> 새 필드 키에 예약어를 입력하면 저장을 거절하고 키 오류를 안내한다</summary>

- **전제**: 개발 서버(`dev: true`)의 `컬렉션` 탭에서 `새 필드` 패널이 열려 있다
- **행동**: 종류를 `텍스트`로 두고 키에 `"body"`를 입력해 `필드 추가`를 클릭한다
- **결과**:
  - `ADM-SET-64.1` `schema.update`가 호출되지 않는다
  - `ADM-SET-64.2` 키 입력칸에 오류 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-81</code></strong> <code>[story]</code> 선택지 없이 새 선택 필드를 추가하려 하면 저장을 거절하고 선택지 오류를 안내한다</summary>

- **전제**: 개발 서버(`dev: true`)의 `컬렉션` 탭에서 `새 필드` 패널이 열려 있다
- **행동**: 종류를 `선택`, 키를 `"category"`로 두고 선택지 없이 `필드 추가`를 클릭한다
- **결과**:
  - `ADM-SET-81.1` `schema.update`가 호출되지 않는다
  - `ADM-SET-81.2` 선택지 영역에 하나 이상 필요하다는 오류 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-89</code></strong> <code>[story]</code> 선택지가 하나뿐인 기존 선택 필드에서는 마지막 선택지를 뺄 수 없다</summary>

- **전제**: `posts`에 선택지가 1개(`["공지"]`)뿐인 `select` 필드(`kind`)가 있는 개발 서버(`dev: true`)의 `컬렉션` 탭이다
- **행동**: `kind` 필드를 클릭해 오른쪽 상세 패널을 연다
- **결과**:
  - `ADM-SET-89.1` 유일한 선택지(`공지`)의 빼기 버튼이 비활성화되어 있다

</details>

<details>
<summary><strong><code>ADM-SET-65</code></strong> <code>[story]</code> 초안에 아직 넣지 않은 새 컬렉션이나 새 필드 입력이 있을 때 상단 저장을 누르면 두 쓰기를 모두 막고 안내하며 다른 필드로 옮기려 할 때 취소하면 입력이 유지된다</summary>

- **전제**: 개발 서버(`dev: true`)에서 사이트 이름을 `"Monti 저널"`로, `posts`의 `title` 필드 이름을 수정해 통합 초안이 dirty인 상태다
- **행동**: ① `새 컬렉션` 폼을 열어 이름에 `"임시 컬렉션"`을 입력한 채 상단 `저장`을 눌러 반응을 확인하고 취소로 닫는다. ② 이어서 `새 필드` 패널을 열어 이름에 `"임시 필드"`를 입력한 채 상단 `저장`을 누른 뒤, 목록에서 `kind` 필드를 클릭해 이탈 확인 대화창에서 `취소`를 클릭한다
- **결과**:
  - `ADM-SET-65.1` 미제출 `새 컬렉션` 폼과 `새 필드` 패널이 열려 있는 동안 상단 `저장`을 눌러도 `schema.update`와 `config.update`가 모두 호출되지 않고 생성 폼을 먼저 제출하거나 취소하라는 안내가 표시되며, 다른 필드로 이동하려 하면 나가기 확인 대화창이 표시된다
  - `ADM-SET-65.2` 확인 대화창에서 취소를 누르면 `새 필드` 패널이 유지되고 이름 입력칸의 `"임시 필드"`가 그대로 남는다

</details>

<details>
<summary><strong><code>ADM-SET-66</code></strong> <code>[story]</code> 초안에 아직 넣지 않은 새 필드 입력이 있을 때 이탈 확인 창에서 나가기를 누르면 생성 입력만 버려지고 선택한 필드가 열린다</summary>

- **전제**: 개발 서버(`dev: true`)의 `컬렉션` 탭에서 `새 필드` 패널을 열어 이름에 `"임시 필드"`를 입력한 상태다
- **행동**: 목록에서 `kind` 필드를 클릭한 뒤 이탈 확인 대화창에서 `나가기`를 클릭한다
- **결과**:
  - `ADM-SET-66.1` `kind` 패널이 열린다
  - `ADM-SET-66.2` `schema.update`가 호출되지 않는다
  - `ADM-SET-66.3` 목록에 `"임시 필드"`가 추가되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-67</code></strong> <code>[story]</code> 언어 변경을 상단 저장할 때 다른 수정이 먼저 저장되어 충돌하면 최신 언어 목록과 초안을 병합해 보여 주고 재저장 시 함께 반영한다</summary>

- **전제**: 콘텐츠 언어가 `["ko", "en"]`인 개발 서버(`dev: true`)의 `언어` 탭이 열려 있고, 서버에는 이미 `["ko", "en", "fr"]`이 저장되어 첫 `schema.update`가 `CONFLICT`를 돌려주며 최신 기준의 두 번째 `schema.update`는 성공한다
- **행동**: `언어 추가`를 열어 `일본어` (`ja`)를 초안에 추가한 뒤 상단 `저장` 버튼을 눌러 충돌을 확인하고, 이어서 상단 `저장` 버튼을 다시 클릭한다
- **결과**:
  - `ADM-SET-67.1` 첫 `schema.update`가 기준 `expected: { locales: ["ko", "en"] }`으로 1회만 호출되고 자동 재시도하지 않는다
  - `ADM-SET-67.2` 충돌 오류 안내가 표시되고 화면 목록에 병합 순서(`ko`, `en`, `ja`, `fr`)로 서버의 최신 언어 `fr`과 초안의 `ja`가 함께 표시된다
  - `ADM-SET-67.3` 두 번째 상단 `저장` 클릭 시 최신 기준 `expected: { locales: ["ko", "en", "fr"] }`로 `locales: ["ko", "en", "ja", "fr"]`가 호출되어 저장이 완료된다

</details>

<details>
<summary><strong><code>ADM-SET-68</code></strong> <code>[story]</code> 필드 수정 뒤 상단 저장에서 충돌이 나면 자동 재시도 없이 최신 스키마를 불러오고 초안과 충돌 안내를 유지한다</summary>

- **전제**: `posts`에 조건부 필드 `hero`(분기 `image`, `video`)가 있는 개발 서버(`dev: true`)에서 `hero` 패널을 연 뒤, 서버에서는 다른 관리자가 `video` 분기를 지우고 `embed` 분기를 추가한 상태다
- **행동**: `hero` 패널에서 이름을 `"히어로"`로 바꾸고 분기 `"quote"`를 추가한 뒤 상단 `저장` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-68.1` `schema.update`가 편집 시작 시점의 `expected.collections`로 1회 호출되고 `CONFLICT` 뒤 자동 재시도하지 않는다
  - `ADM-SET-68.2` 충돌 안내가 표시되고 이름 `"히어로"`와 추가한 `"quote"` 초안이 그대로 유지된다
  - `ADM-SET-68.3` 스키마 캐시에 서버의 최신 분기(`image`, `embed`)가 반영된다

</details>

<details>
<summary><strong><code>ADM-SET-82</code></strong> <code>[story]</code> 충돌 뒤 사용자가 상단 저장을 다시 누르면 다른 관리자의 변경을 보존한 채 내 변경분만 저장한다</summary>

- **전제**: `ADM-SET-68`과 같은 충돌이 발생해 최신 스키마(`hero` 분기 `image`, `embed`)가 반영되었고 초안에 이름 `"히어로"`와 추가한 `"quote"`가 유지된 상태다
- **행동**: 상단 `저장` 버튼을 다시 클릭한다
- **결과**:
  - `ADM-SET-82.1` 두 번째 `schema.update`가 최신 기준 `expected.collections`와 서버의 `embed`를 보존하고 서버에서 지운 `video`를 되살리지 않은 분기(`image`, `embed`, `quote`) 및 이름 `"히어로"`로 호출된다
  - `ADM-SET-82.2` 저장이 완료되고 완료 토스트가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-69</code></strong> <code>[story]</code> 충돌 뒤 편집하던 필드의 고정 구조가 바뀌었으면 다시 저장할 수 없다</summary>

- **전제**: `posts`의 `kind` 필드(`select`, 단일) 패널을 열어 이름을 `"구분"`으로 바꾼 뒤 첫 상단 저장에서 `CONFLICT`가 발생해 서버의 `kind`가 `many: true`로 바뀐 최신 스키마가 반영된 상태다
- **행동**: 상단 `저장` 버튼을 다시 클릭한다
- **결과**:
  - `ADM-SET-69.1` 두 번째 `schema.update`가 호출되지 않는다
  - `ADM-SET-69.2` 편집 대상 구조가 바뀌어 저장할 수 없다는 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-83</code></strong> <code>[story]</code> 분기 삭제 충돌 사이 그 분기에 하위 필드가 추가되었으면 바로 저장하지 않고 바뀐 삭제 범위로 다시 확인한다</summary>

- **전제**: `posts`의 조건부 필드 `hero`(빈 분기 `empty`, 분기 `image`) 패널에서 `empty`를 빼고 상단 `저장` 확인 창을 승인했으나, 서버에서 `empty`에 하위 필드 `note`가 먼저 추가되어 `CONFLICT`가 발생하고 최신 스키마가 반영된 상태다
- **행동**: 상단 `저장` 버튼을 다시 클릭한다
- **결과**:
  - `ADM-SET-83.1` 두 번째 `schema.update`가 바로 호출되지 않는다
  - `ADM-SET-83.2` 하위 필드가 함께 지워진다는 확인 대화창이 다시 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-70</code></strong> <code>[story]</code> 컬렉션 삭제 저장 중 다른 관리자가 참조를 추가해 충돌하면 해당 컬렉션 삭제만 해제해 최신 참조 링크를 표시한다</summary>

- **전제**: `tags` 컬렉션을 초안에서 삭제하고 `posts` 이름도 함께 수정한 뒤 상단 `저장` 확인 대화창을 열었고, 서버에서 `posts`에 `tags`를 가리키는 관계 필드가 추가되어 첫 `schema.update`가 `CONFLICT`를 돌려주며 이후 재저장은 성공한다
- **행동**: 확인 대화창에서 승인해 충돌을 확인한 뒤, 상단 `저장` 버튼을 다시 클릭한다
- **결과**:
  - `ADM-SET-70.1` 첫 `schema.update`가 기준 `expected.collections`로 1회만 호출되고 자동 재시도하지 않는다
  - `ADM-SET-70.2` 충돌 안내가 표시되고 `tags` 삭제만 초안에서 해제되어 레일과 `tags` 기본 보기에 삭제 버튼 대신 최신 외부 참조 링크가 표시되며 `posts` 이름 수정 초안은 유지된다
  - `ADM-SET-70.3` 재저장 시 `tags`가 유지된 채 `posts` 이름 변경만 `schema.update`로 저장된다

</details>

<details>
<summary><strong><code>ADM-SET-71</code></strong> <code>[story]</code> 컬렉션 쓰기가 진행 중일 때 중복 저장과 되돌리기를 막고 서버 거절 시 초안을 유지하며 오류를 안내한다</summary>

- **전제**: `schema.update`가 응답을 보류했다가 `FORBIDDEN`으로 거절하는 개발 서버(`dev: true`)의 `컬렉션` 탭에서 `title` 필드의 이름을 `"새 제목"`으로 바꾼 상태다
- **행동**: `저장` 버튼을 연속 두 번 클릭한 뒤 실패 응답을 완료한다
- **결과**:
  - `ADM-SET-71.1` `schema.update`가 1회만 호출된다
  - `ADM-SET-71.2` 요청이 진행 중인 동안 `저장`과 `되돌리기` 버튼이 비활성화된다
  - `ADM-SET-71.3` 거절 뒤 권한 오류 안내가 표시되고 이름 입력칸의 `"새 제목"`이 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-72</code></strong> <code>[story]</code> 컬렉션 탭에서 설정 조회만 처음 실패하면 스키마를 읽기 전용으로 유지하고 다시 시도로 복구한다</summary>

- **전제**: `schema.get`은 성공하지만 첫 `config.get` 호출이 실패하고 두 번째 호출은 `{ name: "Monti", dev: true }`를 돌려주는 클라이언트로 `컬렉션` 탭을 연다
- **행동**: 오류 안내의 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-72.1` 재시도 전에는 컬렉션과 필드가 읽기 전용으로 표시되고 오류 안내와 `다시 시도` 버튼이 표시된다
  - `ADM-SET-72.2` 재시도 성공 후 개발 서버 편집 컨트롤(`+ 필드 추가` 등)이 나타난다

</details>

<details>
<summary><strong><code>ADM-SET-84</code></strong> <code>[story]</code> 컬렉션 탭에서 최초 스키마 조회가 실패하면 오류 안내를 보여 주고 다시 시도로 복구한다</summary>

- **전제**: 첫 `schema.get` 호출은 실패하고 두 번째 호출은 정상 스키마를 돌려주는 클라이언트로 `컬렉션` 탭을 연다
- **행동**: 오류 안내의 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-84.1` 재시도 전에는 불러오기 오류 안내와 `다시 시도` 버튼이 표시된다
  - `ADM-SET-84.2` 재시도 후 컬렉션과 필드 목록이 정상 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-85</code></strong> <code>[story]</code> 필드를 고치는 중 백그라운드 스키마 재조회가 실패해도 입력 중인 초안이 유지된다</summary>

- **전제**: 개발 서버(`dev: true`)의 `컬렉션` 탭에서 `title` 필드를 열어 이름을 `"작성 중인 제목"`으로 수정한 상태이며 이후 `schema.get` 재조회가 오류를 돌려준다
- **행동**: `schema` 쿼리를 다시 조회한다
- **결과**:
  - `ADM-SET-85.1` 초기 불러오기 오류 화면으로 덮이지 않고 오른쪽 편집 패널이 유지된다
  - `ADM-SET-85.2` 이름 입력칸의 값 `"작성 중인 제목"`이 그대로 남는다

</details>

<details>
<summary><strong><code>ADM-SET-86</code></strong> <code>[story]</code> 통합 저장 응답이 늦게 도착하기 전에 세션이 바뀌면 후속 쓰기와 캐시 갱신과 완료 토스트를 모두 건너뛴다</summary>

- **전제**: `schema.update` 응답이 보류되는 개발 서버(`dev: true`)에서 사이트 이름과 `title` 필드 이름을 함께 수정해 상단 `저장`을 시작한 뒤 세션이 로그아웃·재로그인으로 바뀐 상태다
- **행동**: 보류 중이던 이전 세션의 `schema.update` 응답을 완료한다
- **결과**:
  - `ADM-SET-86.1` 새 세션의 스키마·설정 캐시가 이전 저장 응답으로 덮어쓰이지 않고, 이전 초안의 후속 `config.update`도 호출되지 않는다
  - `ADM-SET-86.2` 새 세션의 스키마·설정 쿼리가 무효화되지 않고 이전 세션 초안도 새 세션에 남지 않는다
  - `ADM-SET-86.3` 이전 저장 응답으로 인한 `schema.get` 재조회가 호출되지 않는다
  - `ADM-SET-86.4` 설정 저장 완료 토스트가 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-25</code></strong> <code>[story]</code> 로그아웃 요청이 실패하면 오류 안내를 표시하고 현재 화면을 유지한다</summary>

- **전제**: `session.delete`가 `INTERNAL_ERROR`로 실패하는 클라이언트로 설정 화면의 `관리자` 탭이 열려 있다
- **행동**: `로그아웃` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-25.1` 오류 안내 토스트가 표시된다
  - `ADM-SET-25.2` `관리자` 탭과 계정 이메일이 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-26</code></strong> <code>[story]</code> 로그아웃 요청이 진행 중일 때 버튼을 다시 눌러도 요청이 한 번만 나간다</summary>

- **전제**: `session.delete` 응답이 보류되는 클라이언트로 설정 화면의 `관리자` 탭이 열려 있다
- **행동**: `로그아웃` 버튼을 연속으로 두 번 클릭한다
- **결과**:
  - `ADM-SET-26.1` `session.delete`가 1회만 호출된다
  - `ADM-SET-26.2` 요청이 진행 중인 동안 `로그아웃` 버튼이 비활성화된다

</details>

<details>
<summary><strong><code>ADM-SET-27</code></strong> <code>[story]</code> 등록되지 않은 플러그인 설정 탭에서는 탭 줄을 유지한 채 페이지를 찾을 수 없어요 안내를 표시한다</summary>

- **전제**: `search:index` 설정 탭만 등록되어 있다
- **행동**: 등록되지 않은 플러그인 설정 탭(`missing:tab`)으로 설정 화면을 연다
- **결과**:
  - `ADM-SET-27.1` 상단 탭 줄(`사이트`, `언어`, `컬렉션`, `관리자`, `검색`)이 유지된다
  - `ADM-SET-27.2` 본문에 `페이지를 찾을 수 없어요` 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-SET-28</code></strong> <code>[story]</code> 플러그인 설정 탭 본문에서 오류가 나도 다른 설정 탭은 그대로 동작하고 다시 시도로 복구할 수 있다</summary>

- **전제**: 첫 렌더에서만 오류를 던지는 플러그인 설정 탭(`broken:tab`)이 등록되어 있고 그 탭이 열려 있다
- **행동**: 오류 안내의 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-SET-28.1` 재시도 전에는 본문에 오류 안내(`화면을 열지 못했어요`)와 `다시 시도` 버튼이 표시되고 상단 탭 줄은 그대로 동작한다
  - `ADM-SET-28.2` 재시도 후 플러그인 설정 탭의 정상 본문이 표시된다

</details>

---

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-SET-29</code></strong> <code>[unit]</code> 언어 목록에 새 언어를 추가하면 원본을 바꾸지 않고 끝에 더한 새 목록을 돌려준다</summary>

- **전제**: 원본 언어 목록 `["ko", "en"]`이 있다
- **행동**: `addLocale(locales, "ja")`를 호출한다
- **결과**:
  - `ADM-SET-29.1` 반환값이 `["ko", "en", "ja"]`이다
  - `ADM-SET-29.2` 원본 배열은 `["ko", "en"]` 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-40</code></strong> <code>[unit]</code> 보조 언어의 순서를 옮기면 첫 번째 원문 언어 자리는 고정한 채 새 목록을 돌려준다</summary>

- **전제**: 원본 언어 목록 `["ko", "en", "ja"]`가 있다
- **행동**: `moveLocale(locales, "ja", -1)`을 호출한다
- **결과**:
  - `ADM-SET-40.1` 반환값이 `["ko", "ja", "en"]`이다
  - `ADM-SET-40.2` 원본 배열은 `["ko", "en", "ja"]` 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-41</code></strong> <code>[unit]</code> 다른 언어를 원문으로 정하면 해당 언어를 맨 앞으로 옮긴 새 목록을 돌려준다</summary>

- **전제**: 원본 언어 목록 `["ko", "en", "ja"]`가 있다
- **행동**: `makeSourceLocale(locales, "ja")`를 호출한다
- **결과**:
  - `ADM-SET-41.1` 반환값이 `["ja", "ko", "en"]`이다
  - `ADM-SET-41.2` 원본 배열은 `["ko", "en", "ja"]` 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-42</code></strong> <code>[unit]</code> 언어를 빼면 해당 언어만 제외한 새 목록을 돌려준다</summary>

- **전제**: 원본 언어 목록 `["ko", "en", "ja"]`가 있다
- **행동**: `removeLocale(locales, "en")`을 호출한다
- **결과**:
  - `ADM-SET-42.1` 반환값이 `["ko", "ja"]`이다
  - `ADM-SET-42.2` 원본 배열은 `["ko", "en", "ja"]` 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-31</code></strong> <code>[unit]</code> 8종 필드의 세부 속성과 조건부 분기 하위 필드를 읽기용 요약 정보로 정리한다</summary>

- **전제**: `text(max: 80)`, `number`, `boolean`, `date`, `select(options: ["a", "b"], many: true)`, `media(many: true)`, `relation(to: "tags", many: true)`, `conditional`(2개 분기와 각 하위 필드) 정의가 있다
- **행동**: `describeCollectionFields(fields)`를 호출한다
- **결과**:
  - `ADM-SET-31.1` 8종 최상위 필드의 키·종류·필수 여부·세부 정보(`max`, 선택지, 복수 허용, 대상 컬렉션)가 순서대로 반환된다
  - `ADM-SET-31.2` `conditional` 필드의 분기별 하위 필드들이 소속 분기 이름과 함께 반환된다

</details>

<details>
<summary><strong><code>ADM-SET-107</code></strong> <code>[unit]</code> 언어 검색 필터는 한국어와 영어 이름과 지역 변형 코드로 후보를 찾고 기존 비표준 코드가 있어도 안전하게 등록된 언어를 제외한다</summary>

- **전제**: 이미 등록된 언어 목록 `["ko", "en-US", "ko_KR"]`가 있다
- **행동**: `filterLanguageOptions("일본", existing, "ko")`, `filterLanguageOptions("브라질", existing, "ko")`, `filterLanguageOptions("en-us", existing, "ko")`를 호출한다
- **결과**:
  - `ADM-SET-107.1` 기존 목록에 비표준 `"ko_KR"`이 있어도 예외 없이 `"일본"` 검색 결과에 `ja`(일본어)가, `"브라질"` 검색 결과에 지역 변형 `pt-BR`이 포함된다
  - `ADM-SET-107.2` 이미 등록된 `"en-US"`는 대소문자가 다른 `"en-us"` 검색에서도 후보에서 제외된다

</details>

<details>
<summary><strong><code>ADM-SET-108</code></strong> <code>[unit]</code> 컬렉션 화면 해석은 쿼리가 없으면 기본 보기를 열고 필드 관련 쿼리가 있으면 잘못된 view와 섞여도 필드 보기를 우선한다</summary>

- **전제**: `posts`(필드 `title` 포함) 컬렉션과 개발 서버(`dev: true`) 상태가 있다
- **행동**: `{ collection: "posts" }`, `{ collection: "posts", view: "fields" }`, `{ collection: "posts", field: "title" }`, `{ collection: "posts", new: "field" }`, 그리고 잘못된 `view`와 `field: "title"` 또는 `new: "field"`가 섞인 입력에 대해 `resolveCollectionsScreen`을 호출하고, 패널 닫기 주소 `collectionsPath({ collection: "posts", view: "fields" })`를 확인한다
- **결과**:
  - `ADM-SET-108.1` 쿼리가 없는 `{ collection: "posts" }`는 `{ kind: "info", collection: "posts" }`를 돌려준다
  - `ADM-SET-108.2` `view: "fields"`, `field: "title"`, `new: "field"`, 잘못된 `view`+`field: "title"`, 잘못된 `view`+`new: "field"` 조합은 모두 `kind: "fields"`(필요한 패널 포함)를 돌려주고, 패널 닫기 주소는 `"/settings/collections/posts?view=fields"`다

</details>

<details>
<summary><strong><code>ADM-SET-109</code></strong> <code>[unit]</code> 스키마 키 자동 제안은 영문과 숫자 이름에서 유효한 소문자 스네이크 키를 만들고 만들 수 없는 이름이면 빈 문자열을 돌려준다</summary>

- **전제**: 새 컬렉션·필드 이름 `"Author Name"`, `"Hero-Image 2"`, `"작성자"`, `"1234"`가 있다
- **행동**: 각 이름에 대해 `suggestSchemaKey`를 호출한다
- **결과**:
  - `ADM-SET-109.1` `"Author Name"`은 `"author_name"`, `"Hero-Image 2"`는 `"hero_image_2"`를 돌려준다
  - `ADM-SET-109.2` 영문자가 없는 `"작성자"`와 숫자만 있는 `"1234"`는 `""`을 돌려준다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-SET-32</code></strong> <code>[unit]</code> 비어 있거나 공백만 있는 언어 코드는 거절하고 정상 BCP-47 코드는 공백 정리와 대소문자 정규화를 적용한다</summary>

- **전제**: 기존 언어 목록 `["ko", "en-US"]`가 있다
- **행동**: `""`, `"   "`, `"  ja  "`, `"  zh-hant-tw  "`에 대해 `validateNewLocale`을 호출한다
- **결과**:
  - `ADM-SET-32.1` `""`과 `"   "`은 `"empty"` 오류를 돌려준다
  - `ADM-SET-32.2` `"  ja  "`는 `"ja"`, `"  zh-hant-tw  "`는 `"zh-Hant-TW"`로 정규화해 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-44</code></strong> <code>[unit]</code> 표준 기본 BCP-47 형식이 아닌 언어 코드와 양방향 정규화 중복 코드는 거절하고 기존 비표준 코드에도 깨지지 않는다</summary>

- **전제**: 기존 언어 목록 A `["ko", "en-US", "he-IL", "ko_KR"]`와 기존 언어 목록 B `["ko", "iw-IL", "ko_KR"]`이 있다
- **행동**: 목록 A에 대해 `"??"`, `"한국어"`, `"a"`, `"123"`, `"ko_KR"`, `"en-US-u-ca-gregory"`, `"ko-x-custom"`, `"ko\n"`, `"fr / 1"`, `"a\\b"`, `"EN-us"`, `"iw-IL"`, `"ja"`를, 목록 B에 대해 `"he-IL"`을 `validateNewLocale`로 호출한다
- **결과**:
  - `ADM-SET-44.1` 기본 태그 `language[-Script][-Region]` 형식이 아니거나 확장 서브태그·제어 문자·공백·슬래시·역슬래시가 든 입력은 모두 `"invalid"` 오류를 돌려준다
  - `ADM-SET-44.2` 목록 A의 `"EN-us"`·`"iw-IL"`과 목록 B의 `"he-IL"`은 정규화 양방향 중복으로 `"duplicate"`를 돌려주고, 기존 목록에 `"ko_KR"`이 있어도 `"ja"`는 예외 없이 통과한다

</details>

<details>
<summary><strong><code>ADM-SET-33</code></strong> <code>[unit]</code> 언어가 하나뿐이면 빼기 요청을 무시하고 첫 언어 이동이나 범위 밖 이동도 기존 목록을 유지한다</summary>

- **전제**: 단일 언어 목록 `["ko"]`와 2개 언어 목록 `["ko", "en"]`이 있다
- **행동**: `removeLocale(["ko"], "ko")`, `moveLocale(["ko", "en"], "ko", 1)`, `moveLocale(["ko", "en"], "en", -1)`, `moveLocale(["ko", "en"], "en", 1)`, `moveLocale(["ko", "en"], "missing", 1)`을 호출한다
- **결과**:
  - `ADM-SET-33.1` 단일 언어 제거는 `["ko"]`를 그대로 돌려준다
  - `ADM-SET-33.2` 첫 언어(`ko`) 아래 이동, 두 번째 언어(`en`)의 첫 자리 침범 이동, 맨 뒤 아래 이동, 없는 언어 이동은 모두 `["ko", "en"]`을 그대로 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-73</code></strong> <code>[unit]</code> 컬렉션 키와 필드 키와 분기 이름이 규칙을 어기면 거절하고 유효한 입력은 공백을 정리한다</summary>

- **전제**: 기존 컬렉션 `posts`(필드 `title`, 조건부 `hero`[분기 `영상`{하위 필드 `url`}])가 있다
- **행동**: 컬렉션 키(`""`, `"a.b"`, `"a__b"`, `"123"`, `"admin"`, `"posts_data"`, `"posts"`, 59바이트 문자열, `"  notices  "`), 필드 키(`"body"`, `"entry_id"`, `"title"`, `"1"`, `"  summary  "`), 분기 이름(`""`, `"a.b"`, `"영상"`, 하위 필드 `url`과 합쳤을 때 합성 열 이름 `hero__<분기>__url`이 63바이트를 넘는 이름, `"  quote  "`)에 대해 키 검증 함수를 호출한다
- **결과**:
  - `ADM-SET-73.1` 규칙을 어긴 컬렉션·필드·분기 입력은 모두 실패 사유를 돌려준다
  - `ADM-SET-73.2` 유효한 새 키는 앞뒤 공백이 정리된 결과를 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-87</code></strong> <code>[unit]</code> 텍스트 필드의 최대 글자가 1 이상의 정수가 아니면 거절한다</summary>

- **전제**: 컬렉션 키 목록 `["posts", "authors"]`가 있다
- **행동**: `text` 필드의 `max` 값 `"0"`, `"-5"`, `"1.5"`, `"abc"`에 대해 `validateFieldOptions`를 호출한다
- **결과**:
  - `ADM-SET-87.1` 네 입력 모두 실패 사유를 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-98</code></strong> <code>[unit]</code> 선택 필드의 선택지 목록이 비어 있으면 거절한다</summary>

- **전제**: 컬렉션 키 목록 `["posts", "authors"]`가 있다
- **행동**: `select(options: [])` 입력으로 `validateFieldOptions`를 호출한다
- **결과**:
  - `ADM-SET-98.1` 빈 선택지 실패 사유를 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-99</code></strong> <code>[unit]</code> 조건부 필드의 분기 객체가 비어 있으면 거절한다</summary>

- **전제**: 컬렉션 키 목록 `["posts", "authors"]`가 있다
- **행동**: `conditional(options: {})` 입력으로 `validateFieldOptions`를 호출한다
- **결과**:
  - `ADM-SET-99.1` 빈 분기 실패 사유를 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-100</code></strong> <code>[unit]</code> 관계 필드가 존재하지 않는 컬렉션을 가리키면 거절한다</summary>

- **전제**: 컬렉션 키 목록 `["posts", "authors"]`가 있다
- **행동**: `relation(to: "missing")` 입력으로 `validateFieldOptions`를 호출한다
- **결과**:
  - `ADM-SET-100.1` 없는 관계 대상 실패 사유를 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-92</code></strong> <code>[unit]</code> 기존 선택 필드에 선택지가 비어 있으면 이름만 고쳐 저장하려 해도 거절한다</summary>

- **전제**: 기존 `select` 필드(`options: []`)가 있다
- **행동**: 이름만 수정한 초안에 대해 `validateFieldOptions`를 호출한다
- **결과**:
  - `ADM-SET-92.1` 빈 선택지 실패 사유를 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-101</code></strong> <code>[unit]</code> 기존 조건부 필드에 분기가 비어 있으면 이름만 고쳐 저장하려 해도 거절한다</summary>

- **전제**: 기존 `conditional` 필드(`options: {}`)가 있다
- **행동**: 이름만 수정한 초안에 대해 `validateFieldOptions`를 호출한다
- **결과**:
  - `ADM-SET-101.1` 빈 분기 실패 사유를 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-74</code></strong> <code>[unit]</code> 최상위 필드 순서 이동 계산은 원본 스키마를 바꾸지 않고 새 순서의 컬렉션 맵을 돌려준다</summary>

- **전제**: `posts`(최상위 필드 `title`, `kind`, `hero`)가 담긴 컬렉션 맵이 있다
- **행동**: `kind`를 한 칸 위로 옮기는 `moveField`를 호출한다
- **결과**:
  - `ADM-SET-74.1` 반환된 `posts.fields`의 키 순서가 `["kind", "title", "hero"]`이다
  - `ADM-SET-74.2` 원본 컬렉션 맵은 변경되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-94</code></strong> <code>[unit]</code> 조건부 분기 순서 이동 계산은 원본 스키마를 바꾸지 않고 기존 하위 필드를 보존한다</summary>

- **전제**: `posts`의 조건부 필드 `hero`(분기 `영상`{`url`, `source`}, `그림`{`file`})가 담긴 컬렉션 맵이 있다
- **행동**: `그림` 분기를 한 칸 위로 옮기는 `moveBranch`를 호출한다
- **결과**:
  - `ADM-SET-94.1` 반환된 `hero.options`의 분기 키 순서가 `["그림", "영상"]`이고 `영상`의 `url`·`source`와 `그림`의 `file`이 그대로 유지된다
  - `ADM-SET-94.2` 원본 컬렉션 맵은 변경되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-95</code></strong> <code>[unit]</code> 조건부 하위 필드 순서 이동 계산은 원본 스키마를 바꾸지 않고 새 순서를 돌려준다</summary>

- **전제**: `posts`의 조건부 필드 `hero`의 `영상` 분기(하위 필드 `url`, `source`)가 담긴 컬렉션 맵이 있다
- **행동**: `source`를 한 칸 위로 옮기는 `moveSubfield`를 호출한다
- **결과**:
  - `ADM-SET-95.1` 반환된 `hero.options.영상.fields`의 키 순서가 `["source", "url"]`이다
  - `ADM-SET-95.2` 원본 컬렉션 맵은 변경되지 않는다

</details>

<details>
<summary><strong><code>ADM-SET-91</code></strong> <code>[unit]</code> 조건부 분기가 하나뿐이면 분기 삭제 계산이 기존 분기를 유지한다</summary>

- **전제**: `posts`의 조건부 필드 `hero`에 분기 `영상` 하나만 있다
- **행동**: `영상` 분기 삭제 함수를 호출한다
- **결과**:
  - `ADM-SET-91.1` 반환된 `hero.options`에 `영상` 분기가 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-SET-75</code></strong> <code>[unit]</code> 컬렉션 역참조 계산은 최상위 관계 필드와 조건부 하위 관계 필드를 모두 찾아 돌려준다</summary>

- **전제**: `posts`의 최상위 관계 필드 `author`와 `pages`의 조건부 하위 관계 필드 `blocks.card.writer`가 모두 `authors`를 가리키는 컬렉션 맵이 있다
- **행동**: `authors`에 대해 역참조 계산 함수를 호출한다
- **결과**:
  - `ADM-SET-75.1` `posts.author`와 `pages.blocks.card.writer` 두 참조 경로가 모두 반환된다

</details>

<details>
<summary><strong><code>ADM-SET-76</code></strong> <code>[unit]</code> 충돌 뒤 텍스트 필드 수정 병합은 바꾼 이름만 적용하고 서버의 최대 글자 변경을 보존한다</summary>

- **전제**: 최초 기준 `text` 필드(`label: "제목", max: 80`)에서 이름만 `"글 제목"`으로 바꿨고, 최신 스키마에서는 `max`가 `200`으로 바뀌어 있다
- **행동**: `mergeFieldEdit`를 호출한다
- **결과**:
  - `ADM-SET-76.1` 병합 결과의 `label`이 `"글 제목"`이고 `max`가 서버의 `200`을 유지한다

</details>

<details>
<summary><strong><code>ADM-SET-96</code></strong> <code>[unit]</code> 충돌 뒤 조건부 분기 병합은 분기 증감과 상대 순서를 반영하고 서버의 삭제·선추가 분기와 하위 필드를 보존한다</summary>

- **전제**: 최초 기준 `conditional` 필드(분기 `image`, `banner`, `video`)에서 `banner`를 `image` 앞으로 옮기고 `quote`를 추가했으며, 최신 스키마에서는 `video`가 삭제되고 `embed`와 하위 필드 `text`를 가진 `quote`가 먼저 추가되었다
- **행동**: `mergeFieldEdit`를 호출한다
- **결과**:
  - `ADM-SET-96.1` 병합 결과의 분기 순서가 `["banner", "image", "embed", "quote"]`이고 서버에서 지운 `video`를 되살리지 않는다
  - `ADM-SET-96.2` 서버에 먼저 추가된 `quote` 분기의 하위 필드 `text`가 덮어쓰이지 않고 그대로 보존된다

</details>

<details>
<summary><strong><code>ADM-SET-88</code></strong> <code>[unit]</code> 충돌 뒤 수정 병합은 고정 구조의 여러 개 속성이 바뀐 필드를 거절한다</summary>

- **전제**: 최초 기준에서는 `many`가 생략된 `select` 필드였으나 최신 스키마에서는 `many: true`로 바뀌어 있다
- **행동**: 이름만 수정한 초안으로 `mergeFieldEdit`를 호출한다
- **결과**:
  - `ADM-SET-88.1` 고정 구조 변경 오류를 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-102</code></strong> <code>[unit]</code> 충돌 뒤 수정 병합은 최신 스키마에서 이미 삭제된 최상위 필드를 거절한다</summary>

- **전제**: 편집하던 최상위 필드가 최신 스키마에서 삭제되어 있다
- **행동**: `mergeFieldEdit`를 호출한다
- **결과**:
  - `ADM-SET-102.1` 대상 없음 오류를 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-103</code></strong> <code>[unit]</code> 충돌 뒤 수정 병합은 상위 조건부 분기가 이미 삭제된 하위 필드를 거절한다</summary>

- **전제**: 하위 필드를 편집하던 상위 조건부 분기(`video`)가 최신 스키마에서 삭제되어 있다
- **행동**: 해당 하위 필드 경로로 `mergeFieldEdit`를 호출한다
- **결과**:
  - `ADM-SET-103.1` 대상 없음 오류를 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-93</code></strong> <code>[unit]</code> 충돌 뒤 컬렉션 생성 키 재검증은 최신 스키마에 이미 선점된 컬렉션 키를 거절한다</summary>

- **전제**: 최신 스키마에 컬렉션 키 `"notices"`가 이미 선점되어 있다
- **행동**: 최신 스키마 기준으로 `"notices"`에 대해 컬렉션 생성 키 검증을 호출한다
- **결과**:
  - `ADM-SET-93.1` 중복 키 오류를 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-104</code></strong> <code>[unit]</code> 충돌 뒤 필드 생성 키 재검증은 최신 스키마에 이미 선점된 필드 키를 거절한다</summary>

- **전제**: 최신 스키마의 `posts` 컬렉션에 필드 키 `"summary"`가 이미 선점되어 있다
- **행동**: 최신 스키마 기준으로 `"summary"`에 대해 필드 생성 키 검증을 호출한다
- **결과**:
  - `ADM-SET-104.1` 중복 키 오류를 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-97</code></strong> <code>[unit]</code> 충돌 뒤 삭제 분기 범위 검증은 그 사이 하위 필드가 추가된 분기의 삭제 범위 확대를 감지한다</summary>

- **전제**: 최초 확인 시점에는 빈 분기였던 `"empty"`를 삭제하려 했으나, 최신 스키마의 `"empty"` 분기에 하위 필드 `"note"`가 추가되어 있다
- **행동**: 분기 삭제 범위 변경 검증 함수를 호출한다
- **결과**:
  - `ADM-SET-97.1` 삭제 범위가 확대되어 재확인이 필요하다는 결과를 돌려준다

</details>

<details>
<summary><strong><code>ADM-SET-115</code></strong> <code>[unit]</code> 언어 충돌 3-way 병합은 보조 언어 상대 순서와 서버 증감을 함께 보존하고 서버 원문 변경과 사용자 제거가 충돌하면 서버 원문을 유지한다</summary>

- **전제**: ① 기준 `["ko", "en", "ja"]`에서 서버가 `fr`을 추가해 `["ko", "en", "ja", "fr"]`이 되고 사용자는 `ja`를 `en` 앞으로 옮겨 `["ko", "ja", "en"]`을 만든 경우, ② 기준 `["ko", "en", "ja"]`에서 서버가 `en`을 원문으로 올려 `["en", "ko", "ja"]`가 되고 사용자는 `en`을 제거하고 `ja`를 원문으로 올려 `["ja", "ko"]`를 만든 경우, ③ 기준 `["ko", "en"]`에서 서버가 `en`을 제거해 `["ko"]`가 되고 사용자는 `ja`를 추가해 `["ko", "en", "ja"]`를 만든 경우가 각각 주어진다
- **행동**: 세 경우에 대해 언어 3-way 병합 함수를 호출한다
- **결과**:
  - `ADM-SET-115.1` 첫 번째 경우의 병합 결과가 `["ko", "ja", "en", "fr"]`이다
  - `ADM-SET-115.2` 두 번째 경우의 병합 결과가 서버 최신 원문 `en`을 유지한 `["en", "ja", "ko"]`이고 원문 충돌 플래그가 참이다
  - `ADM-SET-115.3` 세 번째 경우의 병합 결과가 서버에서 삭제된 `en`을 되살리지 않은 `["ko", "ja"]`이다

</details>
