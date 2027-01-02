# `@monti-cms/inbox` 개발 기준

상태: 합의 완료 (2027-01-01).

이 문서는 `@monti-cms/inbox`(`packages/inbox`)를 개발할 때 따르는 유일한 기준이다. 코어의 계약(`Operation`, `Plugin`, `ctx.core`, `onEvent`, `flushEvents`, `transaction`, `dryRun`, `validateDoc`, `MigrationDb`, `MontiError`)은 [core.md](core.md)를, 어드민 화면 확장 계약(`defineAdminPlugin`, `AdminPluginApi`, `AdminPluginContext`, `pages`, `statusBar`)은 [admin.md](admin.md)를 따른다.

## 1. 경계와 원칙

판단 기준은 하나다. **"글로 쓰기 전의 자료·링크·아이디어·사진을 발행 부담 없이 수집·정리하고, 글 초안으로 연결·승격하는 최소 서버 플러그인과 어드민 UI를 만드는 데 필요한가?"**

**`inbox`가 하는 일**
- **코어 서버 플러그인 (`inbox(options?)`, `.`)**:
  - `monti.config.ts`에 `plugins: [inbox()]` 한 줄로 전용 PostgreSQL `inbox` 스키마 마이그레이션(`0001-initial`), 이벤트 기반 연결 정리(`onEvent`), 그리고 Operation 8종(`inbox.list`, `inbox.get`, `inbox.tags`, `inbox.create`, `inbox.update`, `inbox.delete`, `inbox.promote`, `inbox.fetchLink`)을 엔진에 등록한다.
  - 추가 배선 없이 `@monti-cms/cli`, `@monti-cms/http`, `@monti-cms/ai`, `monti.spec()`에서 모두 같은 파이프라인으로 동작한다.
- **하나의 조각 모델**:
  - 개발자의 링크·영상·메모와 디자이너의 사진·레퍼런스를 별도 타입으로 나누지 않고 하나의 조각(`InboxItem`)으로 다룬다.
  - 본문(`body`)은 코어의 리치 텍스트 규격(`Doc`)을 그대로 써서 메모·인용·코드·이미지·파일 블록을 한 모델에 담는다. `title`·`link`·`body` 중 최소 하나만 있으면 저장할 수 있다.
  - 발행 상태(`draft`/`published`), 슬러그, 다국어(`locales`)를 두지 않고, 미정리(`"inbox"`)와 보관(`"archived"`) 두 상태와 태그(`tags`)만으로 가볍게 정리한다.
- **링크 미리보기 조회 (`inbox.fetchLink`, `defineEffect`)**:
  - DB 트랜잭션 밖에서 외부 URL의 제목·설명·OG 이미지·사이트명을 읽어 돌려준다. 저장(`inbox.create`)과 분리되어 있어 미리보기가 실패하거나 느려도 URL만으로 바로 저장할 수 있다.
- **초안 승격과 글 연결 (`inbox.promote`, `onEvent`)**:
  - 조각 1개 이상을 선택해 `ctx.core.entries.create`로 대상 컬렉션 초안을 만들고, 원본 조각들과 새 글의 연결(`inbox.item_entries`) 기록 및 선택적 보관 처리까지 한 트랜잭션으로 처리한다.
  - `trash.delete`·`schema.update` 이벤트에 맞춰 영구 삭제된 글·컬렉션의 연결 행을 직렬 큐에서 정리한다(`monti.flushEvents()` 지원).
- **타입 안전 헬퍼 (`inboxOf`)**: `monti`, `monti.transaction`의 `tx`, `monti.dryRun`의 `tx`에서 각 실행 문맥이 노출하는 `inbox` 리소스 클라이언트를 타입 안전하게 꺼낸다.
- **코어 미디어 사용처 색인 연동 (`media_uses`)**:
  - 조각 생성·본문 수정·삭제 시 코어가 플러그인에 공개하는 `media_uses` 도우미(`source_kind: "inbox"`, `field_path: "body"`)로 본문 미디어 참조를 같은 트랜잭션에 동기화한다. 미디어 라이브러리 상세 화면에서도 인박스 사용처를 확인할 수 있다.
- **어드민 UI 플러그인 (`./admin` · `./admin.css`)**:
  - 서버 코드를 브라우저 번들에 섞지 않도록 분리된 `./admin` 서브패스(`createInboxAdminPlugin(options?)`, `export default inboxAdmin`)에서 `defineAdminPlugin({ name: "inbox", pages: [...], statusBar: [...] })`를 제공한다.
  - **사이드바 `인박스` 페이지**: 상단 퀵 캡처(URL 붙여넣기 자동 미리보기 · 한 줄 메모 · 이미지/파일 드롭), 리스트 ↔ 그리드(무드보드) 보기 전환, 태그·상태·유형·검색 필터, `Doc` 편집·상세 보기, 다중 선택 보관·삭제·초안 승격을 제공한다. 인박스에서 올린 파일은 코어 `media`의 전용 폴더(`mediaFolder` 옵션, 기본 `"inbox"`)로 자동 정리한다.
  - **편집기 하단 상태 줄 `자료` 팝업**: 현재 글에 연결된 조각 확인과 인박스 빠른 검색·연결/해제를 제공한다.

**`inbox`가 하지 않는 일**
- 발행(`draft`/`published`), 슬러그, 다국어 번역 추적(그 역할은 코어 `entries`가 맡는다).
- 별도 파일 저장소나 자체 미디어 테이블(코어 `media`와 `storage`를 그대로 재사용한다).
- 코어 `trash` 편입 및 조각 삭제 시 미디어 파일 자동 삭제(인박스 항목은 보관 `"archived"`와 직접 삭제 `inbox.delete`로 다루며, 첨부 미디어는 다른 글·조각에서 재사용할 수 있도록 유지한다).
- URL 본문 전체 크롤링·PDF 파싱·동영상 다운로드(`inbox.fetchLink`는 HTML `<head>` 메타데이터 추출에 한정한다).
- AI 요약·시각 색인·임베딩 벡터 검색·주도적 봇 알림·외부 캡처용 Bearer 토큰 인증(9절 추후 확장).

## 2. 공개 API

