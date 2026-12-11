import type { Doc, DocIssue, Monti, MontiWriteClient, Schema, ValidateDocOptions } from "@monti-cms/core";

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
	/** `data.export`가 반환하는 미디어 공개 읽기 주소. 파일 저장 시 `exportTo`는 `file`로 대체한다. */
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
 * 글 한 언어의 상태:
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

/** `transfer()` 플러그인이 등록된 `monti`에서 `data.export`·`data.import`를 호출하는 클라이언트. */
export interface DataClient {
	export(input?: DataExportInput): Promise<TransferBundle>;
	import(input: DataImportInput): Promise<ImportResult>;
}

/** `monti.dryRun` 콜백이 받는 쓰기 전용 클라이언트 타입. */
export type DryRunClient = Parameters<Parameters<Monti["dryRun"]>[0]>[0] | MontiWriteClient<Record<never, never>>;

/** 파일 쓰기 대상(디렉터리·메모리 등). 모든 `path`는 `/` 구분 상대 경로다. */
export interface TransferTarget {
	write(path: string, data: Uint8Array | string): Promise<void>;
}

export interface ReadFileOptions {
	/** 읽기 전에 적용할 최대 바이트 상한(`1..2_147_483_647`). 초과 시 `BAD_REQUEST`. */
	maxBytes?: number;
}

/** 파일 읽기 출처(디렉터리·메모리 등). 모든 `path`는 `/` 구분 상대 경로다. */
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
