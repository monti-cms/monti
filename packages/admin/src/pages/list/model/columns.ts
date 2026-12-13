import type { Collection, Field } from "../../../data/types.ts";

/** 목록 표의 열 종류. */
type ColumnKind = "status" | "title" | "slug" | "updated" | "field";

/** 스키마에서 뽑은 목록 열 한 칸의 정의. */
export interface ColumnDef {
	key: string;
	label: string;
	kind: ColumnKind;
	fieldType?: Field["type"];
	many?: boolean;
	sortable: boolean;
	filterable: boolean;
	required?: boolean;
	defaultVisible: boolean;
	to?: string;
	options?: readonly string[];
}

/** `localStorage`의 `monti.admin.listColumns`에 저장되는 컬렉션별 열 설정. */
export interface ColumnPrefs {
	order: string[];
	hidden: string[];
	widths: Record<string, number>;
}

/** 고정 열 라벨 묶음(i18n에서 주입). */
export interface ColumnLabels {
	status: string;
	title: string;
	slug: string;
	updated: string;
}

/** 빈 열 설정 기본값. */
export const EMPTY_COLUMN_PREFS: ColumnPrefs = { order: [], hidden: [], widths: {} };

function resolveTitleKey(fields: Record<string, Field>): string {
	if ("title" in fields) return "title";
	if ("name" in fields) return "name";
	return "title";
}

function fieldToColumn(key: string, field: Field): ColumnDef | null {
	if (field.type === "conditional") return null;
	const label = field.label ?? key;
	if (field.type === "media") {
		return { key, label, kind: "field", fieldType: "media", sortable: false, filterable: false, defaultVisible: false };
	}
	if (field.type === "relation") {
		return {
			key,
			label,
			kind: "field",
			fieldType: "relation",
			many: Boolean(field.many),
			to: field.to,
			sortable: false,
			filterable: true,
			defaultVisible: true,
		};
	}
	if (field.type === "select") {
		return {
			key,
			label,
			kind: "field",
			fieldType: "select",
			many: Boolean(field.many),
			options: field.options,
			sortable: !field.many,
			filterable: true,
			defaultVisible: true,
		};
	}
	if (field.type === "boolean") {
		return { key, label, kind: "field", fieldType: "boolean", sortable: true, filterable: true, defaultVisible: true };
	}
	const defaultVisible = key !== "summary";
	return { key, label, kind: "field", fieldType: field.type, sortable: true, filterable: false, defaultVisible };
}

/**
 * 컬렉션 스키마로부터 목록의 전체 열 정의와 기본 표시 여부를 계산한다.
 * 별도 `locales` 열은 만들지 않고, `conditional`은 제외하며, `body`와 추가 기본 열이 없는 컬렉션은 `slug`를 기본 열에 포함한다.
 */
export function deriveColumns(collection: Collection, labels: ColumnLabels): ColumnDef[] {
	const fields = collection.fields ?? {};
	const titleKey = resolveTitleKey(fields);
	const titleField = fields[titleKey];
	const extraCols: ColumnDef[] = [];
	for (const [key, field] of Object.entries(fields)) {
		if (key === titleKey) continue;
		const col = fieldToColumn(key, field);
		if (col !== null) extraCols.push(col);
	}
	const hasDefaultExtra = extraCols.some((col) => col.defaultVisible);
	const slugDefaultVisible = !collection.body && !hasDefaultExtra;
	const visibleExtras = extraCols.filter((col) => col.defaultVisible);
	const optionalExtras = extraCols.filter((col) => !col.defaultVisible);
	return [
		{ key: "status", label: labels.status, kind: "status", sortable: false, filterable: true, defaultVisible: true },
		{
			key: titleKey,
			label: titleField?.label ?? labels.title,
			kind: "title",
			fieldType: titleField?.type ?? "text",
			sortable: true,
			filterable: false,
			required: true,
			defaultVisible: true,
		},
		...visibleExtras,
		{
			key: "slug",
			label: labels.slug,
			kind: "slug",
			sortable: true,
			filterable: false,
			defaultVisible: slugDefaultVisible,
		},
		...optionalExtras,
		{
			key: "updated_at",
			label: labels.updated,
			kind: "updated",
			sortable: true,
			filterable: false,
			defaultVisible: true,
		},
	];
}

/** 기본 표시 열만 추린다. */
export function defaultColumns(columns: readonly ColumnDef[]): ColumnDef[] {
	return columns.filter((col) => col.defaultVisible);
}