```ts
import type {
	Doc,
	DocIssue,
	Entry,
	ListResult,
	Monti,
	MontiEvent,
	MontiTransactionClient,
	MontiWriteClient,
	Plugin,
} from "@monti-cms/core";

export type InboxStatus = "inbox" | "archived";

export interface InboxPluginOptions {
	/** `onEvent` 정리 중 오류가 났을 때 호출하는 콜백(생략하면 오류를 격리해 무시한다). */
	onError?: (error: unknown, event: MontiEvent) => void;
}

export interface InboxLink {
	url: string;
	title: string | null;
	description: string | null;
	image: string | null;
	site_name: string | null;
}

export interface InboxEntryLink {
	collection: string;
	entry_id: string;
	/** 이 글에 썼다고 표시한 시각. 아직 쓰지 않았으면 `null`. 글마다 따로 남는다. */
	used_at: Date | null;
}

export interface InboxEntryLinkInput {
	collection: string;
	entry_id: string;
	/** 이 글에 썼는지. 생략하면 저장된 표시를 그대로 둔다(새 연결이면 쓰지 않은 것이다). */
	used?: boolean;
}

export interface InboxTagCount {
	tag: string;
	count: number;
}

export interface InboxItemSummary {
	id: string;
	title: string | null;
	link: InboxLink | null;
	/** 본문(`body`) 텍스트 앞부분 발췌(최대 200자). 본문에 적힌 `link.url`은 뺀다. 남는 텍스트가 없으면 `null`. */
	excerpt: string | null;
	/** 본문(`body`) 블록 트리에서 `attrs.mediaId`를 가진 첫 `image` 블록의 미디어 ID. 없으면 `null`. */
	preview_media_id: string | null;
	has_body: boolean;
	tags: string[];
	status: InboxStatus;
	/** 위로 고정한 시각. 고정하지 않았거나 보관한 조각은 `null`이다. */
	pinned_at: Date | null;
	entries: InboxEntryLink[];
	created_at: Date;
	updated_at: Date;
}

export interface InboxItem extends InboxItemSummary {
	/** 리치 텍스트 본문. 본문이 없으면 키를 생략한다. */
	body?: Doc;
}

export interface InboxListInput {
	status?: InboxStatus;
	tag?: string;
	search?: string;
	has_link?: boolean;
	has_media?: boolean;
	/** 특정 글에 연결된 조각만 조회할 때 `collection`과 함께 지정한다. */
	collection?: string;
	entry_id?: string;
	sort?: "created_at" | "updated_at";
	order?: "asc" | "desc";
	limit?: number;
	offset?: number;
}

export interface InboxTagsInput {
	status?: InboxStatus;
}

export interface InboxCreateInput {
	title?: string | null;
	link?: {
		url: string;
		title?: string | null;
		description?: string | null;
		image?: string | null;
		site_name?: string | null;
	} | null;
	body?: Doc | null;
	tags?: string[];
	status?: InboxStatus;
	/** 목록 맨 앞에 고정할지. 보관한 조각은 고정할 수 없다. */
	pinned?: boolean;
	entries?: InboxEntryLinkInput[];
}

export type InboxUpdateInput =
	| {
			id: string;
			title?: string | null;
			link?: InboxCreateInput["link"];
			body?: Doc | null;
			tags?: string[];
			status?: InboxStatus;
			pinned?: boolean;
			entries?: InboxEntryLinkInput[];
			expected_updated_at?: string;
	  }
	| {
			/** 일괄 상태를 바꿀 조각 ID 목록(1~100개, 중복 제거). 하나라도 없으면 전체 거절한다. */
			ids: string[];
			status: InboxStatus;
	  };

export type InboxDeleteInput =
	| { id: string }
	| {
			/** 일괄 삭제할 조각 ID 목록(1~100개, 중복 제거). 하나라도 없으면 전체 거절한다. */
			ids: string[];
	  };

export interface InboxPromoteInput {
	/** 승격할 조각 ID 목록(1~50개, 중복 불가, 전달 순서대로 병합). */
	ids: string[];
	collection: string;
	locale: string;
	slug?: string | null;
	folder_id?: string | null;
	fields?: Record<string, unknown>;
	/** 직접 작성한 초안 본문. 생략하고 대상 컬렉션에 `body: true`면 선택 조각을 합쳐 만든다. */
	body?: Doc;
	/** 승격한 조각을 `"archived"`로 바꿀지 여부(기본 `true`). 본문이 호환되지 않아 건너뛴 조각은 자동 보관하지 않는다. */
	archive?: boolean;
}

export type PromoteWarning =
	| { kind: "dropped_body" }
	| { kind: "dropped_reference"; item_id: string; path: "body"; refId: string }
	| { kind: "incompatible_body"; item_id: string; issues: DocIssue[] };

export interface PromoteResult {
	entry: Entry;
	items: InboxItemSummary[];
	warnings: PromoteWarning[];
}

export interface FetchLinkInput {
	url: string;
}

export interface InboxClient {
	list(input?: InboxListInput): Promise<ListResult<InboxItemSummary>>;
	get(input: { id: string }): Promise<InboxItem>;
	tags(input?: InboxTagsInput): Promise<InboxTagCount[]>;
	create(input: InboxCreateInput): Promise<InboxItem>;
	update(input: Extract<InboxUpdateInput, { id: string }>): Promise<InboxItem>;
	update(input: Extract<InboxUpdateInput, { ids: string[] }>): Promise<InboxItemSummary[]>;
	update(input: InboxUpdateInput): Promise<InboxItem | InboxItemSummary[]>;
	delete(input: InboxDeleteInput): Promise<void>;
	promote(input: InboxPromoteInput): Promise<PromoteResult>;
	fetchLink(input: FetchLinkInput): Promise<InboxLink>;
}

export type InboxTransactionClient = Omit<InboxClient, "fetchLink">;
export type InboxDryRunClient = Pick<InboxClient, "create" | "update" | "delete" | "promote">;

export function inbox(options?: InboxPluginOptions): Plugin;
export function inboxOf(monti: Monti): InboxClient;
export function inboxOf(tx: MontiTransactionClient<any>): InboxTransactionClient;
export function inboxOf(tx: MontiWriteClient<any>): InboxDryRunClient;
```

```ts
// `./admin` 서브패스 (`@monti-cms/inbox/admin`)
import type { AdminPlugin } from "@monti-cms/admin";

export interface InboxAdminPluginOptions {
	/** 인박스에서 올린 미디어를 정리할 루트 미디어 폴더 이름(앞뒤 공백 제거 후 비어 있으면 안 됨, 기본 `"inbox"`). */
	mediaFolder?: string;
}

export function createInboxAdminPlugin(options?: InboxAdminPluginOptions): AdminPlugin;
declare const inboxAdmin: AdminPlugin;
export default inboxAdmin;
```

- **조립과 이름**: `inbox()`는 `name: "@monti-cms/inbox"`로 등록된다.
- **오류 규격**: 모든 도메인 거절은 코어와 동일하게 `MontiError`(`BAD_REQUEST`, `NOT_FOUND`, `CONFLICT`)를 사용한다.
- **실행 문맥별 `inboxOf`**: 코어 엔진은 `transaction`에서 `effect`를 숨기고 `dryRun`에서 `read`·`effect`를 숨기므로([core.md](core.md) 3.2절), `inboxOf`도 `revisionsOf`와 동일하게 3개 오버로드로 정확한 메서드 집합만 노출한다(실제 구현에서는 `revisions`처럼 제네릭/구조 타입으로 `noExplicitAny`를 지킨다).

## 3. 데이터베이스 구조 (`inbox` 스키마)

`@monti-cms/inbox` 마이그레이션(`0001-initial`)은 `search_path`를 변경하지 않고 스키마 한정 이름만 사용해 PostgreSQL `inbox` 스키마에 테이블 2개를 만든다. 시각 기본값은 밀리초 반올림 불일치를 막기 위해 `date_trunc('milliseconds', now())`를 사용한다([revisions.md](revisions.md)와 동일).

| 테이블 | 열 정의와 제약 |
|---|---|
| `inbox.items` | `id uuid PRIMARY KEY`, `title text`, `link_url text`, `link_title text`, `link_description text`, `link_image text`, `link_site_name text`, `body jsonb`, `tags text[] NOT NULL DEFAULT '{}'`, `status text NOT NULL DEFAULT 'inbox' CHECK (status IN ('inbox', 'archived'))`, `pinned_at timestamptz(3)`, `created_at timestamptz(3) NOT NULL DEFAULT date_trunc('milliseconds', now())`, `updated_at timestamptz(3) NOT NULL DEFAULT date_trunc('milliseconds', now())`.<br>제약: `CHECK (title IS NOT NULL OR link_url IS NOT NULL OR body IS NOT NULL)`(빈 조각 차단), `CHECK (link_url IS NOT NULL OR (link_title IS NULL AND link_description IS NULL AND link_image IS NULL AND link_site_name IS NULL))`.<br>색인: `(status, pinned_at DESC NULLS LAST, created_at DESC, id DESC)`, `(status, pinned_at DESC NULLS LAST, updated_at DESC, id DESC)`, `GIN (tags)`. |
| `inbox.item_entries` | `item_id uuid NOT NULL REFERENCES inbox.items(id) ON DELETE CASCADE`, `collection text NOT NULL`, `entry_id uuid NOT NULL`, `used_at timestamptz(3)`, `created_at timestamptz(3) NOT NULL DEFAULT date_trunc('milliseconds', now())`, `PRIMARY KEY (item_id, collection, entry_id)`.<br>색인: `(collection, entry_id)`. |

- **동적 컬렉션 참조**: 컬렉션 테이블(`<collection>`)은 스키마 변경으로 생성·삭제되므로 `inbox.item_entries.entry_id`에는 DB 외래 키를 걸지 않고, 쓰기 시점에 원글 행을 잠그고 활성 여부를 검사한 뒤 삭제 이벤트(`onEvent`)로 고아 연결을 정리한다.

## 4. 이벤트 정리 (`onEvent`)

`revisions`와 동일하게 플러그인 인스턴스별 내부 직렬 큐에서 정리 작업을 실행하고, 그 작업 Promise를 반환해 `monti.flushEvents()`로 완료를 기다릴 수 있게 한다. 처리 중 오류는 `options.onError`로 넘기며 코어 커밋이나 다른 구독자에게 영향을 주지 않는다.

`onEvent` 콜백은 `(event, { monti })`만 받으므로 현재 스키마는 항상 `await monti.schema.get()`으로 조회한다(`revisions/events/handler.ts`와 동일한 스윕 패턴).

- **`trash.delete`**: `event.output`의 세부 모양에 의존하지 않고, 현재 스키마(`await monti.schema.get()`)의 컬렉션 목록을 순회하며 컬렉션별 독립 트랜잭션 안에서 `sql.table(collection)`에 더 이상 존재하지 않는 `entry_id` 연결 행을 삭제한다.
  - 실행 도중 컬렉션 테이블이 동시 삭제되어 PostgreSQL `42P01`(`undefined_table`)이 발생하면 컬렉션별 트랜잭션 바깥에서 잡아 무시하고 다음 컬렉션으로 넘어간다(`inbox.item_entries` 자체 누락 오류는 무시하지 않고 `onError`로 전달).
  - 연결 행이 삭제된 조각의 `updated_at`도 `max(now, prev + 1ms)`로 갱신해 열린 화면의 낙관적 잠금과 정합성을 맞춘다.
