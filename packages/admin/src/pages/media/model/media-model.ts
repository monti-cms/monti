import type { MediaDetail } from "../../../data/types.ts";
import type { MediaPageSize } from "../../../entities/media/model/media-file.ts";

export type MediaViewMode = "grid" | "list";

export interface MediaViewPrefs {
	view: MediaViewMode;
	pageSize: MediaPageSize;
}

const DEFAULT_MEDIA_VIEW_PREFS: MediaViewPrefs = {
	view: "grid",
	pageSize: 24,
};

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
