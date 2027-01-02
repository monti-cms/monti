import type { In } from "../../../data/types.ts";
import { sameAttributes } from "./schema-compare.ts";
import { type FieldPlace, fieldAt, fieldPlaces, own, placeId, placeOfId } from "./schema-edit.ts";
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
	const places = Object.entries(edit.mine).flatMap(([key, { fields }]) => fieldPlaces(key, fields));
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