- **`schema.update`**: `await monti.schema.get()`으로 현재 남아 있는 컬렉션 집합을 구해, 그 집합에 없는 `collection`의 `inbox.item_entries` 행을 삭제하고 영향받은 조각의 `updated_at`을 갱신한다. (단, 스키마 변경 직후 같은 이름으로 다시 만든 새 컬렉션의 연결은 `inbox.item_entries`에 새 글이 이미 존재하므로 지우지 않고, `trash.delete` 스윕과 같은 `NOT EXISTS` 방식으로 정리한다.)

## 5. Operation 8종

모든 입력 Zod 스키마는 `z.toJSONSchema({ io: "input" })` 호환 형태를 유지하며, UUID 입력(`id`, `ids`, `entry_id`)은 소문자로 정규화한다(`z.uuid().overwrite((id) => id.toLowerCase())`). 최상위 `z.union`을 쓰는 `inbox.update`·`inbox.delete`는 `@monti-cms/ai`가 스키마를 병합할 때도 모델이 분기를 이해할 수 있도록 각 필드 `.describe(...)`에 단건·다건 분기 규칙을 명시한다.

| Operation | 종류 | 입력 | 반환 | 주요 거절 |
|---|---|---|---|---|
| `inbox.list` | `read` | `InboxListInput` (선택) | `ListResult<InboxItemSummary>` | 잘못된 입력·`collection`/`entry_id` 단독 지정 `BAD_REQUEST` |
| `inbox.get` | `read` | `{ id }` | `InboxItem` | 잘못된 UUID `BAD_REQUEST`, 없는 조각 `NOT_FOUND` |
| `inbox.tags` | `read` | `InboxTagsInput` (선택) | `InboxTagCount[]` | 잘못된 `status` `BAD_REQUEST` |
| `inbox.create` | `write` | `InboxCreateInput` | `InboxItem` | 빈 조각·잘못된 URL/태그/본문/비활성 참조 `BAD_REQUEST` |
| `inbox.update` | `write` | `InboxUpdateInput` (단건 `id` · 다건 `ids`) | `InboxItem \| InboxItemSummary[]` | 빈 조각·잘못된 입력 `BAD_REQUEST`, 없는 조각 `NOT_FOUND`, `expected_updated_at` 불일치 `CONFLICT` |
| `inbox.delete` | `write` | `InboxDeleteInput` (단건 `id` · 다건 `ids`) | `void` | 잘못된 UUID·빈 `ids` `BAD_REQUEST`, 없는 조각 `NOT_FOUND` |
| `inbox.promote` | `write` | `InboxPromoteInput` | `PromoteResult` | 잘못된 입력·컬렉션/언어 오류 `BAD_REQUEST`, 없는 조각 `NOT_FOUND`, 슬러그 충돌 `CONFLICT` |
| `inbox.fetchLink` | `effect` | `{ url }` | `InboxLink` | 잘못된 URL·사설 IP/차단 호스트·조회 실패·크기/시간 초과 `BAD_REQUEST` |

### 5.1 공통 입력 · 참조 검증 규칙

- **빈 조각 차단**: `title`(공백 제거 후 비어 있으면 `null`로 정규화), `link`, `body`(블록이 0개면 `null`로 정규화) 중 최소 하나는 값이 있어야 한다. `inbox.update` 결과 셋 모두 비게 되면 `BAD_REQUEST`로 거절한다.
- **URL 검증 (`link.url`, `link.image`)**: `http:` 또는 `https:` 스킴만 허용하고 제어 문자(`U+0000..U+001F`, `U+007F`)와 2,048자 초과는 `BAD_REQUEST`로 거절한다.
- **태그(`tags`)**: 각 태그는 앞뒤 공백을 제거한 1~50자 문자열(빈 문자열 `BAD_REQUEST`), 조각당 최대 30개이며 중복은 첫 등장 순서를 유지해 제거한다.
- **고정(`pinned`)**: `true`면 `pinned_at`에 지금 시각을 적고(이미 고정한 조각은 처음 고정한 시각을 지킨다), `false`면 `null`로 비운다. 저장한 결과가 `"archived"`인데 `pinned: true`를 주면 `BAD_REQUEST`다. 단건 · 다건 수정이나 승격으로 보관되는 조각은 고정이 저절로 풀리고, 복원해도 다시 고정되지 않는다.
- **본문(`body`)과 미디어 참조 검증·사용처 색인 (`media_uses`)**:
  - `validateDoc(body, { blocks: ctx.config.blocks, marks: ctx.config.marks })`로 검사해 문제가 있으면 `BAD_REQUEST`다.
  - 본문 저장 시 코어가 플러그인에 공개하는 `replacePluginMediaUses(ctx, { source_kind: "inbox", source_id }, "body", body, prevBody)`로 검증·잠금(`FOR KEY SHARE`)·`media_uses` 갱신을 한 번에 수행한다([core.md](core.md) 6.5절과 동일한 규칙).
    - `inbox.create`: 본문이 없거나 휴지통에 있는 미디어를 참조하면 `BAD_REQUEST`로 거절한다(`storage` 미설정 사이트에서도 동작).
    - `inbox.update`: 본문을 생략하면 기존 `media_uses`를 그대로 두고(`title`·`tags`·`status`·`entries`만 고치는 작업이 삭제된 미디어 때문에 막히지 않음), 본문을 `null`로 비우면 `removePluginMediaUses`로 사용처를 지운다. 본문을 교체할 때는 기존 본문에 이미 있던 미디어 ID가 휴지통에 있어도 유지할 수 있고, 존재하지 않거나 새로 추가한 휴지통 미디어는 `BAD_REQUEST`로 거절한다.
    - `inbox.delete`: 삭제된 각 조각의 `media_uses` 행을 `removePluginMediaUses`로 함께 지운다.
  - 미디어가 영구 삭제되면 `public.media_uses` 행은 DB `ON DELETE CASCADE`로 자동 정리되고, 조각 조회(`inbox.get`·`list`)는 실패하지 않으며 `inbox.promote` 시 비활성 미디어 참조만 경고와 함께 제거한다.
- **글 연결(`entries`) 검증 및 동시 삭제 경합 방어**:
  - 지정한 각 `{ collection, entry_id }`는 중복 제거 후 검증한다.
  - **새로 추가되는 연결**은 `ctx.schema.collections`에 존재하는 컬렉션인지 확인한 뒤, 해당 컬렉션 테이블(`<collection>`)의 대상 행을 UUID 정렬 순으로 **`FOR SHARE` 잠금 조회**해 행이 존재하고 `trashed_at IS NULL`인지 확인한다(없거나 휴지통에 있으면 `BAD_REQUEST`). 이로써 동시 `trash.move`·`trash.delete`와 직렬화되어 삭제 직후 고아 연결이 커밋되는 경합을 막는다.
  - `inbox.update`에서 기존에 이미 저장되어 있던 연결은 휴지통 이동·삭제되었더라도 그대로 유지할 수 있다.
- **글에 쓴 표시(`entries[].used`)**: 조각을 그 글에 이미 썼는지를 연결마다 `inbox.item_entries.used_at`에 남긴다. 연결은 그대로이므로 출처를 잃지 않고, 한 글에 썼다고 표시해도 다른 글의 표시는 바뀌지 않는다.
  - `true`면 지금 시각(밀리초)을 적되 이미 쓴 연결은 처음 표시한 시각을 지키고, `false`면 `null`로 비운다. 생략하면 저장된 표시를 그대로 둔다. 새로 더하는 연결은 `true`일 때만 쓴 것으로 시작한다.
  - 표시가 실제로 바뀐 때만 연결 변경으로 보아 `updated_at`을 갱신한다.

### 5.2 `inbox.list` · `inbox.tags` (`defineRead`)

