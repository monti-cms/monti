import type { Doc, Entry, PublicationState } from "../../../data/types.ts";
import { entryHasPublished } from "../../../entities/entry/model/entry.ts";
import type { ColumnDef } from "./columns.ts";

/** 목록 행의 표시 상태(원본 발행 상태 + 미번역). */
export type RowStatus = PublicationState | "untranslated";

/** `상태` 필터가 보여 주는 차례. `untranslated`는 다국어 사이트에서만 쓴다. */
export const ROW_STATUSES: readonly RowStatus[] = ["draft", "changed", "published", "untranslated"];

/** 고른 상태들에 `status`를 넣거나 뺀다. 고른 차례와 상관없이 보여 주는 차례로 돌려준다. */
export function toggleStatus(picked: readonly RowStatus[], status: RowStatus): RowStatus[] {
	return ROW_STATUSES.filter((item) => (item === status ? !picked.includes(item) : picked.includes(item)));
}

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

/** 선택 언어의 번역이 원문보다 낡았는지. 원문 언어로 보는 글과 원문으로 대신 보이는 글은 아니다. */
export function isOutdated(
	entry: Entry,
	selectedLocale: string,
	outdatedCounts?: ReadonlyMap<string, number>,
): boolean {
	const { isFallback, sourceLocale } = resolveRowStatus(entry, selectedLocale);
	return !isFallback && selectedLocale !== sourceLocale && (outdatedCounts?.get(entry.id) ?? 0) > 0;
}

/** 다건 관계·선택지 값을 최대 `maxVisible`(기본 2)개까지 쉼표로 잇고 남는 개수는 `+N`으로 줄인다. */
export function summarizeValues(values: readonly string[], maxVisible = 2): string {
	const cleaned = values.map((v) => v.trim()).filter((v) => v.length > 0);
	if (cleaned.length <= maxVisible) return cleaned.join(", ");
	const head = cleaned.slice(0, maxVisible).join(", ");
	return `${head} +${cleaned.length - maxVisible}`;
}

function docParagraphs(doc: Doc | undefined, maxCount: number): string[] {
	if (!doc?.blocks) return [];
	const lines: string[] = [];
	for (const block of doc.blocks) {
		if (!("content" in block) || !Array.isArray(block.content)) continue;
		const text = block.content
			.map((node) => ("text" in node && typeof node.text === "string" ? node.text : ""))
			.join("")
			.trim();
		if (text.length > 0) lines.push(text);
		if (lines.length >= maxCount) break;
	}
	return lines;
}

/** 시트 타일 미니어처 문서 미리보기에 표시할 문단 목록(요약 + 본문 문단 최대 3개). */
export function extractPreviewLines(entry: Entry): string[] {
	const summary = typeof entry.fields.summary === "string" ? entry.fields.summary.trim() : "";
	const bodyLines = docParagraphs(entry.body, 3);
	if (summary.length === 0) return bodyLines;
	const deduped = bodyLines.filter((line) => line !== summary);
	return [summary, ...deduped].slice(0, 3);
}

/** 스키마의 미디어 필드(대표 이미지 우선)에서 커버 미디어 ID를 뽑는다. */
export function extractCoverMediaId(entry: Entry, columns: readonly ColumnDef[]): string | undefined {
	const mediaCols = columns.filter((col) => col.fieldType === "media");
	const preferred = mediaCols.find((col) => col.key === "cover") ?? mediaCols[0];
	if (!preferred) return undefined;
	const raw = entry.fields[preferred.key];
	return typeof raw === "string" && raw.trim().length > 0 ? raw : undefined;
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
