import type { Collection, Field, In } from "../../../data/types.ts";
import { sameAttributes } from "./schema-compare.ts";
import { type Collections, type FieldPlace, fieldAt, own, pathIn, placeId, placeOfId } from "./schema-edit.ts";
import { type DeletedBranch, deletedBranches } from "./schema-merge.ts";
import { type DraftErrors, hasErrors, settleDraft } from "./schema-save.ts";
import {
	type CollectionsEdit,
	fieldWrittenAt,
	type SettingsDraft,
	withCollectionsEdit,
	writeField,
} from "./settings-draft.ts";

// 통합 초안을 저장해도 되는지 정하는 계산: 바뀐 항목의 검사, 먼저 물어야 하는 변경, 서버에 보낼 값.

/** 자리마다의 문제. */
export type PlaceErrors = Readonly<Record<string, DraftErrors>>;

export interface SettledDraft {
	/** 적다 만 값까지 담은 초안. */
	draft: SettingsDraft;
	isNameEmpty: boolean;
	errors: PlaceErrors;
}

type Fields = Readonly<Record<string, Field>>;

/** 모든 필드(조건부 하위 필드 포함)의 자리. */
function placesIn(collection: string, fields: Fields, branch?: string): FieldPlace[] {
	return Object.entries(fields).flatMap(([key, field]) => {
		const path = pathIn(branch, key);
		const inner = field.type === "conditional" ? Object.entries(field.options) : [];
		return [
			{ collection, path },
			...inner.flatMap(([name, { fields: subfields }]) => placesIn(collection, subfields, pathIn(path, name))),
		];
	});
}

/** 필드 자신을 고쳤는지. 하위 필드의 변경이나 줄 옮기기는 그 필드를 고친 것이 아니다. */
function isFieldEdited(edit: CollectionsEdit, place: FieldPlace): boolean {
	const [base, mine] = [fieldAt(edit.base, place), fieldAt(edit.mine, place)];
	if (own(edit.written, placeId(place)) !== undefined) return true;
	return base === undefined || mine === undefined || !sameAttributes(base, mine);
}

/** 문제를 보여 줄 자리. 분기(`posts.hero.영상`)는 그 분기를 뺄 수 있는 조건부 필드에서 보여 준다. */
function ownerId(id: string): string {
	const { collection, path = "" } = placeOfId(id);
	const [field = "", ...rest] = path.split(".");
	return rest.length === 1 ? placeId({ collection, path: field }) : id;
}

/** 고친 필드마다 적다 만 값을 담고 검사한다. */
function settleCollections(edit: CollectionsEdit): { edit: CollectionsEdit; errors: PlaceErrors } {
	const errors: Record<string, DraftErrors> = {};
	for (const [id, item] of Object.entries(edit.problems)) errors[ownerId(id)] = { item };
	let settled = edit;
	const places = Object.entries(edit.mine).flatMap(([key, { fields }]) => placesIn(key, fields));
	for (const place of places) {
		const written = isFieldEdited(edit, place) ? fieldWrittenAt(edit, place) : undefined;
		if (written === undefined || errors[placeId(place)]) continue;
		const { draft, errors: found } = settleDraft(written, edit.mine);
		if (hasErrors(found)) errors[placeId(place)] = found;
		else settled = writeField(settled, place, draft);
	}
	return { edit: { ...settled, written: {} }, errors };
}

/** 적다 만 값까지 담아 초안을 마무리하고, 고친 항목을 모두 검사한다. */
export function settleSettings(draft: SettingsDraft): SettledDraft {
	const { siteName, collections } = draft;
	const mine = siteName?.mine.trim() ?? "";
	const name = siteName && mine !== siteName.base ? { ...siteName, mine } : undefined;
	const settled = collections && settleCollections(collections);
	const next = { ...draft, siteName: name };
	return {
		draft: settled ? withCollectionsEdit(next, settled.edit) : next,
		isNameEmpty: siteName !== undefined && mine === "",
		errors: settled?.errors ?? {},
	};
}

export type ImpactKind = "source" | "locale" | "collection" | "body" | "field" | "branch";

/** 저장된 데이터가 지워지거나 크게 달라지는 변경 하나. `name`은 겹치지 않는 자리 이름, `fields`는 함께 지워지는 필드들이다. */
export interface Impact extends DeletedBranch {
	kind: ImpactKind;
	/** 화면에 보일 경로 조각(`["글", "머리", "영상"]`). 언어는 `[code]`다. */
	path: readonly string[];
}

