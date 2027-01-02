# `@monti-cms/transfer` 개발 기준

이 문서는 `@monti-cms/transfer`(`packages/transfer`)를 개발할 때 따르는 기준이다. 코어의 계약(`Operation`, `Plugin`, `ctx.core`, `transaction`, `dryRun`, `validateDoc`, `MontiError`)은 [core.md](core.md)를 따른다. 내보내기·가져오기 이관 합의는 [plugins-and-cli.md](plugins-and-cli.md) 4절에, 이후 MDX 형식을 연결할 구조는 [mdx.md](mdx.md)에 있다.

## 1. 경계와 원칙

판단 기준은 하나다. **"Monti의 Operation 체계(`data.export`·`data.import`)로 콘텐츠를 안전하게 내보내고 가져오며, 파일·미디어·형식(`TransferFormat`) 확장을 도메인 로직 중복 없이 얹는 데 필요한가?"**

**`transfer`가 하는 일**
- **코어 서버 플러그인 (`transfer()`) — `data.export` · `data.import` Operation**:
  - `monti.config.ts`에 `plugins: [transfer()]` 한 줄로 `data.export`(`defineRead`)와 `data.import`(`defineWrite`)를 엔진에 등록한다. 추가 배선 없이 `@monti-cms/cli`(`monti data export`, `monti data import --input - --dry-run`), `@monti-cms/http`(`POST /api/data/export`, `POST /api/data/import?dryRun=true`), 관리자 UI, `monti.spec()`에서 모두 같은 파이프라인으로 동작한다.
  - 내부 구현은 코어의 단방향 `ctx.core` 공개 Operation만 사용한다(코어 테이블 직접 SQL·`trx` 직접 쓰기 없음, 순환 호출 구조적 불가).
  - **`data.export`**: 활성 폴더·미디어(메타데이터+공개 읽기 `url`)·템플릿·글(모든 언어와 작업본·발행본·변경본)을 순수 JSON `TransferBundle`로 반환한다.
  - **`data.import`**: JSON `TransferBundle`과 선택 `mediaKeys`(사전에 `media.startUpload` + HTTP `PUT`으로 올린 미디어 키 맵)를 받아 한 트랜잭션 안에서 원자적으로 복원한다. 지워진 필드·조건부 분기·비활성 본문과 매핑 불가(`relation.to` 불일치 포함) 참조를 정리해 경고(`warnings`)로 남기고, 필수 참조가 빠진 발행본은 초안으로 낮춰 보존한다(`downgraded_to_draft`). `validateDoc` 본문 검사에 걸린 글·템플릿과 없는 컬렉션·원문 언어 항목만 건너뛴다(`skipped`, 2026-11-18 결정). `defineWrite`이므로 `monti.dryRun`, CLI `--dry-run`, HTTP `?dryRun=true`가 네이티브로 동작한다.
- **파일 · 미디어 · 형식 보조 계층 (`exportTo` · `importFrom`, `TransferTarget` · `TransferSource`, `TransferFormat` · `jsonFormat`)**:
  - Operation은 서버 파일 경로와 바이너리 스트림을 다루지 않는다(HTTP 보안 경계 및 JSON RPC 원칙).
  - 오프라인 디렉터리 백업(미디어 바이너리 파일 포함)이나 추후 `@monti-cms/mdx`의 `mdxFormat` 연결은 같은 패키지의 얇은 보조 함수 `exportTo`·`importFrom`이 `data.export`·`media.startUpload`·`data.import` Operation을 감싸서 수행한다. 도메인 로직 중복이 없다.
  - 저장소 어댑터(`dirTarget`·`dirSource`·`memoryStore`)는 경로 탈출(`..`, 절대 경로, 역슬래시, NUL, 심볼릭 링크 이탈)과 읽기 전 `maxBytes` 초과를 차단한다.

**`transfer`가 하지 않는 일**
- 민감 리소스·인증·비밀값 이관(`admin`, `session`, `api_keys`, `config.storage`, `config.plugins`, `MONTI_SECRET`, `DATABASE_URL`).
- 휴지통 항목(`trash`), 번역 확인 이력(`translationStatus`), DB 생성 메타데이터(원본 UUID·`created_at`·`updated_at` 및 `updated_at` 기반 관리자 목록 순서) 복원.
- `schema.update`·`config.update` 호출(대상 사이트의 `monti.schema.ts`·`monti.config.ts`가 기준이며, 내보낸 `schema`·`site.name`은 참고 메타데이터로만 기록한다).
- Markdown·MDX 변환 문법(`@monti-cms/mdx`), ZIP·TAR 압축(외부 어댑터가 `TransferTarget`·`TransferSource`로 연결), 관리자 화면 UI(`@monti-cms/admin`).
- 충돌 시 기존 템플릿·글 덮어쓰기/병합(`onConflict` 정책은 2단계 이후; 현재는 동일 경로 활성 폴더만 재사용하고 템플릿 이름·글 슬러그 충돌은 `CONFLICT`로 롤백한다).

