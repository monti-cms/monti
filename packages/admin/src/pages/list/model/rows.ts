import type { Doc, Entry, PublicationState } from "../../../data/types.ts";

/** 목록 행의 표시 상태(원본 발행 상태 + 미번역). */
export type RowStatus = PublicationState | "untranslated";

/** 헤더 전체 선택 체크박스의 상태. */
export type HeaderCheckState = "none" | "some" | "all";

/** 선택 언어 기준으로 글 한 편의 행 상태와 원문 대체 여부를 판정한다. */
export function resolveRowStatus(
	entry: Entry,
	selectedLocale: string,
): { status: RowStatus; isFallback: boolean; sourceLocale: string } {
	const state = entry.locales[selectedLocale];
	if (state !== undefined) {
		return { status: state, isFallback: false, sourceLocale: entry.source_locale };
	}
	return { status: "untranslated", isFallback: true, sourceLocale: entry.source_locale };
}

/** 다건 관계·선택지 값을 최대 `maxVisible`(기본 2)개까지 쉼표로 잇고 남는 개수는 `+N`으로 줄인다. */
export function summarizeValues(values: readonly string[], maxVisible = 2): string {
	const cleaned = values.map((v) => v.trim()).filter((v) => v.length > 0);
	if (cleaned.length <= maxVisible) return cleaned.join(", ");
	const head = cleaned.slice(0, maxVisible).join(", ");
	return `${head} +${cleaned.length - maxVisible}`;
}

function docPlainText(doc: Doc | undefined): string {
	if (!doc?.blocks) return "";
	for (const block of doc.blocks) {
		if (!("content" in block) || !Array.isArray(block.content)) continue;
		const text = block.content
			.map((node) => ("text" in node && typeof node.text === "string" ? node.text : ""))
			.join("")
			.trim();
		if (text.length > 0) return text;
	}
	return "";
}

/** 시트 타일 안쪽에 표시할 발췌 문구(요약 필드 우선, 없으면 본문 첫 문단). */
export function extractExcerpt(entry: Entry): string {
	const summary = typeof entry.fields.summary === "string" ? entry.fields.summary.trim() : "";
	if (summary.length > 0) return summary;
	return docPlainText(entry.body);
}

/** 현재 페이지 글 기준 헤더 체크박스 상태(`none` · `some` · `all`)를 계산한다. */
export function headerCheckState(entries: readonly Entry[], selectedIds: ReadonlySet<string>): HeaderCheckState {
	if (entries.length === 0) return "none";
	let count = 0;
	for (const entry of entries) {
		if (selectedIds.has(entry.id)) count += 1;
	}
	if (count === 0) return "none";
	if (count === entries.length) return "all";
	return "some";
}

/** 글 한 편이 어느 언어라도 `published` 또는 `changed` 상태인지 판정한다(`TRH-RST-1`). */
export function entryHasPublished(entry: Entry): boolean {
	return Object.values(entry.locales).some((state) => state === "published" || state === "changed");
}

/** 선택된 글 중 어느 언어라도 발행본이 있는 글이 포함되었는지 판정한다. */
export function hasPublishedSelection(entries: readonly Entry[], selectedIds: ReadonlySet<string>): boolean {
	return entries.some((entry) => selectedIds.has(entry.id) && entryHasPublished(entry));
}

function selectedIdsByStatuses(
	entries: readonly Entry[],
	selectedIds: ReadonlySet<string>,
	selectedLocale: string,
	allowed: ReadonlySet<RowStatus>,
): string[] {
	const ids: string[] = [];
	for (const entry of entries) {
		if (!selectedIds.has(entry.id)) continue;
		const { status } = resolveRowStatus(entry, selectedLocale);
		if (allowed.has(status)) ids.push(entry.id);
	}
	return ids;
}

const PUBLISHABLE_STATES = new Set<RowStatus>(["draft", "changed"]);
const UNPUBLISHABLE_STATES = new Set<RowStatus>(["published", "changed"]);

/** 선택된 글 중 현재 언어로 발행 가능한 글 id 목록(`draft` · `changed`만 포함, 미번역·발행됨 제외). */
export function publishableIds(
	entries: readonly Entry[],
	selectedIds: ReadonlySet<string>,
	selectedLocale: string,
): string[] {
	return selectedIdsByStatuses(entries, selectedIds, selectedLocale, PUBLISHABLE_STATES);
}

/** 선택된 글 중 현재 언어로 발행 취소 가능한 글 id 목록(`published` · `changed`만 포함, 미번역·초안 제외). */
export function unpublishableIds(
	entries: readonly Entry[],
	selectedIds: ReadonlySet<string>,
	selectedLocale: string,
): string[] {
	return selectedIdsByStatuses(entries, selectedIds, selectedLocale, UNPUBLISHABLE_STATES);
}
