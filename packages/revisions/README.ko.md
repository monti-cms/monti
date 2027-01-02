# `@monti-cms/revisions`

Monti의 글 발행 이력 플러그인 패키지입니다. 서버 플러그인과 관리자 화면(`./admin`)을 함께 제공합니다.

전용 PostgreSQL `revisions` 스키마 마이그레이션(`0001-initial`), `onEvent` 기반 자동 스냅샷 기록·정리, 그리고 표준 Monti Operation 4종(`revisions.list`, `revisions.get`, `revisions.delete`, `revisions.restore`)을 등록합니다. 플러그인을 등록하면 별도 배선 없이 `@monti-cms/cli`, `@monti-cms/http`, `@monti-cms/ai`, `monti.dryRun`, `monti.spec()`에서 같은 작업이 자동으로 동작합니다.

## 사용법

### 1. 플러그인 등록

```ts
import { migrateMonti, startMonti } from "@monti-cms/core";
import { revisions } from "@monti-cms/revisions";

const config = {
	name: "내 블로그",
	plugins: [
		revisions({
			maxPerLocale: 50,
			onError(error, event) {
				console.error("이력 기록 실패", event.operation, error);
			},
		}),
	],
};

await migrateMonti({ db, schema, config });
const monti = startMonti({ db, schema, config, schemaFile, configFile });
```

### 2. 이력 조회·삭제·복원

```ts
import { revisionsOf } from "@monti-cms/revisions";

const rev = revisionsOf(monti);

// 단기 스크립트나 테스트에서는 flushEvents()로 비동기 이력 기록 완료를 기다립니다
// 의도적으로 발행할 저장된 작업본을 읽고 확인합니다. 충돌이 나면 비교 버전을 임의로 갱신하지 않습니다.
const reviewed = await monti.entries.get({ id: postId, locale: "ko", draft: true });
await monti.entries.publish({
	id: reviewed.id,
	locale: reviewed.locale,
	expected_updated_at: reviewed.updated_at.toISOString(),
	expected_published:
		reviewed.published_at === null || reviewed.published_updated_at === null
			? null
			: {
					updated_at: reviewed.published_updated_at.toISOString(),
					published_at: reviewed.published_at.toISOString(),
				},
});
await monti.flushEvents();

const { items, total } = await rev.list({ entry_id: postId, locale: "ko" });
const detail = await rev.get({ id: items[0].id });

// 롤백되는 트랜잭션으로 복원 결과와 경고 미리 확인
const preview = await monti.dryRun((tx) => revisionsOf(tx).restore({ id: detail.id }));

// 현재 작업본(draft)에만 복원 (발행본은 그대로 유지)
const { entry, revision, warnings } = await rev.restore({
	id: detail.id,
	expected_updated_at: currentDraft.updated_at.toISOString(),
});

// 단건 이력 삭제
await rev.delete({ id: detail.id });
```

### 3. 관리자에 이력 화면 추가

`@monti-cms/revisions/admin`의 기본 내보내기를 `<MontiAdmin />`에 건네고, 관리자 스타일 뒤에 이 패키지의 스타일을 불러옵니다.

```tsx
import { MontiAdmin } from "@monti-cms/admin";
import revisionsAdmin from "@monti-cms/revisions/admin";

export const Admin = () => <MontiAdmin plugins={[revisionsAdmin]} />;
```

```css
@import "@monti-cms/admin/styles.css";
@import "@monti-cms/revisions/admin.css";
```

저장된 글의 편집기에서 상태 줄의 `이력` 단추(이력 개수 표시)나 발행 메뉴의 `발행 이력`을 누르면 전체 화면 이력 모드가 열립니다. 이력을 문서 그대로 읽고, 현재 작업본과 달라진 곳과 원본을 오가며 보고, 작업본으로 복원하거나 삭제할 수 있습니다.

`pnpm --filter @monti-cms/revisions dev`는 서버 없이 메모리 데이터로 이 화면을 띄웁니다(`?scenario=default|extreme|empty`).

## 동작 규칙

- **기록 시점**: 커밋된 `entries.publish`마다 `(entry_id, locale)`별 스냅샷을 순차 버전 번호(`1, 2, ...`)로 기록합니다. 초안 수정(`entries.update`), 발행 취소(`entries.unpublish`), 참조 교체(`entries.replaceReferences`), 플러그인 설치 전 기존 발행본은 새 이력을 만들지 않습니다.
- **보관 한도 (`maxPerLocale`)**: 기본 무제한이며 `1..2_147_483_647` 정수를 지정하면 최신 `N`개만 남기고 오래된 버전부터 자동 삭제합니다(버전 번호는 계속 증가).
- **자동 정리**: 언어 제거(`entries.removeLocale`), 글·폴더 영구 삭제(`trash.delete`), 컬렉션 제거(`schema.update`) 시 사라진 대상의 이력을 자동 정리합니다. 휴지통 이동(`trash.move`)과 `schema.locales`에서 언어 제외 시에는 이력을 유지합니다.
- **안전한 복원 (`revisions.restore`)**: `ctx.core.entries.update`로 활성 작업본에만 저장합니다. 스키마에서 사라진 필드·분기(`dropped_field`), 타입·제약 불일치 필드(`incompatible_field`), 휴지통·삭제·대상 불일치 참조(`dropped_reference`, 본문 블록은 유지하고 깨진 `attrs.mediaId`만 제거)를 보정하고, 본문 불일치·부재(`incompatible_body`, `body_unchanged`)나 슬러그 충돌(`slug_conflict`) 시에는 현재 작업본의 본문·슬러그를 유지합니다.

## 공개 API

- `revisions(options?)`: 코어 서버 플러그인(`name: "@monti-cms/revisions"`).
- `revisionsOf(monti | tx)`: `list`, `get`, `delete`, `restore`를 타입 안전하게 꺼내는 보조 함수(`monti.dryRun`에서는 `delete`·`restore`만 노출).
- `@monti-cms/revisions/admin`(기본 내보내기 `revisionsAdmin`), `@monti-cms/revisions/admin.css`: 관리자 UI 플러그인과 스타일. 선택 peer 의존성 `@monti-cms/admin`, `@monti-cms/ui`, `@tanstack/react-query`, `lucide-react`, `react`, `react-dom`이 필요합니다.