- **`inbox.list`**:
  - `limit`: `1..200` 정수(기본 `50`), `offset`: `0..2_147_483_647` 정수(기본 `0`).
  - `sort`: `"created_at"`(기본) | `"updated_at"`, `order`: `"desc"`(기본) | `"asc"`. 동률이면 `id` 보조 정렬. 어떤 정렬이든 고정한 조각이 최근에 고정한 차례로 먼저 온다(`pinned_at DESC NULLS LAST`).
  - `search`: `1..200`자 대소문자 무시 부분 일치(`%`·`_`·`\` 리터럴 이스케이프). `title`, `link_url`, `link_title`, `link_description`, `tags`, 그리고 본문(`body`) 텍스트를 함께 검색한다. 본문 검색은 raw JSON 문자열 캐스팅이 아니라 코어의 `bodyMatches` 방식(텍스트 블록 안의 인라인 글자 조각을 이어 붙여 검색, 표 셀은 코어와 동일하게 제외)을 따른다.
  - `collection`과 `entry_id`: 둘 다 함께 지정하면 해당 글에 연결된 조각만 필터링한다(둘 중 하나만 지정하면 `BAD_REQUEST`).
  - `has_link`: `true`면 `link_url IS NOT NULL`, `false`면 `link_url IS NULL`.
  - `has_media`: `true`면 `body` 블록 트리에 `image`·`file` 블록 또는 `attrs.mediaId`/`attrs.mediaIds`가 있는 조각만, `false`면 없는 조각만 반환한다.
  - 직접 읽기 호출이면 읽기 전용 `REPEATABLE READ` 트랜잭션에서 `items`와 `total`을 같은 스냅샷으로 읽는다.
  - **경량 요약 반환 (`InboxItemSummary`)**: 전체 `body` JSON을 돌려주지 않고 `excerpt`(최대 200자, 인라인 텍스트 발췌. `link`에 이미 있는 주소 `link.url`은 자르기 전에 빼, 200자보다 긴 주소 뒤에 적은 메모도 남긴다), `preview_media_id`(중첩 블록 포함 첫 `attrs.mediaId`를 가진 `image` 블록, `src`만 있는 외부 이미지는 건너뜀), `has_body`만 계산해 돌려주어 어드민 그리드와 `@monti-cms/ai` 토큰 소비를 가볍게 유지한다.
- **`inbox.tags`**:
  - `status` 필터(생략 시 전체)에 해당하는 조각들의 `tags`를 집계해 `count DESC, tag ASC` 순으로 `InboxTagCount[]`를 돌려준다. 어드민 태그 필터와 AI 인박스 개요 파악에 사용한다.

### 5.3 `inbox.get` · `inbox.create` · `inbox.update` · `inbox.delete`

- **`inbox.get`**: `id`로 조회해 없으면 `NOT_FOUND`. `body`가 `null`이면 키를 생략한다.
- **`inbox.create`**: `randomUUID()`로 ID를 발급하고 `inbox.items`와 `inbox.item_entries`를 같은 트랜잭션에 저장한다.
- **`inbox.update`**: 코어의 `entries.update`·`media.update`와 동일하게 단건(`{ id, ... }`)과 다건(`{ ids, status }`) 분기를 `z.union` + `z.strictObject`로 받는다(`@monti-cms/http`가 `PATCH /api/inbox/:id`와 `PATCH /api/inbox`로 자동 매핑).
  - 단건: 대상 행을 `FOR UPDATE`로 잠근 뒤 없으면 `NOT_FOUND`, `expected_updated_at`이 주어졌는데 현재 `updated_at`(밀리초 단위)과 다르면 `CONFLICT`로 거절한다. 생략한 필드는 유지하고 `null`을 넘긴 선택 필드는 비우며, 실제 변경(연결 목록 `entries` 변경 포함)이 있으면 `updated_at`을 `max(now, prev + 1ms)`로 갱신한다.
  - 다건(`ids` 1~100개, 중복 제거): UUID 오름차순으로 대상 행을 모두 `FOR UPDATE`로 잠그고, 존재하지 않는 `id`가 하나라도 있으면 변경 전에 전체를 `NOT_FOUND`로 거절한다(교착 방지 및 원자적 all-or-nothing). 실제로 `status`가 바뀐 행만 `updated_at`을 갱신하고 `InboxItemSummary[]`를 돌려준다.
- **`inbox.delete`**: 코어의 `trash.delete`와 동일하게 단건(`{ id }`)과 다건(`{ ids }`, 1~100개, 중복 제거) 분기를 받는다(`DELETE /api/inbox/:id`, `DELETE /api/inbox`). UUID 오름차순으로 대상 행을 모두 `FOR UPDATE`로 잠그고, 존재하지 않는 `id`가 하나라도 있으면 삭제 전에 전체를 `NOT_FOUND`로 거절한다. 모두 확인되면 삭제한다(`ON DELETE CASCADE`로 연결 행 함께 삭제).

### 5.4 `inbox.promote` (`defineWrite`)

선택한 조각 1개 이상을 새 글 작업본(`draft`)으로 승격한다. `defineWrite`이므로 `monti.dryRun`, CLI `--dry-run`, HTTP `?dryRun=true`가 그대로 동작한다.

1. **대상 확인 및 잠금**: `ids`(1~50개, 중복 시 `BAD_REQUEST`)를 UUID 오름차순으로 `FOR UPDATE` 잠금 조회한다(교착 방지). 하나라도 없으면 변경 전에 `NOT_FOUND`. `collection`·`locale`이 현재 스키마에 없으면 `BAD_REQUEST`. 이후 병합은 원래 `ids` 전달 순서를 따른다.
2. **본문 결정(조각 단위 검증)**:
   - 대상 컬렉션이 `body !== true`인 경우: `input.body`가 주어지면 `BAD_REQUEST`. 선택 조각 중 `body`나 본문화할 내용이 있었으면 본문을 보내지 않고 `{ kind: "dropped_body" }` 경고를 추가한다.
   - 대상 컬렉션이 `body === true`이고 `input.body`가 주어진 경우: `input.body`를 그대로 `ctx.core.entries.create`에 전달한다(검증은 코어가 수행).
   - 대상 컬렉션이 `body === true`이고 `input.body`가 생략된 경우: `ids` 전달 순서대로 **각 조각별로** 블록을 조립·검증한다(한 조각의 비호환 커스텀 블록 때문에 나머지 정상 조각까지 전부 유실되지 않게 한다).
     - 조각의 `title` → `heading`(`attrs: { level: 2 }`), `link` → `paragraph`(`link` 마크가 붙은 텍스트 `link.title ?? link.url`), `body` → 기존 블록 목록 순서로 구성한다. `body` 어딘가(중첩 `children`과 표 셀 포함)에 `href`가 `link.url`과 같은 `link` 마크가 이미 있으면 `link` 문단을 더하지 않는다.
     - 조각 안의 모든 블록 ID는 새 UUID로 재발급하고, 같은 조각의 이전 ID → 새 ID 대응표로 블록 트리 전체(중첩 `children`과 표 셀 `attrs.rows` 포함)의 `footnoteRef.id`를 함께 치환해 각주 연결이 끊어지지 않게 한다.
     - 블록의 `attrs.mediaId`·`attrs.mediaIds` 중 휴지통에 있거나 영구 삭제된 미디어는 속성에서 제거하고 `{ kind: "dropped_reference", item_id, path: "body", refId }` 경고를 추가한다.
     - 조각 단위로 `validateDoc(itemDoc, { blocks: ctx.config.blocks, marks: ctx.config.marks })`를 검사한다. 이슈가 있으면 그 조각의 본문만 건너뛰고 `{ kind: "incompatible_body", item_id, issues }` 경고를 추가하며, 그 조각은 `archive: true`여도 자동 보관하지 않는다.
     - 통과한 조각들의 블록을 합쳐 최종 `body`로 넘긴다(합친 블록이 0개이면 `body` 생략).
3. **초안 생성, 연결, 시각 갱신**:
   - `ctx.core.entries.create({ collection, locale, slug, folder_id, fields, body })`를 같은 트랜잭션 안에서 호출한다.
   - `inbox.item_entries`에 선택된 모든 `ids`와 `{ collection, entry_id: entry.id }`를 삽입한다.
   - 연결이 추가된 모든 조각의 `updated_at`을 `max(now, prev + 1ms)`로 갱신하고(`archive: false`이거나 이미 보관된 조각이라도 연결 변경이 낙관적 잠금에 반영되도록 한다), `archive !== false`이고 본문이 건너뛰어지지 않은 `"inbox"` 조각은 `status = 'archived'`로 바꾼다.
4. **결과 반환**: `{ entry, items, warnings }`를 돌려준다.

### 5.5 `inbox.fetchLink` (`defineEffect`)

- `defineEffect`로 정의해 DB 트랜잭션 밖에서 실행한다(`transaction`·`dryRun`에는 노출되지 않고, `@monti-cms/ai`에서는 외부 URL 조회 전 사용자 승인을 거친다).
- **SSRF·DNS 재바인딩·리소스 방어**: 공개 IP 대역 및 실제 연결 주소 검증은 Core 서버 진입점의 `isPublicNetworkAddress`를 공유하며, DNS 결과 원문으로 연결하고 HTTP/HTTPS URL 및 각 리다이렉트 홉 검증은 그대로 유지한다.
  - `http:`·`https:` 스킴만 허용하고 제어 문자·2,048자 초과·사용자 자격 증명(`user:pass@host`)이 포함된 URL은 거절한다.
  - IP 리터럴과 호스트명 모두 검사한다. 호스트명은 DNS 조회 결과에 사설망(`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `fc00::/7`), 루프백(`127.0.0.0/8`, `::1`), 링크 로컬·클라우드 메타데이터(`169.254.0.0/16`, `fe80::/10`), 미지정(`0.0.0.0/8`, `::`), CGNAT(`100.64.0.0/10`), 멀티캐스트·예약 대역, IPv4 매핑 IPv6(`::ffff:...`)에 해당하는 IP가 **하나라도** 포함되면 연결하지 않고 즉시 `BAD_REQUEST`로 거절한다.
  - **DNS 재바인딩 방어(IP 고정 연결)**: 검증한 뒤 일반 `fetch(url)`로 다시 DNS를 조회하지 않고, 매 홉마다 **검증된 IP로 직접 TCP/TLS 연결을 고정**하면서 원래 호스트의 `Host` 헤더와 TLS SNI(`servername`)·인증서 검증을 유지한다.
  - 리다이렉트는 수동 추적(`redirect: "manual"`, 상대 `Location` 해석 포함 최대 3회)하며 매 홉마다 URL·IP 검증과 고정 연결을 반복한다. `Location`이 없는 `3xx`, 4회 이상 리다이렉트, 비-`2xx` HTTP 상태, 네트워크·DNS·TLS 오류는 모두 내부 스택·해석된 사설 IP·리다이렉트 쿼리 비밀을 노출하지 않는 일반 `BAD_REQUEST`로 거절한다.
  - **전체 체인 제한**: DNS·모든 리다이렉트·본문 읽기를 합쳐 총 5초 제한 시간, **압축 해제 후 기준 `<head>` 완료까지 최대 2 MiB(`2_097_152`바이트)** 스트림 읽기 상한(`identity`·`gzip`·`deflate`·`br` 모두 동일 적용, 미지원 인코딩은 `BAD_REQUEST`)을 강제한다. 스트리밍 파서가 `</head>`·`<body>` 또는 본문 태그를 만나면 즉시 읽기를 중단해 응답 본문이 2 MiB보다 큰 일반 페이지도 정상 처리하되, 2 MiB 안에 `<head>`가 끝나지 않으면 즉시 중단하고 `BAD_REQUEST`로 거절한다. `Content-Type`이 HTML(`text/html`, `application/xhtml+xml`)이 아니면 본문을 파싱하지 않고 `{ url, title: null, description: null, image: null, site_name: hostname }`만 돌려준다.
