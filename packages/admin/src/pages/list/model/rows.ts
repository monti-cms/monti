import type { Doc, Entry, Folder, PublicationState } from "../../../data/types.ts";
import type { ColumnDef } from "./columns.ts";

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

/** 폴더 트리 드롭다운 깊이별 들여쓰기 클래스(4단계부터 고정). */
export const FOLDER_TREE_OFFSET = ["", "ms-2", "ms-5", "ms-8"] as const;

export interface FolderTreeRow {
	folder: Folder;
	depth: number;
	parentName?: string;
}

/** 폴더 자기 자신과 모든 하위 폴더 id 집합(순환 이동 방지용). */
export function descendantFolderIds(folders: readonly Folder[], rootId: string): Set<string> {
	const blocked = new Set<string>([rootId]);
	let grew = true;
	while (grew) {
		grew = false;
		for (const folder of folders) {
			if (folder.parent_id !== null && blocked.has(folder.parent_id) && !blocked.has(folder.id)) {
				blocked.add(folder.id);
				grew = true;
			}
		}
	}
	return blocked;
}

/** 평면 폴더 목록을 부모-자식 깊이 순으로 펼쳐 트리 드롭다운에 쓸 행 목록을 만든다. */
export function flattenFolderTree(folders: readonly Folder[]): FolderTreeRow[] {
	const byId = new Map(folders.map((item) => [item.id, item]));
	const result: FolderTreeRow[] = [];
	const visited = new Set<string>();
	const visit = (parentId: string | null, depth: number) => {
		for (const folder of folders) {
			if (folder.parent_id !== parentId || visited.has(folder.id)) continue;
			visited.add(folder.id);
			const parentName = folder.parent_id ? byId.get(folder.parent_id)?.name : undefined;
			result.push({ folder, depth, parentName });
			visit(folder.id, depth + 1);
		}
	};
	visit(null, 0);
	for (const folder of folders) {
		if (!visited.has(folder.id)) result.push({ folder, depth: 0 });
	}
	return result;
}
