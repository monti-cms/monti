import type { MediaListInput } from "../../../data/types.ts";

// 미디어 화면과 미디어 피커가 함께 쓰는 파일 표시 · 목록 조건 계산.

export type MediaKind = NonNullable<MediaListInput["kind"]>;
export type MediaSort = NonNullable<MediaListInput["sort"]>;
export type MediaOrder = NonNullable<MediaListInput["order"]>;

/** 한 번에 이어 불러오는 파일 수. */
const BATCH_SIZE = 60;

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

export interface MediaListQueryParams {
	folderId: string | null;
	search: string;
	kind: MediaKind | "all";
	sort: MediaSort;
	order: MediaOrder;
	limit?: number;
	offset?: number;
}

/** 화면 상태에서 core `media.list` 입력 파라미터를 조립한다. */
export function buildMediaListInput(params: MediaListQueryParams): MediaListInput {
	const trimmed = params.search.trim().slice(0, MAX_SEARCH_LENGTH);
	const input: MediaListInput = {
		sort: params.sort,
		order: params.order,
		limit: params.limit ?? BATCH_SIZE,
		offset: params.offset ?? 0,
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

/** 미디어 화면에서 이 폴더를 여는 관리자 안의 자리. */
export function mediaFolderPath(folderId: string | null): string {
	return folderId ? `/media?folder=${encodeURIComponent(folderId)}` : "/media";
}