- **메타 추출 우선순위**:
  - `<head>` 구조를 정확히 해석하는 HTML 파서를 사용한다(정규식 치환 금지).
  - `title`: `og:title` → `twitter:title` → `<title>`
  - `description`: `og:description` → `twitter:description` → `<meta name="description">`
  - `image`: `og:image` → `twitter:image` (최종 URL 기준으로 절대화한 뒤 5.1절 URL 검증을 통과한 `http:`·`https:`만 채택, 아니면 `null`)
  - `site_name`: `og:site_name` → 호스트명

## 6. 폴더 구조와 코드 규칙

`core`·`revisions`와 동일하게 단방향 층 구조, 함수 30줄 제한, 타입 전용 `types.ts`, 린트·가드 규칙을 따른다.

```text
packages/inbox/src/
├── types.ts                        층 0: 공개 타입 및 내부 DB 테이블 타입 (`types-only`)
├── db/                             층 1: 마이그레이션·잠금·조회·저장·정리 SQL
│   ├── migrations/
│   │   └── 0001-initial.ts         `inbox` 스키마·`inbox.items`·`inbox.item_entries`
│   ├── list-filters.ts             목록 필터·`bodyMatches` 검색 조건 SQL
│   └── queries.ts                  조회·잠금·삽입·수정·삭제·태그 집계·연결·고아 정리 쿼리
├── link/                           층 1b: SSRF·DNS 고정 HTTP 조회·HTML 메타 파서 (`types.ts`만)
│   ├── guard.ts                    URL·IP 대역·고정 연결·리다이렉트 방어
│   ├── fetch.ts                    IP 고정 HTTP/TLS 요청·리다이렉트·5초·바이트 상한 스트림
│   └── parse.ts                    HTML `<head>` OG/Twitter/meta 파싱
├── events/                         층 2: `onEvent` 직렬 큐·오류 격리 (`trash.delete`, `schema.update`)
│   └── handler.ts
├── operations/                     층 3: Operation 8종 및 요약·본문 병합
│   ├── inputs.ts                   Zod 입력 스키마 (`z.toJSONSchema` 호환)
│   ├── content.ts                  컬럼 정규화·빈 조각 검증·`media_uses` 동기화
│   ├── doc.ts                      `excerpt`·`preview_media_id` 추출
│   ├── merge.ts                    `promote` 조각별 병합·각주 재매핑·미디어 보정
│   ├── links.ts                    글 연결 중복 제거·활성 잠금 검증·차분 반영
│   ├── targets.ts                  단건·다건 조각 행 `FOR UPDATE` 잠금·조회
│   ├── list.ts                     `inbox.list`
│   ├── get.ts                      `inbox.get`
│   ├── tags.ts                     `inbox.tags`
│   ├── create.ts                   `inbox.create`
│   ├── update.ts                   `inbox.update`
│   ├── delete.ts                   `inbox.delete`
│   ├── promote.ts                  `inbox.promote`
│   └── fetch-link.ts               `inbox.fetchLink`
├── plugin.ts                       층 4: `inbox(options?)` 조립 + `inboxOf`
├── index.ts                        서버 공개 출구 (`.`)
└── admin/                          어드민 UI 서브패스 (`./admin` · `./admin.css`, 서버 런타임과 완전 격리)
    ├── index.ts                    어드민 공개 출구 (`createInboxAdminPlugin`, `export default inboxAdmin`)
    ├── styles.css                  `@source ".";` (`./admin.css`)
    ├── messages.ts                 `ko` · `en` 문구 사전
    ├── model/                      순수 TS 계산 (React · DOM · UI import 금지, 함수 30줄 상한, Stryker 대상)
    ├── ui/                         `@monti-cms/ui` 조합 화면 (파일 300줄 상한, 직접 페인팅 금지)
    └── plugin.tsx                  `createInboxAdminPlugin(options?)` (`defineAdminPlugin({ name: "inbox", ... })`)
```

- **단방향 의존**:
  - 서버: `types.ts` → `db/` · `link/` → `events/` · `operations/` → `plugin.ts` → `index.ts`. 서버 코드는 `src/admin/`과 UI 패키지를 import하지 않는다.
  - 어드민 UI: `src/types.ts`(타입만) → `src/admin/model/` · `src/admin/messages.ts` → `src/admin/ui/` → `src/admin/plugin.tsx` → `src/admin/index.ts`. `src/admin/`은 서버 런타임 파일과 `kysely`·`pg`·`next`·`@base-ui/react`를 import하지 않는다.

## 7. 어드민 UI (`@monti-cms/inbox/admin`) 및 호스트 선행 계약

[admin.md](admin.md)의 플러그인 패키징 계약에 따라 `./admin` 서브패스(`createInboxAdminPlugin(options?)`와 기본값 `export default inboxAdmin`)와 `./admin.css`(`@source ".";`)를 함께 제공한다. `monti prepare` 자동 연결은 기본 export(`mediaFolder: "inbox"`)를 쓰며, 폴더 이름을 바꾸려면 `<MontiAdmin plugins={[createInboxAdminPlugin({ mediaFolder: "..." })]} />`로 직접 전달한다.

### 7.1 `@monti-cms/admin` 호스트 선행 확장 (3단계 전)

기존 `@monti-cms/admin`의 공개 계약만으로는 플러그인 페이지가 `Doc` 편집·커스텀 업로드 전송·이탈 가드를 재사용할 수 없고, Next.js 캐시 갱신이 모든 인박스 쓰기마다 사이트 전체를 무효화한다. `AGENTS.md` 원칙에 따라 플러그인 안에서 에디터를 중복 구현하지 않고 3단계 착수 전 호스트 계약을 확장한다([admin.md](admin.md)에 함께 기록):

1. **재사용 `Doc` 편집기 공개**: 내부 `BodyEditor`와 `MediaWorkspace`·미디어 피커 연결을 감싼 공개 편집기 부품을 `@monti-cms/admin`에서 export해 플러그인 페이지에서 그대로 사용한다.
2. **파일 업로드 및 이탈 가드 계약**: `AdminPluginApi`에 호스트 `transport`를 따르는 파일 업로드 도우미(내부적으로 `media.startUpload` → `transport` PUT → `media.create`)와 플러그인 페이지용 미저장 이탈 가드(`useUnsavedGuard`)를 제공한다.
3. **Next.js 캐시 재검증 제외 (`@monti-cms/admin/next`)**: `inbox.*` 작업(조각 작성·수정·삭제·링크 조회·초안 승격)은 공개 사이트를 바꾸지 않으므로 `revalidation.ts`의 관리자 전용 작업 판정에 반영해 불필요한 전체 `revalidatePath`를 막는다.
4. **미디어 사용처 플러그인 표시 (`media-detail-uses`)**: 미디어 라이브러리 상세 패널의 `쓰는 곳` 목록에서 `entry`·`template` 외 플러그인 `source_kind`(예: `"inbox"`)도 표시·이동할 수 있도록 `AdminPlugin`에 사용처 렌더 확장점을 연다.
5. **편집기 본문 삽입 · 상태 줄 열기 · 슬래시 확장**: `자료` 패널에서 1클릭 `본문에 넣기`(`api.insertBodyBlocks`), `초안 만들기` 직후 새 초안 편집기에서 `자료` 패널 자동 열기(`api.openStatusBar("inbox:references")`), 그리고 본문 `/` 메뉴에서 `/인박스`(별칭 `자료`·`inbox`)로 연결/검색 조각을 바로 꺼내 넣는 `AdminPlugin.editorSlash`를 호스트 계약으로 연다.
6. **새 글이 글이 된 순간**: 저장하지 않은 새 글에서 담은 자료를 첫 저장 때 그 글에 잇도록 `AdminPlugin.onEntryCreated` · `AdminPlugin.onEditorSessionEnd`와 `AdminPluginContext.editorSessionId`를 호스트 계약으로 연다.

