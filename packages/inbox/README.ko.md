# `@monti-cms/inbox`

Monti의 개인 스크랩·아카이빙 플러그인 패키지입니다.

전용 PostgreSQL `inbox` 스키마 마이그레이션(`0001-initial`), `onEvent` 기반 글 연결 자동 정리, 그리고 표준 Monti Operation 8종(`inbox.list`, `inbox.get`, `inbox.tags`, `inbox.create`, `inbox.update`, `inbox.delete`, `inbox.promote`, `inbox.fetchLink`)을 등록합니다. 플러그인을 등록하면 별도 배선 없이 `@monti-cms/cli`, `@monti-cms/http`, `@monti-cms/ai`, `monti.transaction`, `monti.dryRun`, `monti.spec()`에서 같은 작업이 자동으로 동작합니다.

## 사용법

### 1. 플러그인 등록

```ts
import { migrateMonti, startMonti } from "@monti-cms/core";
import { inbox } from "@monti-cms/inbox";

const config = {
	name: "내 블로그",
	plugins: [
		inbox({
			onError(error, event) {
				console.error("인박스 글 연결 정리 실패", event.operation, error);
			},
		}),
	],
};

await migrateMonti({ db, schema, config });
const monti = startMonti({ db, schema, config, schemaFile, configFile });
```

### 2. 조각 수집·조회·수정·초안 승격

```ts
import { inboxOf } from "@monti-cms/inbox";

const items = inboxOf(monti);

// SSRF 방어를 거쳐 외부 URL의 <head> 메타데이터 미리보기 조회
const link = await items.fetchLink({ url: "https://example.com/article" });

// 조각 저장 (제목·링크·Doc 본문 중 하나 이상 필요)
const saved = await items.create({
	title: link.title ?? "읽기 메모",
	link,
	tags: ["리서치", "설계"],
});

// 목록·상세·태그 집계 조회
const { items: openItems, total } = await items.list({ status: "inbox", tag: "리서치" });
const detail = await items.get({ id: saved.id });
const tagCounts = await items.tags({ status: "inbox" });

// 단건 수정(낙관적 잠금 지원) 및 다건 보관 전환
await items.update({
	id: saved.id,
	tags: ["리서치"],
	expected_updated_at: detail.updated_at.toISOString(),
});
// 목록 맨 앞에 고정 (보관하거나 승격하면 저절로 풀림)
await items.update({ id: saved.id, pinned: true });
await items.update({ ids: [saved.id], status: "archived" });

// 글에 연결하고 그 글에 이미 썼다고 표시 (`used`를 생략하면 저장된 표시를 그대로 둠)
await items.update({ id: saved.id, entries: [{ collection: "posts", entry_id: postId, used: true }] });

// 1~50개 조각을 새 초안으로 승격 (dryRun 미리보기 지원)
const preview = await monti.dryRun((tx) =>
	inboxOf(tx).promote({ ids: [saved.id], collection: "posts", locale: "ko" }),
);
const { entry, warnings } = await items.promote({
	ids: [saved.id],
	collection: "posts",
	locale: "ko",
});

// 단건 또는 다건 영구 삭제
await items.delete({ ids: [saved.id] });
```

### 3. 어드민 UI 플러그인 연결

```tsx
import "@monti-cms/admin/styles.css";
import "@monti-cms/inbox/admin.css";
import { MontiAdmin } from "@monti-cms/admin";
import inboxAdmin, { createInboxAdminPlugin } from "@monti-cms/inbox/admin";

// 기본 미디어 폴더("inbox") 사용
<MontiAdmin baseUrl="/api/monti" plugins={[inboxAdmin]} />;

// 인박스 업로드용 최상위 미디어 폴더 이름 변경
<MontiAdmin baseUrl="/api/monti" plugins={[createInboxAdminPlugin({ mediaFolder: "scraps" })]} />;
```

개발 중 메모리 데모 프리뷰(`http://localhost:5176`)를 바로 띄워 확인할 수 있습니다.

```bash
pnpm --filter @monti-cms/inbox dev
```

## 동작 규칙