> **HTTP 본문 크기 참고**: `@monti-cms/http`는 JSON 요청 본문을 1 MiB로 제한한다([http.md](http.md)). 대용량 전체 복원은 CLI(`monti data import --input -`), `importFrom`, 또는 `collections` 분할 내보내기/가져오기를 사용한다.

## 2. 공개 API

```ts
import type { Doc, DocIssue, Monti, Plugin, Schema, ValidateDocOptions } from "@monti-cms/core";

export interface ExportedFolder {
	id: string;
	scope: string;
	name: string;
	parent_id: string | null;
}

export interface ExportedMedia {
	id: string;
	folder_id: string | null;
	filename: string;
	mime_type: string;
	/** 내보내기 시 기록하며, 파일 가져오기 시 지정되어 있으면 실제 파일 바이트 길이와 일치해야 한다(커스텀 형식은 생략 가능). */
	size?: number;
	width: number | null;
	height: number | null;
	/** `data.export`가 반환하는 미디어 공개 읽기 주소. 파일 저장 시 `jsonFormat`·`exportTo`는 `file`로 대체한다. */
	url?: string;
	/** 파일 번들 내 바이너리 상대 경로(예: `"media/<id>.png"`). */
	file?: string;
}

export interface ExportedTemplate {
	id: string;
	collection: string;
	name: string;
	content: Doc;
}

export interface ExportedCopy {
	slug: string | null;
	fields: Record<string, unknown>;
	body?: Doc;
}

/**
 * 글 한 언어의 상태. 불가능한 조합을 타입에서 제거한다:
 * - `published` 없음: `"draft"`
 * - `published` 있고 `published.copy` 없음: `"published"` (`draft`와 내용 동일)
 * - `published` 있고 `published.copy` 있음: `"changed"` (`published.copy`가 발행본, `draft`가 최신 작업본)
 */
export interface ExportedEntryLocale {
	draft: ExportedCopy;
	published?: {
		/** ISO 8601 발행 시각. */
		published_at: string;
		/** 작업본과 발행본이 다를 때만 담는 발행본 스냅샷. */
		copy?: ExportedCopy;
	};
}

export interface ExportedEntry {
	id: string;
	collection: string;
	source_locale: string;
	folder_id: string | null;
	locales: Record<string, ExportedEntryLocale>;
}

/** 모든 형식이 공유하는 정규 중간 표현(IR). 번들 내부 ID는 모두 UUID이며 비교·매핑 시 소문자로 정규화한다. */
export interface TransferBundle {
	version: 1;
	exportedAt?: string;
	site?: { name: string };
	schema?: Schema;
	folders: ExportedFolder[];
	media: ExportedMedia[];
	templates: ExportedTemplate[];
	entries: ExportedEntry[];
}

/** `data.export` Operation 입력. */
export interface DataExportInput {
	/** 내보낼 컬렉션 이름 목록(생략하면 스키마의 모든 컬렉션). 빈 배열·중복·없는 컬렉션은 `BAD_REQUEST`. */
	collections?: string[];
	/** 미디어 라이브러리·`"media"` 폴더 포함 여부(기본: `true`). */
	includeMedia?: boolean;
}

/** `data.import` Operation 입력. */
export interface DataImportInput {
	bundle: TransferBundle;
	/** 사전에 `media.startUpload` + HTTP `PUT`으로 올린 미디어 매핑(옛 미디어 UUID → 발급된 업로드 `key`). */
	mediaKeys?: Record<string, string>;
}

export type ImportSkipped =
	| { kind: "folder"; id: string; scope: string; name: string; reason: "unknown_collection" }
	| { kind: "template"; id: string; collection: string; name: string; reason: "unknown_collection" }
	| { kind: "template"; id: string; collection: string; name: string; reason: "invalid_body"; issues: DocIssue[] }
	| { kind: "entry"; id: string; collection: string; reason: "unknown_collection" | "unknown_locale" }
	| { kind: "entry"; id: string; collection: string; reason: "invalid_body"; issues: DocIssue[] };

export type ImportWarning =
	| { kind: "dropped_field"; collection: string; entryId: string; locale: string; path: string }
	| { kind: "dropped_body"; collection: string; entryId: string; locale: string }
	| { kind: "dropped_locale"; collection: string; entryId: string; locale: string }
	| {
			kind: "dropped_reference";
			target: "entry" | "template";
			id: string;
			collection: string;
			locale?: string;
			path: string;
			refId: string;
	  }
	| {
			kind: "downgraded_to_draft";
			collection: string;
			entryId: string;
			locale: string;
			missing: string[];
	  };

/** `data.import` Operation 반환값. */
export interface ImportResult {
	counts: {
		foldersCreated: number;
		foldersReused: number;
		media: number;
		templates: number;
		entries: number;
	};
	skipped: ImportSkipped[];
	warnings: ImportWarning[];
	/** 옛 ID(소문자) → 새 ID 매핑. */
	idMap: {
		folders: Record<string, string>;
		media: Record<string, string>;
		templates: Record<string, string>;
		entries: Record<string, string>;
	};
}

/** `monti.config.ts`에 등록하는 서버 플러그인(`data.export`, `data.import` 제공). */
export function transfer(): Plugin;

/** `transfer()` 플러그인이 등록된 `monti`나 `dryRun`·`transaction`의 `tx`에서 `data` 작업을 타입 안전하게 꺼내는 보조 함수. */
export interface DataClient {
	export(input?: DataExportInput): Promise<TransferBundle>;
	import(input: DataImportInput): Promise<ImportResult>;
}
export function dataOf(monti: Monti): DataClient;
export function dataOf(tx: Parameters<Parameters<Monti["dryRun"]>[0]>[0]): Pick<DataClient, "import">;

// ---- 파일 · 미디어 · 형식 보조 API ----

export interface TransferTarget {
	write(path: string, data: Uint8Array | string): Promise<void>;
}

export interface ReadFileOptions {
	/** 읽기 전에 적용할 최대 바이트 상한(`1..2_147_483_647`). 초과 시 `BAD_REQUEST`. */
	maxBytes?: number;
}

export interface TransferSource {
	list(): Promise<string[]>;
	read(path: string, options?: ReadFileOptions): Promise<Uint8Array | null>;
}

/** 형식에 전달하는 최소 설정(`storage`·`plugins` 등 서버 민감 객체는 넘기지 않는다). */
export interface FormatWriteContext {
	docOptions: ValidateDocOptions;
}

export interface FormatReadContext {
	schema: Schema;
	docOptions: ValidateDocOptions;
}

/** 콘텐츠 형식 계약(JSON, MDX 등): 바이너리 미디어 전송은 `exportTo`·`importFrom`이 맡고 형식은 번들 데이터만 읽고 쓴다. */
export interface TransferFormat {
	readonly name: string;
	write(bundle: TransferBundle, target: TransferTarget, ctx: FormatWriteContext): Promise<void>;
	read(source: TransferSource, ctx: FormatReadContext): Promise<TransferBundle>;
}

export interface ExportToOptions extends DataExportInput {
	/** 사용할 형식(기본: `jsonFormat`). */
	format?: TransferFormat;
	/** 미디어 파일 1건 최대 바이트 상한(`1..2_147_483_647`, 기본: `2_147_483_647`). */
	maxMediaBytes?: number;
	signal?: AbortSignal;
}

export interface ExportToResult {
	format: string;
	counts: {
		folders: number;
		media: number;
		templates: number;
		entries: number;
	};
}

export interface ImportFromOptions {
	/** 사용할 형식(기본: `jsonFormat`). */
	format?: TransferFormat;
	/** `true`이면 외부 미디어 업로드와 DB 커밋 없이 `monti.dryRun`으로 `data.import`를 시험 실행한다(기본: `false`). */
	dryRun?: boolean;
	/** 미디어 파일 1건 최대 바이트 상한(`1..2_147_483_647`, 기본: `2_147_483_647`). */
	maxMediaBytes?: number;
	signal?: AbortSignal;
}

export interface ImportFromResult extends ImportResult {
	format: string;
	dryRun: boolean;
}

export function dirTarget(rootDir: string): TransferTarget;
export function dirSource(rootDir: string): TransferSource;
export function memoryStore(initial?: Readonly<Record<string, Uint8Array | string>>): TransferTarget & TransferSource;
export const jsonFormat: TransferFormat;
export function exportTo(monti: Monti, target: TransferTarget, options?: ExportToOptions): Promise<ExportToResult>;
export function importFrom(monti: Monti, source: TransferSource, options?: ImportFromOptions): Promise<ImportFromResult>;
```

