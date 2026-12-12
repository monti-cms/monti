import { ColumnHeader, MenuGroup, MenuItem, MenuRadioGroup, MenuRadioItem, MenuSeparator } from "@monti-cms/shared-ui";
import { Close } from "@monti-cms/shared-ui/icons";
import type { ReactNode } from "react";
import type { ListSearch, ListSort } from "../../app/search.ts";
import { useMessages } from "../../i18n/i18n.tsx";
import type { ListColumn } from "./columns.ts";

/** 관계 필드의 거를 값 하나. */
export interface ValueOption {
	id: string;
	label: string;
}

export interface ColumnHeadProps {
	column: ListColumn;
	state: ListSearch;
	onState: (next: ListSearch) => void;
	/** 언어 열의 값: 코드와 관리자 화면 언어로 된 이름. */
	locales: readonly { code: string; name: string }[];
	/** 관계 열의 값: 그 필드가 가리킬 수 있는 글. */
	options: readonly ValueOption[];
	/** 열 숨기기(제목에는 없다). */
	onHide?: () => void;
	resize?: { value: number; onChange: (value: number, commit: boolean) => void; onReset: () => void };
}

const SORTS: Partial<Record<ListColumn["id"], ListSort>> = {
	title: "title",
	updated_at: "updated_at",
	published_at: "published_at",
	created_at: "created_at",
};

/** 정렬 열의 기본 방향: 날짜는 최근부터, 글자는 오름차순. */
const defaultOrder = (sort: ListSort) => (sort === "title" || sort === "slug" ? "asc" : "desc");

/** 지금 정렬(주소에 없으면 수정한 날 · 최근부터). */
export function sortOf(state: ListSearch): { sort: ListSort; order: "asc" | "desc" } {
	const sort = state.sort ?? "updated_at";
	return { sort, order: state.order ?? defaultOrder(sort) };
}

/** 거르기를 바꾸면 첫 쪽으로 간다. */
const filtered = (state: ListSearch, change: Partial<ListSearch>): ListSearch => ({
	...state,
	...change,
	page: undefined,
});

/**
 * 열 이름 칸 하나: 이름을 누르면 그 열의 메뉴(정렬 | 거를 값 | 열 숨기기, 해당하지 않는 부분은 뺀다). 필터가 켜지면 이름 자리에 칩이 서고,
 * 칩도 같은 메뉴를 연다(#564 `list.tsx`). 값을 하나 고르는 거르기라 고르면 닫힌다.
 */