### 7.2 화면 구성

- **사이드바 `인박스` 페이지 (`pages`)**:
  - `id: "inbox"`, `label: (lang) => ...` (`인박스` / `Inbox`). 배지(`useBadge`)는 `status: "inbox"` 항목의 `total`을 표시한다(`0` 이하는 숨김).
  - **상단 머리 (`PageHeader`) & Keep식 확장 캡처 카드**:
    - **제목 메뉴**: 머리 왼쪽의 제목이 `글 ∨` · `미디어 ∨`와 같은 모양(`HeaderCrumbButton variant="title"`)의 `인박스 ∨` / `보관됨 ∨`이고, 누르면 `Menu`에서 둘 가운데 고른다. 옆에 조각 수(`13개`)를 둔다. 둘 사이를 옮기는 동안에는 앞 화면의 조각과 고정 묶음을 남기지 않고, 같은 자리에서 검색어 · 태그만 바꿀 때는 앞의 결과를 남긴다.
    - **오른쪽 도구**: `인박스 검색`(`SearchInput`, 한글 IME 가드 · `Esc` 초기화) → 메이슨리 전용 다중 태그 필터 팝오버(`Checkbox` 다중 선택, 9개 이상 검색칸, 고른 것이 있으면 맨 아래 `PopoverItem` 줄 `태그 지우기`. 리스트 보기에서는 표 `태그` 헤더 필터만 표시) → 아이콘 전용 보기 전환(`리스트` · `메이슨리`) → `초안 바구니` 단추 차례다.
    - **본문 맨 위**: 가운데 정렬한 캡처 카드만 두고, 고른 태그가 있으면 그 아래 칩 목록으로 표시·해제한다. 좁은 창에서도 카드가 도구에 밀려 줄지 않는다.
    - **Keep식 확장 캡처 카드 (`max-w-xl mx-auto`)**: 1줄 카드(`메모 작성하거나 링크 붙여넣기…` + 우측 `파일 올리기` 아이콘)로 접혀 있다가, 클릭·초점 시 **제목**(선택) + 여러 줄 자동 확장 메모 입력칸 + 인라인 링크 자동 미리보기(`http://`·`https://` 입력/붙여넣기 시 디바운스 후 `inbox.fetchLink`, 실패해도 URL만으로 저장 가능하며 메모·태그를 함께 남길 수 있음. 주소는 `link`에 미리보기와 함께 저장하고, `body`에도 적은 차례 그대로 `link` 마크가 붙은 문단으로 남긴다. 문단의 글자와 `href`는 저장한 `link.url`과 같다. 제목은 직접 적은 것만 `title`에 저장한다) + 하단 도구 줄(`파일 올리기` · 누르면 태그 칸을 펴고 초점을 옮기는 `태그 추가` 아이콘 · 우측 `닫기`)로 펼쳐진다. 태그 칸은 상세 모달과 같다(아래 `태그 칸`). 별도 `남기기` 제출 단추 없이 **`닫기` · 카드 바깥 클릭 · `Cmd/Ctrl+Enter` · `Esc`** 시 내용이 있으면 자동 저장 후 접히고 비어 있으면 그대로 접힌다(저장 실패 시 입력을 유지한 채 오류 배너 표시). 화면 전체 파일 드롭으로도 즉시 조각을 만든다.
  - **태그 칸**: 캡처 카드와 상세 모달이 글 설정의 태그 칸과 같은 `MultiSelect`를 쓴다. 누르면 보관한 조각의 것까지 쓰고 있는 태그(`inbox.tags({})`)가 칸 아래 목록으로 떠 여러 개를 고르고, 목록에 없는 이름을 적으면 `"이름" 새로 만들기`가 나와 Enter나 클릭으로 더한다. 앞뒤 공백은 빼고, 50자나 30개를 넘으면 더하지 않고 칸 아래에 짧게 알린다. 목록이 열린 채 `Esc`를 누르면 목록만 닫힌다. 캡처 카드에서 새 이름을 적던 채 `Cmd/Ctrl+Enter`를 누르면 그 태그를 만들어 함께 저장한다(목록에 비슷한 태그가 남아 있으면 더하지 않는다). `닫기` · 바깥 클릭 · `Esc`로 닫으면 더하지 않은 이름은 저장하지 않는다.
  - **미디어 전용 폴더 자동 정리**: 인박스에서 파일을 올릴 때는 `folders.list({ scope: "media" })`에서 루트 `mediaFolder`(기본 `"inbox"`) 폴더를 찾아(없으면 `folders.create`로 생성, 동시 생성 `CONFLICT` 시 재조회) `media.startUpload → 호스트 업로드 → media.create({ folder_id }) → inbox.create/update` 순으로 저장한다. `storage`가 설정되지 않은 사이트에서는 파일 선택·드롭을 안내와 함께 비활성화한다.
  - **메이슨리(무드보드) ↔ 리스트 전환 · 우클릭 메뉴 · 카드 좌상단 체크박스**: 보기 방식은 브라우저 `localStorage`에 저장한다(보기 전환 순서: 좌측 `리스트` · 우측 `메이슨리`). 메이슨리 카드는 `BlockBox surface="fill"`과 `p-3` 통일 여백에 `preview_media_id`(풀블리드 이미지) → 제목 → 메모 → 링크 띠 → 태그 차례로 담는다. 링크 띠는 작은 정사각 그림(안전한 `link.image`를 불러왔을 때만) · 링크 제목 · 도메인(`site_name` 대신 주소의 호스트 이름, 앞의 `www.`는 뺀다)과 호버 `원문 ↗`을 가로로 놓으며, 띠를 눌러도 상세 모달이 열린다. 제목 · 메모 · 이미지 없이 링크뿐인 조각은 카드 자체가 가로 링크 카드(왼쪽 정사각 그림, 오른쪽 링크 제목 · 도메인, 우상단 호버 막대의 `원문 ↗`)가 된다. 메모에는 본문에 남긴 링크 주소를 다시 보이지 않는다. 둥근 `Checkbox variant="badge"`는 형제 화면과 동일하게 카드 안 좌상단(`start-2 top-2`)에 호버·선택 시 겹쳐 띄운다. 리스트 표는 `태그` 열 머리에 상호작용형 태그 필터를, `태그` 셀에 `Chip`을 표시한다. 메이슨리 카드와 리스트 행 모두 공용 우클릭 `ContextMenu`(`열기` · `초안에 담기`/`초안에서 빼기` · `원문` · `상단 고정`/`고정 해제` · `보관`/`복원` · `삭제`)를 지원한다. 카드나 행의 본체를 누르면 체크박스로 고르는 중이어도 늘 상세 모달이 열리고, 선택은 체크박스와 `Cmd/Ctrl+클릭`으로만 바뀐다. 초안 바구니에 담은 조각은 카드 맨 아래 줄과 리스트 이름 칸 끝에 조용한 `담김` 표시를 단다.
  - **고정**: 미보관 조각은 메이슨리 카드 우상단 호버 막대(`BlockBarPlace`의 `FloatingBar`. 링크뿐인 카드는 `원문 ↗` · `고정` 차례라, 어떤 카드든 `고정`이 늘 오른쪽 끝이다) · 상세 모달 머리 줄 · 우클릭 메뉴에서 고정하고 푼다. 불러온 조각 가운데 고정한 것이 하나라도 있으면 두 보기 모두 `고정됨`과 `기타` 두 묶음으로 나누고, 없으면 머리 글 없이 지금처럼 보인다. 고정한 카드에는 따로 표시를 달지 않는다. `보관됨`에서는 고정에 관한 것을 모두 감춘다.
  - **영구 삭제한 조각**: 상세 모달 · 우클릭 · 일괄 삭제가 끝나면 목록을 다시 읽기를 기다리지 않고 읽어 둔 목록과 선택에서 곧바로 뺀다.
  - **두 구역 상세·편집 모달 (`Dialog side`)**: 카드를 클릭하면 `760px` 폭, `600px` 높이(창이 낮으면 `100dvh - 2rem`)의 모달이 열린다. 긴 조각과 짧은 조각을 오가도 넘기는 단추가 움직이지 않게 높이는 내용과 상관없이 같고, 왼쪽 본문 구역(`512px`, `block`)과 오른쪽 정리 구역(`248px`, `frame`, 경계는 `line`)이 따로 스크롤한다. 좁은 창에서는 정리 구역이 본문 아래로 내려가고 높이는 내용을 따른다.
    - **본문 구역**은 메모 · 이미지 · 링크 어떤 조각이든 `제목` → `DocEditor compact` 차례다.
      - 링크가 있으면 본문 아래에 가로 링크 띠(안전한 `link.image`를 불러왔을 때만 작은 정사각 그림 · 링크 제목 · 도메인 · `↗`)를 붙인다. 어디를 눌러도 원문이 새 탭(`rel="noopener noreferrer"`)으로 열리고, 안전하지 않은 주소면 글만 남는다. 띠가 출처이므로 정리 구역에 출처를 다시 적지 않는다.
      - 저장 · 고정 · 보관 실패, `CONFLICT`(`새로 불러오기`), 담기 상한 안내는 본문을 내려도 남게 본문 구역 맨 위에 고정한다.
    - **정리 구역**은 어떤 조각이든 단추 자리가 같다. 머리 줄에 `초안에 담기`/`담김` 토글(`aria-pressed`)과 아이콘 전용 `상단 고정`(미보관만, `aria-pressed`) · `보관`/`복원` · `삭제` · `×`(모두 `Tooltip`)를 둔다. 가운데는 가는 선으로 나눈 세 구역(`SectionStack` · `StackSection size="sm"`)이다: `정보`(`모은 날` · `상태`, 제목 줄 오른쪽 끝에 `저장` · `저장 중` · `저장했어요`) · `태그` · `연결된 글`(있을 때만). 머리 · 가운데 · 바닥의 글자는 모두 왼쪽 `20px`에서 시작하고, 태그가 많으면 가운데만 스크롤한다.
    - **같은 탭의 고정과 편집**: 카드에서 보낸 고정이 끝나기 전에 그 조각의 모달을 열어 고쳐도 내 고정과 부딪치지 않는다. 모달의 쓰기는 이 탭이 그 조각에 보낸 마지막 수정을 기다렸다가 그 `updated_at`을 이어받는다. 그 답에 모르는 내용이 섞여 있으면 이어받지 않으므로, 다른 곳에서 먼저 고친 것은 그대로 `CONFLICT`로 막힌다. 고정은 조각마다 따로 잠가, 앞 조각의 고정이 끝나지 않아도 넘긴 조각을 바로 고정할 수 있다.
    - **앞뒤로 넘기기**: 조각이 지금 불러온 목록에 있고 목록이 2건 이상이면 바닥 줄에 `1 / 12`와 `이전 조각` · `다음 조각`이 선다. 입력칸과 편집기 밖에서는 `←` · `→`로도 넘긴다. 모달은 닫히지 않고 담긴 조각만 바뀐다. 주소의 `?item=`으로 연 모달이면 주소도 지금 보는 조각으로 바꾼다(`replace`).
    - **떠나기**: 닫기 · `Esc` · 바깥 클릭 · 넘기기 · `연결된 글` 누르기는 모두 같은 확인을 거친다. 보내는 중인 저장이 있으면 끝나기를 최대 2초 기다리고, 그래도 저장하지 않은 변경이 남았을 때만 이탈 확인 창을 띄운다. 창이 열린 사이 저장이 끝나 남은 변경이 없으면 창이 저절로 닫히고 하려던 일을 이어 간다([admin.md](admin.md)의 `useUnsavedGuard`).
  - **다중 선택 & 하단 `BulkActionBar`**: 체크박스 선택은 목록을 정리하는 데 쓴다. 메이슨리 카드 안 좌상단 `Checkbox` · 리스트 좌측 `Checkbox` · `Cmd/Ctrl+클릭`으로 다중 선택하면 하단 `BulkActionBar`(`N개 선택 · 초안에 담기 · 일괄 보관/복원 · 일괄 삭제`)가 뜬다. `초안에 담기`는 고른 조각을 초안 바구니에 담고 체크를 푼다. 고른 뒤에 고치거나 고정한 조각은 고친 값으로 담는다.
  - **초안 바구니 (`PageShell sidePanel`의 `FloatingPanel`)**: 조각을 하나씩 읽으며 글감을 모으는 자리다. 상세 모달 · 우클릭 메뉴 · 하단 막대에서 담고, 담은 차례를 지키며 같은 조각은 한 번만 담는다. 서버 `inbox.promote`의 상한과 같은 50개까지 담고, 넘치면 앞에서부터 담은 뒤 알리며 담지 못한 조각은 고른 채로 남긴다.
    - **유지**: 바구니는 관리자 앱을 연 동안(`QueryClient` 하나에 하나) 남아 `인박스`/`보관됨` · 검색 · 태그 필터 · 보기 전환과 다른 화면 이동을 넘나든다. 새로고침하면 비고 서버에는 저장하지 않는다. 영구 삭제한 조각은 바구니에서도 빠지고, 보관한 조각은 남는다.
    - **화면**: `PageHeader` 오른쪽 끝의 아이콘 전용 `초안 바구니` 단추(`Bookmark`, 1개 이상이면 `CountBadge`, 이름은 `Tooltip`과 `aria-label`)로 오른쪽 패널을 여닫는다. 패널은 머리(`초안 바구니 N` · `×`), 담은 조각 목록(썸네일 · 이름을 누르면 상세 모달 · 개별 빼기 `×`), 바닥(왼쪽 `비우기`, 오른쪽 주 버튼 `초안 만들기`)으로 이룬다. 담는 일의 아이콘은 모두 책갈피다: 담기 `BookmarkPlus`, 담김 `BookmarkCheck`, 빼기 `BookmarkMinus`. 담은 것이 없으면 `담은 조각이 없어요`를 패널 가운데에 둔다. 초안을 만들면 바구니를 비우며, 경고가 있으면 경고 창을 닫거나 `초안 열기`를 누른 뒤에 비운다.
  - **참고 자료 중심 `초안 만들기`**: 초안은 초안 바구니에서만 만든다. 조각은 글의 재료이므로 기계적 이어붙이기(`합칠 순서`) 대신 빈 초안(`inbox.promote({ ids, collection, locale, body: { blocks: [] } })`)을 만들고 담은 조각을 모두 참고 자료로 연결해 새 글 편집기로 이동하며 우하단 `자료` 패널을 자동으로 연다. 언어 선택지는 Monti 공통 규칙에 따라 고유 언어명(`한국어`, `English`)만 표시한다. 담은 조각이 하나뿐이고 링크 말고 적은 글이나 그림이 있으면 `"본문 내용을 초안에 담아 시작"` 체크박스(선택 시 `body` 생략으로 서버 병합)를 제공한다. (`AdminPluginApi.resource`에서는 `update` 반환 타입을 `Array.isArray()`로 좁혀 사용한다.)
  - **AI 제안 흐름**: `inbox.*` 작업은 `@monti-cms/ai`에 자동 노출되므로 AI가 인박스 쓰기·승격을 제안할 때 기존 Monti 빨간 배지·제안 승인 카드(`ProposalCard`) 흐름을 그대로 탄다.