- **발행 전제가 없는 가벼운 조각 (`inbox.items`, `inbox.item_entries`)**: `slug`, `locale`, 발행 상태 없이 링크·메모·이미지를 자유롭게 수집합니다. 본문은 코어 `Doc` 규격을 사용하며 미디어 참조는 `media_uses`(`source_kind: "inbox"`)로 동기화됩니다.
- **고정 (`pinned`, `pinned_at`)**: 고정한 조각은 `sort`와 상관없이 최근에 고정한 차례로 `inbox.list`의 맨 앞에 옵니다. 단건·다건 수정이나 승격으로 보관하면 고정이 풀리고, 보관한 조각을 고정하려 하면 `BAD_REQUEST`로 거절합니다.
- **글에 쓴 표시 (`entries[].used`, `used_at`)**: 조각을 그 글에 쓴 시각을 연결마다 따로 남깁니다. `used: true`는 처음 표시한 시각을 지키고, `used: false`는 표시를 지우며, 생략하면 저장된 표시를 그대로 둡니다. 어느 쪽이든 연결은 남고, 표시가 실제로 바뀔 때만 `updated_at`이 갱신됩니다.
- **자동 연결 정리**: 글·폴더 영구 삭제(`trash.delete`)나 컬렉션 제거(`schema.update`) 시 `onEvent`로 사라진 글의 `inbox.item_entries` 연결만 정리하고 조각 자체는 유지합니다. 휴지통 이동(`trash.move`) 중에는 연결을 유지합니다.
- **안전한 초안 승격 (`inbox.promote`)**: 1~50개 조각을 전달 순서대로 합쳐 `ctx.core.entries.create`로 새 초안을 만듭니다. 블록 ID를 새로 발급하고 조각별 각주 ID 충돌을 재매핑하며, 본문에 같은 주소의 링크가 이미 있으면 링크 문단을 따로 더하지 않습니다. 비활성 미디어 참조는 제거(`dropped_reference`)하고 현재 스키마와 맞지 않는 블록을 가진 조각은 해당 조각만 건너뛰고(`incompatible_body`) 원래 상태를 유지합니다.
- **SSRF 방어 링크 미리보기 (`inbox.fetchLink`)**: 매 홉(최대 3회 리다이렉트)마다 DNS 응답을 검사해 검증된 공개 IP로 직접 연결하면서 원래 `Host`와 TLS SNI·인증서 검증을 유지합니다. 전체 체인 누적 시간 제한과 압축 해제 크기 상한을 적용하며 `<head>` 메타데이터만 파싱합니다.

## 공개 API

- `inbox(options?)`: 코어 서버 플러그인(`name: "@monti-cms/inbox"`).
- `inboxOf(monti | tx)`: `Monti`에서는 8종 전체, `monti.transaction`에서는 `fetchLink`를 뺀 7종, `monti.dryRun`에서는 쓰기 4종(`create`, `update`, `delete`, `promote`)만 타입 안전하게 노출하는 보조 함수.
- `@monti-cms/inbox/admin`: 사이드바 `인박스` 페이지(`고정됨`·`기타`로 나뉘는 메이슨리·리스트 보기, 상단 옴니바 수집, 가로형 링크 카드, 앞뒤 조각으로 넘기는 높이가 일정한 두 구역 상세 모달, 다중 선택 일괄 막대, 읽으며 글감을 모아 초안 하나로 만드는 초안 바구니), 글 편집기 상태 줄 `자료` 패널(연결한 조각을 본문에 넣고 읽고 사용함으로 표시하며, 쓴 조각은 접을 수 있는 `사용함`에 모임. 본문에 넣으면 저절로 사용함으로 표시. 저장하지 않은 새 글에서는 연결을 브라우저에 담아 두었다가 첫 저장 때 잇고, 저장하지 않고 떠나면 버림), `/인박스` 슬래시 명령, 미디어 `쓰는 곳` 연결을 등록하는 기본 `inboxAdmin` 및 `createInboxAdminPlugin({ mediaFolder? })`. 스타일은 `@monti-cms/admin/styles.css`와 함께 `@monti-cms/inbox/admin.css`를 불러옵니다.
