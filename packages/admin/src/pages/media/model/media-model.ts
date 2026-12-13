import type { MediaDetail, MediaListInput } from "../../../data/types.ts";

export type MediaKind = NonNullable<MediaListInput["kind"]>;
export type MediaSort = NonNullable<MediaListInput["sort"]>;
export type MediaOrder = NonNullable<MediaListInput["order"]>;
export type MediaViewMode = "grid" | "list";
export type MediaPageSize = 24 | 48 | 96;

export interface MediaViewPrefs {
	view: MediaViewMode;
	pageSize: MediaPageSize;
}

const DEFAULT_MEDIA_VIEW_PREFS: MediaViewPrefs = {
	view: "grid",
	pageSize: 24,
};

export const MEDIA_PAGE_SIZES: readonly MediaPageSize[] = [24, 48, 96];

const MIME_SUBTYPE_LABELS: Record<string, string> = {
	jpeg: "JPG",
	"svg+xml": "SVG",
	mpeg: "MP3",
	quicktime: "MOV",
	"x-msvideo": "AVI",
	plain: "TXT",
	"vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
	"vnd.openxmlformats-officedocument.spreadsheetml.sheet": "XLSX",
};

const KB = 1024;
const MB = 1024 * 1024;
const GB = 1024 * 1024 * 1024;
const MAX_SEARCH_LENGTH = 200;

/** 바이트 수를 읽기 쉬운 크기 문자열(`8 B` · `27 KB` · `2.1 MB` · `4.5 GB`)로 바꾼다. */
export function formatBytes(bytes: number): string {
	const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
	if (safe < KB) return `${Math.round(safe)} B`;
	if (safe < MB) return `${Math.round(safe / KB)} KB`;
	if (safe < GB) return `${(safe / MB).toFixed(1)} MB`;
	return `${(safe / GB).toFixed(1)} GB`;
}

function subtypeCodeOf(mimeType: string): string {
	const raw = (mimeType.split("/")[1] ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
	if (raw.length === 0 || raw === "octet-stream") return "FILE";
	return MIME_SUBTYPE_LABELS[raw] ?? raw.toUpperCase();
}

/** MIME 형식으로 한국어 파일 종류 라벨(`PNG 이미지` · `CSV 파일` 등)을 만든다. */
export function mediaKindLabel(mimeType: string): string {
	const top = mimeType.split("/")[0]?.toLowerCase();
	const code = subtypeCodeOf(mimeType);
	if (top === "image") return `${code} 이미지`;
	if (top === "video") return `${code} 동영상`;
	if (top === "audio") return `${code} 오디오`;
	return code === "FILE" ? "일반 파일" : `${code} 파일`;
}

/** 타일 아래 한 줄 메타 문자열(이미지는 `1600×900 · 27 KB`, 일반 파일은 `CSV · 8 B`)을 만든다. */
export function mediaMetaText(file: {
	mime_type: string;
	width: number | null;
	height: number | null;
	size: number;
}): string {
	const sizeText = formatBytes(file.size);
	if (file.mime_type.startsWith("image/") && file.width && file.height) {
		return `${file.width}×${file.height} · ${sizeText}`;
	}
	return `${subtypeCodeOf(file.mime_type)} · ${sizeText}`;
}

/** 마지막 점 기준으로 파일 이름과 확장자(`.png`)를 분리한다. 확장자가 없거나 점으로 시작하면 전체가 `stem`이다. */
export function splitFilename(filename: string): { stem: string; ext: string } {
	const dot = filename.lastIndexOf(".");
	if (dot <= 0 || dot === filename.length - 1) {
		return { stem: filename, ext: "" };
	}
	return { stem: filename.slice(0, dot), ext: filename.slice(dot) };
}

/** 수정한 `stem`의 앞뒤 공백을 정리해 확장자를 다시 붙인다. 비어 있으면 `null`을 돌려준다. */
export function joinFilename(stem: string, ext: string): string | null {
	const trimmed = stem.trim();
	if (trimmed.length === 0) return null;
	return `${trimmed}${ext}`;
}

export interface MediaListQueryParams {
	folderId: string | null;
	search: string;
	kind: MediaKind | "all";
	sort: MediaSort;
	order: MediaOrder;
	page: number;
	pageSize: MediaPageSize;
}

/** 화면 상태에서 core `media.list` 입력 파라미터를 조립한다. */
export function buildMediaListInput(params: MediaListQueryParams): MediaListInput {
	const trimmed = params.search.trim().slice(0, MAX_SEARCH_LENGTH);
	const safePage = Number.isInteger(params.page) && params.page >= 1 ? params.page : 1;
	const input: MediaListInput = {
		sort: params.sort,
		order: params.order,
		limit: params.pageSize,
		offset: (safePage - 1) * params.pageSize,
	};
	if (trimmed.length > 0) {
		input.search = trimmed;
	} else {
		input.folder_id = params.folderId;
	}
	if (params.kind !== "all") {
		input.kind = params.kind;
	}
	return input;
}

/** 전체 파일 수와 페이지 크기에 맞춰 범위 밖 페이지와 표시 범위(`from` · `to`)를 보정한다. */
export function clampMediaPage(
	total: number,
	page: number,
	pageSize: number,
): { page: number; totalPages: number; from: number; to: number } {
	if (total <= 0) {
		return { page: 1, totalPages: 1, from: 0, to: 0 };
	}
	const totalPages = Math.max(1, Math.ceil(total / pageSize));
	const safePage = Math.min(totalPages, Math.max(1, Number.isFinite(page) ? Math.floor(page) : 1));
	const from = (safePage - 1) * pageSize + 1;
	const to = Math.min(total, safePage * pageSize);
	return { page: safePage, totalPages, from, to };
}

function isMediaPageSize(value: unknown): value is MediaPageSize {
	return value === 24 || value === 48 || value === 96;
}

/** 저장된 미디어 보기 설정을 안전하게 해석한다. 손상되었거나 알 수 없는 값은 기본값으로 되돌린다. */
export function parseMediaViewPrefs(raw: unknown): MediaViewPrefs {
	let data: unknown = raw;
	if (typeof raw === "string") {
		try {
			data = JSON.parse(raw);
		} catch {
			return { ...DEFAULT_MEDIA_VIEW_PREFS };
		}
	}
	if (!data || typeof data !== "object") {
		return { ...DEFAULT_MEDIA_VIEW_PREFS };
	}
	const record = data as Record<string, unknown>;
	const view: MediaViewMode = record.view === "list" || record.view === "grid" ? record.view : "grid";
	const pageSize: MediaPageSize = isMediaPageSize(record.pageSize) ? record.pageSize : 24;
	return { view, pageSize };
}

export interface UniqueMediaUse {
	source_kind: MediaDetail["uses"][number]["source_kind"];
	source_id: string;
}

/** `media.get`의 `uses` 목록을 `(source_kind, source_id)` 단위로 중복 합산한다. */
export function dedupeMediaUses(uses: readonly MediaDetail["uses"][number][]): UniqueMediaUse[] {
	const seen = new Set<string>();
	const result: UniqueMediaUse[] = [];
	for (const use of uses) {
		const key = `${use.source_kind}:${use.source_id}`;
		if (seen.has(key)) continue;
		seen.add(key);
		result.push({ source_kind: use.source_kind, source_id: use.source_id });
	}
	return result;
}