- **최소 의존성**: 런타임 의존성은 `@monti-cms/core`와 `zod`뿐이며, ZIP 라이브러리나 DB 드라이버(`pg`·`kysely`)에 직접 의존하지 않는다.

## 3. 저장소와 `jsonFormat` 규칙

### 3.1 상대 경로 검증 및 바이트 상한 (`dirTarget`·`dirSource`·`memoryStore` 공통)
- 모든 경로는 `/`로 구분된 정규 상대 경로여야 한다. 빈 문자열, 선행·후행 `/`, 연속 `//`, `.` 또는 `..` 세그먼트, 역슬래시 `\`, NUL 바이트 `\0`이 들어 있으면 `BAD_REQUEST`로 거절한다.
- `read(path, { maxBytes })`는 `maxBytes`가 주어지면 파일 전체를 메모리에 올리기 전에 크기(`stat.size` 또는 버퍼 길이)를 확인해 초과 시 `BAD_REQUEST`로 거절한다. `maxBytes` 자체는 `1..2_147_483_647` 정수여야 한다.
- `dirTarget`·`dirSource`는 기준 디렉터리(`rootDir`)의 실제 경로(`realpath`) 밖으로 벗어나는 심볼릭 링크를 읽기·쓰기·목록 조회 모두에서 차단한다(`BAD_REQUEST`). 정적 디렉터리(로컬 프로세스의 동시 심볼릭 링크 교체 TOCTOU 제외)를 신뢰 경계로 삼는다.
- `memoryStore`는 쓰고 읽는 `Uint8Array`를 복사해 외부 변이로부터 저장소를 격리한다.

### 3.2 `jsonFormat` 파일 레이아웃
```text
<root>/
├── folders.json           # ExportedFolder[] (scope → id 순 정렬)
├── media.json             # ExportedMedia[] (id 순 정렬)
├── templates.json         # ExportedTemplate[] (collection → id 순 정렬)
├── entries/
│   ├── posts.json         # ExportedEntry[] (id 순 정렬, 일반 이름)
│   └── <encoded>.json     # `/`·대문자 등이 섞인 컬렉션은 충돌 없는 인코딩 이름
├── media/
│   └── <id>[.<ext>]       # 미디어 바이너리 파일 (`exportTo`·`importFrom`이 기록·읽기)
└── manifest.json          # 마지막에 기록: { version: 1, format: "json", exportedAt, site, schema, entryFiles }
```

- **컬렉션 파일명 인코딩과 `manifest.entryFiles`**:
  - 컬렉션 이름이 `/^[a-z0-9_-]+$/`이고 `"__"`로 시작하지 않으면 `entries/<collection>.json`을 쓰고, 그 밖의 문자(슬래시·대문자·공백·`"__"` 접두사 등)가 들어 있으면 일반 이름 공간과 절대 겹치지 않도록 `"__"` 접두사를 붙인 `entries/__<sha256-hex-32>.json`으로 기록한다.
  - `manifest.json`의 `entryFiles` 배열(`Array<{ collection: string; file: string }>`)에 이번 내보내기에서 기록한 모든 글 파일을 명시하고, `manifest.json`을 가장 마지막에 기록한다.
  - `jsonFormat.read`는 `source.list()`로 `entries/`를 훑지 않고 **`manifest.entryFiles`에 적힌 파일만** 읽는다. 기존 출력 디렉터리에 다른 컬렉션으로 다시 내보내도 이전 글 파일이 섞여 읽히지 않는다.
- **무결성·안전 검증 (`jsonFormat.read`)**:
  - 메타데이터 JSON 파일 1건당 기본 읽기 상한(`50 MiB`, `maxBytes`)을 적용한다.
  - `manifest.json`, `folders.json`, `media.json`, `templates.json`, 그리고 `manifest.entryFiles`의 모든 파일이 존재하고 유효한 JSON이어야 하며, 누락·문법 오류·`version !== 1`·`format !== "json"`·중복 `entryFiles`·`entries/` 밖 경로·파일 안 글의 `collection` 불일치는 모두 `BAD_REQUEST`로 거절한다.
  - JSON 문자열 안에 PostgreSQL `jsonb`가 거절하는 NUL 문자(`\u0000`)가 들어 있으면 `BAD_REQUEST`로 거절한다.
  - 모든 동적 키 참조는 `Object.hasOwn`과 `Map`을 사용해 프로토타입 키(`__proto__`, `constructor`, `toString`) 오염·오참조를 차단한다.

## 4. `transfer()` 플러그인 Operation 규칙

### 4.1 `data.export` (`defineRead`)
1. `ctx.core.schema.get()`과 `ctx.core.config.get()`으로 스키마, 사이트 이름(`config.name`), 저장소 유무(`config.storage !== undefined`)를 읽는다. `admin`·`session`·`api_keys`·`storage`·`plugins` 등 민감 정보는 절대 포함하지 않는다.
2. `collections`를 지정하면 빈 배열·중복·스키마에 없는 컬렉션 이름을 `BAD_REQUEST`로 거절하고, 지정한 컬렉션의 폴더·템플릿·글만 수집한다. `schema` 참고 스냅샷에는 내보낸 컬렉션만 추려 담는다.
3. 각 컬렉션의 글은 `ctx.core.entries.list({ collection, draft: true, sort: "created_at", order: "asc", limit: 200, offset })`으로 끝까지 페이지네이션해 수집하고 `id` 기준으로 중복을 제거한다. 나머지 언어 작업본은 `ctx.core.entries.get({ id, locale, draft: true })`로, `state === "changed"`인 언어의 발행본은 `ctx.core.entries.get({ id, locale })`로 읽는다.
4. `includeMedia !== false`이고 `config.storage !== undefined`이면 `ctx.core.folders.list({ scope: "media" })`와 `ctx.core.media.list({ sort: "created_at", order: "asc", limit: 200, offset })`으로 끝까지 페이지네이션해 수집하고 `id` 기준으로 중복을 제거한다. 각 미디어 항목에 `url`을 담아 반환한다. `includeMedia === false`이거나 `config.storage === undefined`이면 `media: []`로 둔다(스토리지 미설정 사이트에서도 실패하지 않는다).
5. **동시 변경 경계**: `data.export`는 공개 읽기 호출을 순차 실행한다. 다중 페이지 조회 중 첫 페이지의 `total`과 이후 페이지의 `total`이 달라지거나 수집된 고유 항목 수가 `total`과 어긋나면 조용히 누락하지 않고 `CONFLICT`로, `entries.get`이 `NOT_FOUND`를 내면 그대로 실패한다.

### 4.2 `data.import` (`defineWrite`)
`defineWrite`이므로 직접 호출(`monti.data.import`), `monti.transaction`, `monti.dryRun`, CLI `--dry-run`, HTTP `?dryRun=true` 모두 동일한 단일 트랜잭션 경로로 실행된다. 입력 Zod 스키마는 `z.toJSONSchema({ io: "input" })`(`monti.spec()`, `specOf([transfer()])`)로 안전하게 변환되는 구성만 사용한다(`z.custom`, `z.date`, 단독 `z.transform` 금지).
- **원자성 경계**: 단독 호출(`monti.data.import`, CLI, HTTP, `importFrom`)에서는 어떤 오류가 나든 단일 트랜잭션 전체가 롤백된다. 호출자가 직접 연 `monti.transaction` 안에서 `data.import` 실행 중 발생한 오류를 `try/catch`로 잡고 정상 반환하더라도 [core.md](core.md) 3.4절 규칙에 따라 바깥 트랜잭션 전체가 실패하고 롤백된다.

1. **번들 구조·깊이·무결성 사전 검증**:
   - 재귀 Zod 검증 전에 번들 객체의 최대 중첩 깊이(`64`단계)를 먼저 검사해 지나치게 깊은 JSON으로 인한 스택 오버플로(`RangeError`)를 `BAD_REQUEST`로 차단한다.
   - `bundle`을 Zod 번들 스키마로 검증하고 모든 UUID(`id`, `parent_id`, `folder_id`, 참조 ID, `mediaKeys` 키)를 소문자로 정규화한다. `bundle.media[i].url`은 `StorageAdapter.url` 공개 읽기 메타데이터로 취급하며 가져오기에서는 사용하지 않는다(`exportTo`는 파일 저장 시 `url`을 제거한다).
   - 미디어의 `width`·`height`는 `null` 또는 `1..2_147_483_647` 정수여야 하며, `size`가 주어지면 `0..2_147_483_647` 정수여야 한다.
   - `folders`·`media`·`templates`·`entries` 각 배열 안의 중복 `id`, 번들 문자열 안의 NUL 문자(`\u0000`), `source_locale`의 `locales` 누락, `published.copy.body`가 있는데 `draft.body`가 없는 조합은 `BAD_REQUEST`로 거절한다.
   - 폴더 부모 그래프를 `scope` 사전순 + 범위 내 위상 정렬로 검증해 순환 참조·없는 부모·다른 범위 부모를 `BAD_REQUEST`로 거절한다. 미디어·글의 `folder_id`가 번들에 없거나 다른 범위 폴더를 가리켜도 `BAD_REQUEST`로 거절한다.
   - `mediaKeys`가 주어지면 모든 키가 `bundle.media`에 존재하는 ID이고 값이 비어 있지 않은 문자열이어야 하며(`BAD_REQUEST`), 1건 이상이면 `ctx.config.storage !== undefined`여야 한다(`BAD_REQUEST`).
2. **대상 스키마 대조와 지워진 필드 정리**:
   - 대상 `schema.collections`에 없는 컬렉션의 폴더·템플릿·글은 `skipped`(`reason: "unknown_collection"`)로 건너뛴다.
   - 대상 `schema.locales`에 없는 `source_locale` 글은 `skipped`(`reason: "unknown_locale"`)로 건너뛰고, 추가 번역 언어만 없으면 그 언어만 제외해 `warnings`(`dropped_locale`)에 기록한다.
   - 대상 컬렉션에 없는 최상위 필드, 사라진 조건부 분기·하위 필드, `body !== true` 컬렉션의 `body`는 제거하고 `warnings`(`dropped_field`·`dropped_body`)에 기록한다.
   - 남아 있는 필드의 값이 대상 필드 타입·제약(`text.max`, `select.options`, `number`, `date`, `boolean`, `uuid` 등)과 어긋나면 번들 글 `id`와 필드 경로를 담아 `BAD_REQUEST`로 거절한다.
3. **깊이 안전 참조 정리, 본문 검사(`validateDoc`), 발행 가능 여부 판정**:
   - 이번 가져오기에서 실제로 등록될 미디어 집합(`activeMediaIds` = `mediaKeys`에 포함된 번들 미디어 ID) 밖을 가리키는 본문·템플릿의 `attrs.mediaId`·`attrs.mediaIds`를 블록 중첩 32단계 상한과 `Array.isArray(block.children)` 검사를 지키며 제거하고 `warnings`(`dropped_reference`)에 기록한다.
   - 살아남은 모든 템플릿 `content`와 글의 유지된 언어(`draft.body`·`published.copy.body`)를 `validateDoc(doc, ctx.config)`로 검사해, 문제가 나온 템플릿·글만 건너뛰고 `skipped`(`reason: "invalid_body"`, `issues`)에 기록한다(글은 한 언어라도 걸리면 글 전체를 건너뛴다).
   - 살아남은 `survivingEntryIds`(컬렉션 포함)와 `activeMediaIds` 기준으로 글 필드에서 매핑 불가 또는 `relation.to` 불일치 참조를 제거하고 `warnings`(`dropped_reference`)에 기록한다.
   - 발행 대상 언어에서 정리 뒤 `slug === null`이거나 `required: true` 필드(선택된 조건부 분기 하위 필수 필드 포함)가 비었으면 전체 롤백 대신 **초안으로만 저장**하고 `warnings`(`downgraded_to_draft`)에 기록한다.
4. **원자적 기록 (`ctx.core`, 트랜잭션 전체 잠금 순서 고정)**:
   - 교착(`40P01`)을 막기 위해 이번 가져오기에서 건드리는 모든 범위(`scope`: 폴더 범위 + `mediaKeys`가 있으면 `"media"` + 살아남은 글 컬렉션)를 core의 `trash.delete`·`entries.update(move)`와 동일한 **단일 사전순(`sort()`) 루프**로 처리한다:
     - `scope === "media"`: `"media"` 기존 활성 폴더 조회·위상 정렬 생성/재사용 → `mediaKeys` 항목을 **`key` 사전순**으로 `ctx.core.media.create({ folder_id, key, filename, width, height })` 등록해 `mediaIdMap` 완성(범위 잠금 → 키 잠금 순서가 core와 일치, `monti.dryRun`에서는 롤백되며 `loose_files` 티켓 유지).
     - 컬렉션 `scope`: 해당 컬렉션 기존 활성 폴더 조회·위상 정렬 생성/재사용 → 해당 컬렉션 글의 **1단계(껍데기 생성)**: `ctx.core.entries.create({ collection, locale: source_locale, slug: null, folder_id })`로 `entryIdMap`을 채우고 추가 언어를 `ctx.core.entries.addLocale({ id, locale, slug: null })`로 추가(필드·본문 없음).
     - *(동시 가져오기가 같은 새 폴더를 만들면 뒤쪽은 `CONFLICT`로 롤백한다.)*
   - 모든 범위 잠금과 미디어·글 껍데기가 확보된 뒤:
     - 살아남은 템플릿을 컬렉션 사전순으로 `ctx.core.templates.create`로 저장한다(중복 `(collection, name)`은 코어 엔진이 `CONFLICT`로 롤백).
     - **2단계(발행본 복원)**: 컬렉션 사전순·`id` 사전순으로 발행 대상 `(entry, locale)`마다 발행본 내용의 미디어·관계 ID를 치환해 `ctx.core.entries.update` 성공 반환값의 작업본 `updated_at`을 ISO 8601 문자열로 바꿔 같은 트랜잭션에서 `ctx.core.entries.publish({ id, locale, expected_updated_at, expected_published: null, published_at })`를 실행한다. 원본 번들의 수정 시각이 아닌 대상 DB의 직전 저장 버전을 사용한다. `published.copy`가 있는 변경본이면 다음 글의 발행 슬러그와 겹치지 않도록 작업본 슬러그를 일시적으로 `null`로 비운다.
       - *공개 API 경계*: 대상 DB에 이미 같은 슬러그의 미발행 초안이 있고 번들에 그 슬러그를 발행본으로 가진 변경본이 있으면, 발행 직전 작업본을 거치는 core 구조상 `CONFLICT`로 거절된다.
     - **3단계(최종 작업본 복원)**: 컬렉션 사전순·`id` 사전순으로 초안 전용과 변경본(`published.copy` 있음) `(entry, locale)`마다 `draft`의 미디어·관계 ID를 치환해 `ctx.core.entries.update`를 실행한다.

## 5. 파일 · 미디어 · 형식 보조 계층 (`exportTo` · `importFrom`)

- **`exportTo(monti, target, options?)`**:
  1. `maxMediaBytes`(`1..2_147_483_647` 정수)를 검증하고 `dataOf(monti).export({ collections, includeMedia })`로 번들을 수집한다(`transfer()` 플러그인이 등록되어 있지 않으면 `BAD_REQUEST`).
  2. 각 미디어의 `url`이 `http:` 또는 `https:`인지 검증한 뒤 `fetch(url, { signal, redirect: "error" })`로 스트림 다운로드해 `maxMediaBytes` 초과 시 즉시 `BAD_REQUEST`로 중단한다. HTTP 오류·네트워크 실패 시 URL 쿼리·헤더 비밀값을 가리고 미디어 `id`·`filename`·상태 코드만 오류에 담는다.
  3. 원본 `filename`의 마지막 안전한 ASCII 확장자(`/^\.[a-z0-9]{1,10}$/i`, 소문자화)만 붙여 `media/<id>[.<ext>]` 경로에 바이너리를 기록하고, 번들의 미디어 항목에서 `url`을 빼고 `file`을 채운 뒤 `format.write(bundle, target, { docOptions })`를 호출한다(`docOptions`는 `{ blocks, marks }`만 포함).
- **`importFrom(monti, source, options?)`**:
  1. `maxMediaBytes` 검증, `transfer()` 플러그인 등록 확인, `schema`·`config` 조회 후 `format.read(source, { schema, docOptions })`로 번들을 읽는다.
  2. `bundle.media`가 1건 이상이면 `config.storage !== undefined`인지 먼저 확인하고, 각 미디어의 `file` 경로를 상대 경로 규칙으로 검증한 뒤 `source.read(media.file, { maxBytes: maxMediaBytes })`로 읽어 파일 누락·`size` 불일치·상한 초과를 업로드 전에 `BAD_REQUEST`로 거절한다.
  3. **`dryRun !== true` (기본)**: 각 미디어를 `monti.media.startUpload({ mime_type, size: bytes.byteLength })` → `ticket.url` `http:`/`https:` 검증 → `fetch(ticket.url, { method: "PUT", headers: ticket.headers, body: bytes, redirect: "error", signal })`로 업로드(오류 시 서명 URL 쿼리·헤더 마스킹)해 `mediaKeys`를 만든 뒤 `dataOf(monti).import({ bundle, mediaKeys })`를 호출한다. (뒤이은 DB 트랜잭션이 실패하면 콘텐츠 DB는 롤백되고, 먼저 올라간 파일은 `loose_files(kind = "upload")`로 남아 `removeLooseFiles`가 정리한다.)
  4. **`dryRun === true`**: `media.startUpload`와 HTTP `PUT`을 전혀 호출하지 않고 `monti.dryRun((tx) => dataOf(tx).import({ bundle }))`를 호출해 롤백한 뒤, `idMap`을 빈 객체로 비워 반환한다(외부 업로드가 없으므로 `mediaKeys` 없이 실행되며, 미디어 참조가 없는 검증·폴더·템플릿·글 구조·충돌 검증을 수행하고 필수 미디어가 있는 발행 글은 초안 강등 경고로 보고된다).

## 6. 폴더 구조와 코드 규칙

`core`·`cli`·`ai`·`render`와 동일하게 단방향 층 구조, 함수 30줄 제한, `biome`·`dependency-cruiser`·`knip`·`jscpd`·`agent-guard/fence.mjs`·Stryker 변이 테스트를 따른다.

```text
packages/transfer/src/
├── index.ts                [공개 API] transfer(), dataOf(), exportTo(), importFrom(), store/format exports
├── types.ts                층 0: TransferBundle·TransferFormat·입출력·결과 타입
├── schema.ts               층 1: TransferBundle Zod 검증·UUID 소문자화·NUL 검사
├── store/                  층 1: 저장소 어댑터 및 경로·크기 보안
│   ├── path.ts             상대 경로 검증·미디어 안전 경로·컬렉션 파일명 인코딩
│   ├── memory.ts           memoryStore (버퍼 복사 격리·maxBytes 검사)
│   └── dir.ts              dirTarget·dirSource (심볼릭 링크·경로 탈출·사전 stat 크기 차단)
├── format/                 층 2: 내장 형식
│   └── json.ts             jsonFormat (manifest.entryFiles 기반 읽기·쓰기)
├── plugin/                 층 2: 코어 서버 플러그인 (`transfer()`)
│   ├── export.ts           data.export (ctx.core 공개 읽기 수집·페이지네이션·중복 제거)
│   ├── plan.ts             폴더 위상 정렬·스키마 대조·지워진 필드 제거·깊이 안전 validateDoc·발행 가능성 판정
│   ├── remap.ts            ID 소문자 치환·relation.to 일치 확인·매핑 불가 참조 정리
│   ├── import.ts           data.import (ctx.core 정렬된 scope 순서·3단계 글 복원)
│   └── plugin.ts           transfer() 조립
└── files/                  층 3: 파일·미디어·형식 연동 래퍼
    ├── media.ts            미디어 바이너리 HTTP 다운로드·startUpload+PUT 업로드(스킴·리다이렉트·크기·오류 마스킹)
    └── run.ts              dataOf·exportTo·importFrom 조율