- **편집기 하단 상태 줄 `자료` 패널 (`statusBar`, `frame: "none"`) & `/인박스` 슬래시 명령 (`editorSlash`)**:
  - `when(ctx)`는 글 편집 화면(`ctx.screen === "editor"`, `ctx.collection`이 있음)에서 참이다. 아직 저장하지 않은 새 글도 저장된 글과 똑같이 쓴다.
  - 배지(`useBadge`)는 현재 글에 연결된 조각 수(`inbox.list({ collection, entry_id })`의 `total`에 아직 서버에 적지 못한 것을 더한 수)를 표시한다. `0`이면 숨긴다.
  - **많이 연결한 글**: 연결된 조각은 한 번에 200건씩 이어 불러온다. `찾기`와 `/인박스`는 조각에 적힌 연결(`entries`)로 이미 연결했는지 보므로, 아직 불러오지 않은 조각도 다시 연결할 것으로 내놓지 않는다.
  - **저장하지 않은 새 글**: 연결 · 사용 표시를 서버에 적지 않고 그 새 글의 것으로 브라우저에 담아 둔다. 첫 저장으로 글이 생기면(`onEntryCreated`) 조각마다 지금 값을 다시 읽어 그 글로의 연결과 사용 표시를 더한다. 다른 글의 연결은 그대로 두고, 그사이 조각이 바뀌었으면 새로 읽어 다시 적는다.
    - 적지 못한 조각은 목록에 남고, 패널 맨 위에 `이 글에 연결하지 못했어요`와 `다시 시도`가 선다. 패널을 닫거나 접어 두었으면 저절로 펼쳐 보인다. 그사이 다른 글로 떠났으면 열지 않고, 그 글을 다시 열었을 때 보인다. 다시 시도하면 남은 것만 적는다.
    - 저장하지 않고 떠나면 담은 연결은 버려지고, 다음 새 글이나 다른 글에 나타나지 않는다. 첫 저장이 나가 있는 동안 떠났으면 그 답이 온 뒤에 정한다.
  - `frame: "none"`으로 `FloatingPanel(surface="floating", body="paper", height="fill", scroll="none")`을 직접 소유해 중복 상단바를 없앤다. 단일 헤더(`자료 N` 또는 하위 화면 시 `leadingAction` 아이콘 전용 `←` + 조각 이름/`찾기` + `⌄` + `×`) 아래 목록 · 찾기 · 전문 읽기가 모두 한 장의 흰 종이 위에 선다. 조각마다 카드 틀을 두르지 않는다.
  - **목록**: 조각 하나가 조용한 한 줄(`ExcerptRow`)이다. 쉴 때는 제목 한 줄 · 메모 두 줄(링크 주소는 빼고, 메모가 없으면 링크 설명) · 도메인만, 이미지 조각은 앞에 작은 그림을 함께 보인다. 제목 없는 메모는 본문 두 줄이 제목을 대신한다. 줄을 누르면 패널 안에서 전문을 읽는다.
    - 가리키거나 키보드로 들어오면 줄 오른쪽 위에 아이콘 단추 셋(`본문에 넣기` · `사용함으로 표시` · `⋯`)이 글 위에 겹쳐 뜬다. 줄 높이와 줄바꿈은 그대로다. `⋯` 메뉴는 `복사` · `원문 열기`(링크일 때) · `인박스에서 열기` · `연결 해제`다.
    - **`사용함 N`**: 지금 글에 쓴 조각(`used_at`)은 남은 조각 아래 가는 선을 긋고 따로 모은다. 처음에는 펼쳐져 있고 머리 줄을 눌러 접는다. 쓴 조각은 체크 + 취소선 제목 + 도메인 한 줄로 줄고, 가리키면 `되돌리기`와 `⋯`(`본문에 넣기` 포함)가 뜬다. 연결은 남으므로 `자료 N`과 상태 줄 배지는 늘 연결한 전체 수다. 할 일 목록처럼 보이는 빈 동그라미는 두지 않는다.
    - **비었을 때**: 패널 가운데에 `연결한 자료가 없어요`와 찾기로 바로 가는 `자료 연결하기` 단추를 둔다.
    - **키보드 초점**: 사용함으로 표시하거나 연결을 풀어 줄이 옮겨 가거나 사라지면 같은 묶음의 다음 줄, 없으면 앞 줄로 초점을 옮긴다.
    - **저절로 사용함**: 목록 · 전문 읽기 · `/인박스`에서 본문에 넣으면 그 조각을 지금 글에 쓴 것으로 표시한다. 조각을 읽는 사이 다른 글을 열었으면 넣지도 표시하지도 않는다. 읽는 사이 첫 저장이 그 조각을 고쳤으면 본문은 다시 넣지 않고 표시만 새로 읽어 한 번 더 적는다. 그래도 표시에 실패하면 넣은 글은 그대로 두고 알린다.
  - **전문 읽기**: 머리(조각 이름, 길면 말줄임) · 흰 종이 본문(`ReadingDoc compact`, 글 아래에 링크 띠) · 바닥 고정 줄 세 구역이다. 바닥 줄은 왼쪽 `본문에 넣기`, 오른쪽 아이콘 전용 `사용함으로 표시` 토글(`aria-pressed`) · `복사` · `⋯`(`원문 열기` · `인박스에서 열기` · `연결 해제`)다. 본문을 내려도 바닥 줄과 실패 안내는 제자리에 있다. `본문에 넣기`와 `복사`는 본문에 이미 있는 링크를 더하지 않는다.
  - **찾기**: 같은 줄 모양에 `연결` 단추만 늘 서 있다.
  - **`/인박스` 슬래시 명령 (`editorSlash`)**: 저장된 글과 새 글의 본문에서 `/인박스`(별칭 `자료`·`inbox`·`참고`·`scrap`)를 실행하면 커서 아래 `CommandList` 팝오버가 열려 현재 글에 연결된 조각을 상단에, 인박스 검색 결과를 하단에 보여 준다. 조각을 고르면 커서 자리에 블록을 삽입하고, 한 번의 `inbox.update`로 현재 글에 쓴 자료로 연결한다(이미 연결된 조각이면 표시만 남긴다). 새 글에서는 쓴 자료로 담아 두었다가 첫 저장 때 잇는다. 연결 자료나 검색 결과를 읽지 못하면 읽은 목록은 그대로 두고 아직 읽지 못한 결과를 빈 목록으로 표시하지 않는다. `목록 다시 시도`는 실패한 목록 조회만 실행하며, 본문 삽입·연결 작업의 오류 및 다시 시도와 분리한다.