/** 저장된 열 설정을 현재 스키마 열 정의와 병합해 정렬된 전체 열·보이는 열·숨김 집합을 돌려준다. */
export function mergeColumnPrefs(
	columns: readonly ColumnDef[],
	saved?: ColumnPrefs,
): { ordered: ColumnDef[]; visible: ColumnDef[]; hidden: Set<string> } {
	const byKey = new Map(columns.map((col) => [col.key, col]));
	const seen = new Set<string>();
	const ordered: ColumnDef[] = [];
	for (const key of saved?.order ?? []) {
		const col = byKey.get(key);
		if (col === undefined || seen.has(key)) continue;
		seen.add(key);
		ordered.push(col);
	}
	for (const col of columns) {
		if (seen.has(col.key)) continue;
		seen.add(col.key);
		ordered.push(col);
	}
	const hidden = new Set<string>();
	const savedHidden = saved ? new Set(saved.hidden) : null;
	for (const col of ordered) {
		if (col.required) continue;
		const isHidden = savedHidden ? savedHidden.has(col.key) : !col.defaultVisible;
		if (isHidden) hidden.add(col.key);
	}
	return { ordered, visible: ordered.filter((col) => !hidden.has(col.key)), hidden };
}

/** 열 표시/숨김을 토글한다. 숨김 불가 열(`required`)이나 없는 열은 변경하지 않는다. */
export function toggleColumn(columns: readonly ColumnDef[], prefs: ColumnPrefs, key: string): ColumnPrefs {
	const target = columns.find((col) => col.key === key);
	if (target === undefined || target.required) return prefs;
	const merged = mergeColumnPrefs(columns, prefs);
	const nextHidden = new Set(merged.hidden);
	if (nextHidden.has(key)) nextHidden.delete(key);
	else nextHidden.add(key);
	return {
		order: merged.ordered.map((col) => col.key),
		hidden: [...nextHidden],
		widths: { ...prefs.widths },
	};
}

/** 열을 앞(`-1`) 또는 뒤(`1`)로 한 칸 옮긴다. 경계 밖 이동은 무시한다. */
export function moveColumn(
	columns: readonly ColumnDef[],
	prefs: ColumnPrefs,
	key: string,
	direction: -1 | 1,
): ColumnPrefs {
	const merged = mergeColumnPrefs(columns, prefs);
	const order = merged.ordered.map((col) => col.key);
	const index = order.indexOf(key);
	const targetIndex = index + direction;
	if (index < 0 || targetIndex < 0 || targetIndex >= order.length) return prefs;
	const next = [...order];
	const [moved] = next.splice(index, 1);
	if (moved === undefined) return prefs;
	next.splice(targetIndex, 0, moved);
	return { order: next, hidden: [...merged.hidden], widths: { ...prefs.widths } };
}

const MIN_COL_PERCENT = 8;

function defaultWeight(col: ColumnDef): number {
	if (col.kind === "title") return 46;
	if (col.kind === "status" || col.kind === "updated") return 14;
	return 18;
}

/** 보이는 열들의 폭 비율(합계 100%)을 계산한다. 저장된 폭이 없거나 깨졌으면 기본 비율로 정규화한다. */
export function resolveColumnWidths(
	visible: readonly ColumnDef[],
	saved?: Readonly<Record<string, number>>,
): Record<string, number> {
	if (visible.length === 0) return {};
	const raw = visible.map((col) => {
		const stored = saved?.[col.key];
		return typeof stored === "number" && Number.isFinite(stored) && stored >= MIN_COL_PERCENT
			? stored
			: defaultWeight(col);
	});
	const sum = raw.reduce((acc, val) => acc + val, 0) || 100;
	const result: Record<string, number> = {};
	visible.forEach((col, idx) => {
		result[col.key] = Math.round(((raw[idx] ?? 10) / sum) * 1000) / 10;
	});
	return result;
}

/** 인접한 두 열(`index`, `index + 1`)의 폭을 전체 100% 안에서 서로 나눠 조절한다. */
export function resizeColumnPair(
	visible: readonly ColumnDef[],
	snapshotWidths: Readonly<Record<string, number>>,
	index: number,
	deltaPx: number,
	startWidthPx: number,
	nextStartWidthPx: number,
): Record<string, number> {
	const left = visible[index];
	const right = visible[index + 1];
	const pairPx = startWidthPx + nextStartWidthPx;
	if (!left || !right || pairPx <= 0) return { ...snapshotWidths };
	const leftPct = snapshotWidths[left.key] ?? MIN_COL_PERCENT;
	const rightPct = snapshotWidths[right.key] ?? MIN_COL_PERCENT;
	const pairPct = leftPct + rightPct;
	const minPct = Math.min(MIN_COL_PERCENT, pairPct / 2);
	const rawLeft = leftPct + (deltaPx / pairPx) * pairPct;
	const nextLeft = Math.round(Math.max(minPct, Math.min(pairPct - minPct, rawLeft)) * 10) / 10;
	const nextRight = Math.round((pairPct - nextLeft) * 10) / 10;
	return { ...snapshotWidths, [left.key]: nextLeft, [right.key]: nextRight };
}