const impact = (kind: ImpactKind, id: string, path: readonly string[], fields: readonly string[] = []): Impact => ({
	kind,
	name: `${kind}:${id}`,
	path,
	fields,
});

function localeImpacts({ locales }: SettingsDraft): Impact[] {
	if (locales === undefined) return [];
	const { base, mine } = locales;
	const [source = ""] = mine;
	const removed = base.filter((code) => !mine.includes(code)).map((code) => impact("locale", code, [code]));
	return source === base[0] ? removed : [impact("source", source, [source]), ...removed];
}

/** 조건부 필드에서 지워지는 분기와, 남은 분기에서 지워지는 하위 필드. */
function branchImpacts(place: FieldPlace, trail: readonly string[], base: Field, mine: Field): Impact[] {
	if (base.type !== "conditional" || mine.type !== "conditional") return [];
	return Object.entries(base.options).flatMap(([name, { fields }]) => {
		const at = { collection: place.collection, path: pathIn(place.path, name) };
		const kept = own(mine.options, name);
		if (kept !== undefined) return fieldImpacts(at, [...trail, name], fields, kept.fields);
		return deletedBranches(base, [name]).map((gone) => impact("branch", placeId(at), [...trail, name], gone.fields));
	});
}

/** 모인 곳 하나에서 지워지는 필드와 분기. `at.path`가 없으면 컬렉션의 최상위다. */
function fieldImpacts(
	at: { collection: string; path?: string },
	trail: readonly string[],
	base: Fields,
	mine: Fields,
): Impact[] {
	return Object.entries(base).flatMap(([key, field]) => {
		const place = { collection: at.collection, path: pathIn(at.path, key) };
		const nextTrail = [...trail, field.label || key];
		const next = own(mine, key);
		if (next !== undefined) return branchImpacts(place, nextTrail, field, next);
		const [, ...inner] = placesIn(at.collection, { [key]: field }).map(({ path }) => path);
		return [impact("field", placeId(place), nextTrail, inner)];
	});
}

function collectionImpacts(key: string, base: Collection, mine: Collection | undefined): Impact[] {
	const label = base.label || key;
	if (mine === undefined)
		return [
			impact(
				"collection",
				key,
				[label],
				placesIn(key, base.fields).map(({ path }) => path),
			),
		];
	const body = base.body === true && mine.body !== true ? [impact("body", key, [label])] : [];
	return [...body, ...fieldImpacts({ collection: key }, [label], base.fields, mine.fields)];
}

/** 저장하기 전에 물어야 하는 변경 모두. 아직 저장하지 않은 것을 지운 것은 담지 않는다. */
export function impactsOf(draft: SettingsDraft): Impact[] {
	const { base, mine }: { base: Collections; mine: Collections } = draft.collections ?? { base: {}, mine: {} };
	return [
		...localeImpacts(draft),
		...Object.entries(base).flatMap(([key, collection]) => collectionImpacts(key, collection, own(mine, key))),
	];
}

type SchemaUpdate = In<"schema", "update">;

/** 초안에서 바뀐 스키마의 한쪽(고치기 시작할 때의 값이나 내 값). 바뀐 것만 담는다. */
function schemaPart({ locales, collections }: SettingsDraft, side: "base" | "mine"): SchemaUpdate["expected"] {
	const codes = locales && { locales: [...locales[side]] };
	return collections ? { ...codes, collections: collections[side] } : codes;
}

/** `schema.update`에 보낼 값. 바뀐 것만 그 기준과 함께 담고, 바뀐 것이 없으면 `undefined`다. */
export function schemaUpdateOf(draft: SettingsDraft): SchemaUpdate | undefined {
	const mine = schemaPart(draft, "mine");
	return mine && { ...mine, expected: schemaPart(draft, "base") };
}

/** 문제가 있는 자리 가운데 보여 줄 하나. 지금 열린 자리에 문제가 있으면 그 자리다. */
export function placeToShow(errors: PlaceErrors, opened: string | undefined): ReturnType<typeof placeOfId> | undefined {
	const ids = Object.keys(errors);
	const id = opened !== undefined && ids.includes(opened) ? opened : ids[0];
	return id === undefined ? undefined : placeOfId(id);
}