## 8. 작업 단계

0. **0단계 선행 (`@monti-cms/core` 플러그인 `media_uses` 공개)**: `MediaUsesTable["source_kind"]`를 `string`으로 넓히고(DB 마이그레이션 변경 없음), 코어에서 `replacePluginMediaUses`·`removePluginMediaUses`(예약 종류 `"entry"`·`"template"` 및 빈 문자열 거절)를 공개 export해 플러그인이 코어와 동일한 잠금·검증으로 `media_uses`를 갱신할 수 있게 한다(`docs/refactor/core.md`·`docs/acceptance/core/media.md`·테스트 동기화).
1. **패키지 기반 세팅**: `docs/refactor/inbox.md` 확정, `packages/inbox` 설정 파일(`package.json`, `tsconfig.json`, `biome.json`, `.dependency-cruiser.cjs`, `knip.jsonc`, `.jscpd.json`, `vitest.config.ts`, `stryker.config.mjs`), `commitlint.config.mjs` `"inbox"` 스코프, 루트 `package.json`·CI 스크립트 연결.
2. **1단계 (`storage-and-crud`)**: `docs/acceptance/inbox/storage-and-crud.md` 승인 → `0001-initial` 마이그레이션, `inbox.list`·`get`·`tags`·`create`·`update`(단건/다건)·`delete`(단건/다건), `excerpt`/`preview_media_id` 계산, `media_uses` 연동, `inboxOf` 3종 오버로드, `onEvent` 연결 정리 구현·테스트.
3. **2단계 (`promote-and-link`)**: `docs/acceptance/inbox/promote-and-link.md` 승인 → `inbox.promote`(조각별 병합·각주 ID 재매핑·미디어 보정·`dryRun`·연결·시각 갱신·보관)와 `inbox.fetchLink`(SSRF·DNS 재바인딩 IP 고정·리다이렉트·5초/512 KiB 제한·HTML 파서) 구현·테스트, `README.md`·`README.ko.md` 및 Stryker 마무리.
4. **3단계 선행 (`admin` 호스트 계약 확장)**: `@monti-cms/admin`에 재사용 `Doc` 편집기, `AdminPluginApi` 업로드·이탈 가드, 미디어 상세 `쓰는 곳` 플러그인 확장점, `@monti-cms/admin/next` 관리자 전용 작업 캐시 재검증 제외 반영(AC·테스트 포함).
5. **3단계 (`admin` UI 구현 · 검수)**: `docs/acceptance/inbox/admin.md` 승인 → `./admin` · `./admin.css` 구현(인박스 페이지 · 퀵 캡처 · 리스트/그리드 · 일괄 보관/삭제 · 초안 승격 · 편집기 `자료` 팝업), 단위·Stryker·Chromium 브라우저 테스트, `dev/` 미리보기 기반 브라우저 3단계 검수 및 오너 `agentation` 마감.

## 9. 정하지 않은 것 (추후 확장)

- **외부 캡처 입구**: `@monti-cms/http`의 개인용 Bearer 토큰 인증, 브라우저 익스텐션, 모바일 공유 시트(iOS 단축어 / PWA), 데스크톱 퀵 캡처.
- **AI 색인 · 검색 확장**: 이미지·영상 자동 설명/OCR 추출, 임베딩 벡터 기반 의미 검색, `@monti-cms/ai` 하네스의 인박스 정리 제안 카드 및 인터뷰형 초안 작성.
- **주도적 봇 · 넛지**: 메신저 봇(텔레그램 등)을 통한 수집·주기적 글감 제안, 필요 시 판별/확률 모델(System One) 기반 2차 게이팅.
- **링크 썸네일 저장소 미러링**: 외부 `link.image` URL 만료를 막기 위해 `media`로 복사 저장하고 외부 이미지 트래킹을 차단하는 옵션.