```

- **단방향 의존**: `types.ts` → (`schema.ts`, `store/`) → (`format/`, `plugin/`) → `files/` → `index.ts`. `plugin/`은 `store/`·`format/`·`files/`를 알지 못한다.

## 7. 작업 단계

0. **선행 PR (`@monti-cms/core`)**: `ReadContext`·`WriteContext`·`EffectContext`에 코어 전용 단방향 `ctx.core` 추가 (`docs/refactor/core.md`·`docs/acceptance/core/engine.md` 승인 → 구현·테스트·Stryker → `dev` 머지).
1. **패키지 기반 세팅**: `packages/transfer` 뼈대(`package.json`, `tsconfig.json`, `biome.json`, `.dependency-cruiser.cjs`, `knip.jsonc`, `.jscpd.json`, `vitest.config.ts`, `stryker.config.mjs`, `env.d.ts`), `commitlint.config.mjs` `"transfer"` 스코프, 루트 `package.json` 린트·테스트·타입체크 연결.
2. **1단계 (`store/` + `schema.ts` + `format/`)**: [store-format.md](../acceptance/transfer/store-format.md) AC 승인 → 구현·테스트·Stryker.
3. **2단계 (`plugin/` — `transfer()` Operation)**: [operations.md](../acceptance/transfer/operations.md) AC 승인 → 실제 PostgreSQL 구현·테스트(CLI·HTTP 호환 확인 포함)·Stryker.
4. **3단계 (`files/` + `index.ts` — `exportTo`·`importFrom`)**: [files.md](../acceptance/transfer/files.md) AC 승인 → 실제 PostgreSQL + 로컬 `node:http` 서버 왕복 통합 테스트·Stryker.
5. **마무리**: `README.md`·`README.ko.md` 작성, 수직·수평 교차 리뷰 후 PR 머지.

## 8. 정하지 않은 것 (2단계 이후)

- `@monti-cms/mdx`의 `TransferFormat` 구현(`mdxFormat`) 연결.
- `@monti-cms/cli`의 디렉터리·미디어 파일 묶음 전용 단축 명령(`monti export --out <dir>` 등; 순수 JSON `monti data export`·`monti data import --input - --dry-run`은 `transfer()` 등록 즉시 동작).
- 충돌 시 기존 글·템플릿 처리 정책(`onConflict: "fail" | "skip" | "overwrite"`).
- ZIP/TAR 단일 파일 아카이브용 `TransferTarget`·`TransferSource` 어댑터.