export function ColumnHead({ column, state, onState, locales, options, onHide, resize }: ColumnHeadProps) {
	const t = useMessages().list;
	const current = sortOf(state);
	const sortable = SORTS[column.id];
	const sort = sortable !== undefined && current.sort === sortable ? current.order : undefined;

	const sortRows = sortable !== undefined && (
		<MenuRadioGroup
			value={sort ?? ""}
			onValueChange={(order) => onState({ ...state, sort: sortable, order: order as "asc" | "desc", page: undefined })}
		>
			{column.kind === "date" ? (
				<>
					<MenuRadioItem value="desc">{t.sortDate.desc}</MenuRadioItem>
					<MenuRadioItem value="asc">{t.sortDate.asc}</MenuRadioItem>
				</>
			) : (
				<>
					<MenuRadioItem value="asc">{t.sortText.asc}</MenuRadioItem>
					<MenuRadioItem value="desc">{t.sortText.desc}</MenuRadioItem>
				</>
			)}
		</MenuRadioGroup>
	);

	let values: ReactNode = null;
	let chip: { value: string; clear: ListSearch } | undefined;
	if (column.kind === "status") {
		values = (
			<MenuRadioGroup
				value={state.status ?? "all"}
				onValueChange={(next) =>
					onState(filtered(state, { status: next === "all" ? undefined : (next as ListSearch["status"]) }))
				}
			>
				<MenuRadioItem value="all">{t.statusFilter.all}</MenuRadioItem>
				<MenuRadioItem value="draft">{t.status.draft}</MenuRadioItem>
				<MenuRadioItem value="published">{t.status.published}</MenuRadioItem>
				<MenuRadioItem value="changed">{t.statusFilter.changed}</MenuRadioItem>
			</MenuRadioGroup>
		);
		if (state.status) chip = { value: t.status[state.status], clear: filtered(state, { status: undefined }) };
	} else if (column.kind === "locale") {
		values = (
			<MenuRadioGroup
				value={state.locale ?? ""}
				onValueChange={(next) => onState(filtered(state, { locale: next === "" ? undefined : next }))}
			>
				<MenuRadioItem value="">{t.allLocales}</MenuRadioItem>
				{locales.map((locale) => (
					<MenuRadioItem key={locale.code} value={locale.code}>
						{locale.name}
					</MenuRadioItem>
				))}
			</MenuRadioGroup>
		);
		const picked = locales.find((locale) => locale.code === state.locale);
		if (picked) chip = { value: picked.name, clear: filtered(state, { locale: undefined }) };
	} else if (column.kind === "relation") {
		const rel = state.rel ?? {};
		const without = () => {
			const { [column.field]: _gone, ...rest } = rel;
			return Object.keys(rest).length > 0 ? rest : undefined;
		};
		values = (
			<MenuRadioGroup
				value={rel[column.field] ?? ""}
				onValueChange={(next) =>
					onState(filtered(state, { rel: next === "" ? without() : { ...rel, [column.field]: next } }))
				}
			>
				<MenuRadioItem value="">{t.anyValue}</MenuRadioItem>
				{options.map((option) => (
					<MenuRadioItem key={option.id} value={option.id}>
						{option.label}
					</MenuRadioItem>
				))}
			</MenuRadioGroup>
		);
		const picked = options.find((option) => option.id === rel[column.field]);
		if (picked) chip = { value: picked.label, clear: filtered(state, { rel: without() }) };
	} else if (column.id === "updated_at") {
		values = (
			<MenuRadioGroup
				value={state.date ?? "all"}
				onValueChange={(next) =>
					onState(filtered(state, { date: next === "all" ? undefined : (next as ListSearch["date"]) }))
				}
			>
				<MenuRadioItem value="all">{t.dates.all}</MenuRadioItem>
				<MenuRadioItem value="today">{t.dates.today}</MenuRadioItem>
				<MenuRadioItem value="7d">{t.dates["7d"]}</MenuRadioItem>
				<MenuRadioItem value="30d">{t.dates["30d"]}</MenuRadioItem>
			</MenuRadioGroup>
		);
		if (state.date) chip = { value: t.dates[state.date], clear: filtered(state, { date: undefined }) };
	}

	const parts = [
		sortRows || null,
		values === null ? null : (
			<MenuGroup key="values" label={column.label}>
				{values}
			</MenuGroup>
		),
		chip ? (
			<MenuItem key="clear" icon={<Close />} onSelect={() => onState(chip.clear)}>
				{t.clearFilter}
			</MenuItem>
		) : null,
		onHide ? (
			<MenuItem key="hide" onSelect={onHide}>
				{t.hideColumn}
			</MenuItem>
		) : null,
	].filter((part) => part !== null);
	const menu =
		parts.length === 0
			? undefined
			: parts.map((part, index) => (
					// 부분의 자리가 곧 이름이다(정렬 | 거를 값 | 지우기 | 숨기기).
					// biome-ignore lint/suspicious/noArrayIndexKey: 부분은 차례로만 구별된다.
					<Section key={index} first={index === 0}>
						{part}
					</Section>
				));

	return (
		<ColumnHeader
			label={column.label}
			menu={menu}
			sort={sort}
			filter={
				chip && {
					value: chip.value,
					named: column.kind === "status",
					onClear: () => onState(chip.clear),
					clearLabel: t.clearFilterOf(column.label),
				}
			}
			resize={resize && { ...resize, label: t.resizeColumn(column.label) }}
		/>
	);
}

function Section({ first, children }: { first: boolean; children: ReactNode }) {
	return (
		<>
			{!first && <MenuSeparator />}
			{children}
		</>
	);
}
