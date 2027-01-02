import type { Collection, Field } from "../../../data/types.ts";
import type { CollectionsLocation } from "./collections-location.ts";
import { sameAttributes, sameCollection } from "./schema-compare.ts";
import { fieldPlaces, own, pathIn, placeId } from "./schema-edit.ts";
import { type CollectionsEdit, isWritten, type SettingsDraft } from "./settings-draft.ts";
import type { BuiltinSettingsTab } from "./settings-tab.ts";

// 통합 초안을 헤더의 `변경 N건` 목록과 탭의 변경 점으로 요약하는 계산. 초안이 비어 있지 않으면 늘 한 건 이상이다.

export type SettingsChangeKind =
	| "siteName"
	| "localeSource"
	| "localeAdded"
	| "localeRemoved"
	| "localeReordered"
	| "collectionAdded"
	| "collectionEdited"
	| "collectionBodyOff"
	| "collectionRemoved"
	| "collectionsReordered"
	| "fieldAdded"
	| "fieldEdited"
	| "fieldRemoved"
	| "branchRemoved"
	| "fieldsReordered";

/** 항목을 누르면 갈 자리. 지운 것은 그것이 있던 곳이다. */
export type ChangeTarget = { tab: "site" | "languages" } | { tab: "collections"; location: CollectionsLocation };

export type ImpactKind = "source" | "locale" | "collection" | "body" | "field" | "branch";

/** 삭제 범위는 표시 이름이 바뀌어도 같은 키와 하위 필드들로 비교한다. */
interface ImpactDetails {
	kind: ImpactKind;
	name: string;
	fields: readonly string[];
}

export interface Impact extends ImpactDetails {
	path: readonly string[];
}

const impactDetails = (kind: ImpactKind, id: string, fields: readonly string[] = []): ImpactDetails => ({
	kind,
	name: `${kind}:${id}`,
	fields,
});

export interface SettingsChange {
	/** 겹치지 않는 이름. */
	id: string;
	kind: SettingsChangeKind;
	/** 바뀐 것의 경로 조각(`["글", "머리", "영상"]`). 언어는 `[code]`이고, 이름이 정해진 `siteName` · `localeReordered` · `collectionsReordered`는 빈 배열이다. */
	path: readonly string[];
	target: ChangeTarget;
	impact?: ImpactDetails;
}

type Fields = Readonly<Record<string, Field>>;

/** 필드들이 모인 곳: 컬렉션의 최상위나 분기 하나. */
interface Group {
	edit: CollectionsEdit;
	collection: string;
	branch?: string;
	trail: readonly string[];
}

/** 탭마다 저장하지 않은 변경이 있는지. */
export const dirtyTabsOf = (draft: SettingsDraft): Record<BuiltinSettingsTab, boolean> => ({
	site: draft.siteName !== undefined,
	languages: draft.locales !== undefined,
	collections: draft.collections !== undefined,
	admin: false,
});

/** 양쪽에 다 있는 이름들의 차례가 달라졌는지. */
function isOrderChanged(base: readonly string[], mine: readonly string[]): boolean {
	const order = mine.filter((name) => base.includes(name));
	return base.filter((name) => mine.includes(name)).some((name, index) => name !== order[index]);
}

function localeChanges({ base, mine }: NonNullable<SettingsDraft["locales"]>): SettingsChange[] {
	const target = { tab: "languages" } as const;
	const change = (kind: SettingsChangeKind, code?: string): SettingsChange => ({
		id: `${kind}:${code ?? ""}`,
		kind,
		path: code === undefined ? [] : [code],
		target,
		...(kind === "localeSource"
			? { impact: impactDetails("source", code ?? "") }
			: kind === "localeRemoved"
				? { impact: impactDetails("locale", code ?? "") }
				: {}),
	});
	const [source = ""] = mine;
	// 원문이 된 언어가 맨 앞으로 온 것은 순서를 바꾼 것으로 세지 않는다.
	const rest = (codes: readonly string[]) => codes.filter((code) => code !== source);
	return [
		...(source === base[0] ? [] : [change("localeSource", source)]),
		...mine.filter((code) => !base.includes(code)).map((code) => change("localeAdded", code)),
		...base.filter((code) => !mine.includes(code)).map((code) => change("localeRemoved", code)),
		...(isOrderChanged(rest(base), rest(mine)) ? [change("localeReordered")] : []),
	];
}

const namesIn = (base: object, mine: object): string[] => [...new Set([...Object.keys(base), ...Object.keys(mine)])];

const schemaChange = (
	kind: SettingsChangeKind,
	id: string,
	path: readonly string[],
	location: CollectionsLocation,
	impact?: ImpactDetails,
): SettingsChange => ({
	id: `${kind}:${id}`,
	kind,
	path,
	target: { tab: "collections", location },
	...(impact && { impact }),
});

const hasWritten = ({ written }: CollectionsEdit, id: string): boolean => isWritten(own(written, id) ?? {});

/** 조건부 필드에서 지우지 않은 분기들과 지운 분기들의 이름. */
function branchesOf(base: Field, mine: Field) {
	if (base.type !== "conditional" || mine.type !== "conditional") return { kept: [], removed: [] };
	const names = Object.keys(base.options);
	return {
		kept: names.flatMap((name) => {
			const [before, after] = [own(base.options, name), own(mine.options, name)];
			return before && after ? [{ name, base: before.fields, mine: after.fields }] : [];
		}),
		removed: Object.entries(base.options).flatMap(([name, branch]) =>
			Object.hasOwn(mine.options, name) ? [] : [{ name, fields: Object.keys(branch.fields) }],
		),
	};
}

/** 분기를 지운 것 말고도 필드 자신의 값을 고쳤는지. */
function isAttributeEdited(base: Field, mine: Field): boolean {
	if (base.type !== "conditional") return !sameAttributes(base, mine);
	const { removed } = branchesOf(base, mine);
	const options = Object.entries(base.options).filter(([name]) => !removed.some((branch) => branch.name === name));
	return !sameAttributes({ ...base, options: Object.fromEntries(options) }, mine);
}

/** 양쪽에 다 있는 필드의 변경: 자신의 값, 지운 분기, 남은 분기의 하위 필드. */
function keptFieldChanges(at: Group, path: string, base: Field, mine: Field): SettingsChange[] {
	const { edit, collection, trail } = at;
	const id = placeId({ collection, path });
	const location = { collection, field: path };
	const { kept, removed } = branchesOf(base, mine);
	const isEdited = hasWritten(edit, id) || isAttributeEdited(base, mine);
	return [
		...(isEdited ? [schemaChange("fieldEdited", id, trail, location)] : []),
		...removed.map(({ name, fields }) =>
			schemaChange(
				"branchRemoved",
				`${id}.${name}`,
				[...trail, name],
				location,
				impactDetails("branch", `${id}.${name}`, fields),
			),
		),
		...kept.flatMap(({ name, base: before, mine: after }) =>
			fieldChanges({ edit, collection, branch: pathIn(path, name), trail: [...trail, name] }, before, after),
		),
	];
}

function fieldChanges(at: Group, base: Fields, mine: Fields): SettingsChange[] {
	const { collection } = at;
	return namesIn(base, mine).flatMap((key) => {
		const [before, after] = [own(base, key), own(mine, key)];
		const path = pathIn(at.branch, key);
		const id = placeId({ collection, path });
		const trail = [...at.trail, (after ?? before)?.label || key];
		if (after === undefined) {
			const [, ...inner] = fieldPlaces(collection, before ? { [key]: before } : {}).map(({ path }) => path);
			return [
				schemaChange("fieldRemoved", id, trail, { collection, view: "fields" }, impactDetails("field", id, inner)),
			];
		}
		if (before === undefined) return [schemaChange("fieldAdded", id, trail, { collection, field: path })];
		return keptFieldChanges({ ...at, trail }, path, before, after);
	});
}

/** 최상위나 남은 분기 어디에서든 필드의 순서를 바꿨는지. */
function isReordered(base: Fields, mine: Fields): boolean {
	if (isOrderChanged(Object.keys(base), Object.keys(mine))) return true;
	return Object.entries(base).some(([key, before]) => {
		const after = own(mine, key);
		return (
			after !== undefined && branchesOf(before, after).kept.some((branch) => isReordered(branch.base, branch.mine))
		);
	});
}

/** 양쪽에 다 있는 컬렉션의 변경: 기본 정보, 필드들, 필드의 순서. */
function keptCollectionChanges(edit: CollectionsEdit, key: string, base: Collection, mine: Collection) {
	const label = mine.label || key;
	const isInfoEdited = hasWritten(edit, key) || !sameCollection({ ...base, fields: {} }, { ...mine, fields: {} });
	const info = base.body && !mine.body ? "collectionBodyOff" : "collectionEdited";
	return [
		...(isInfoEdited
			? [
					schemaChange(
						info,
						key,
						[label],
						{ collection: key },
						info === "collectionBodyOff" ? impactDetails("body", key) : undefined,
					),
				]
			: []),
		...fieldChanges({ edit, collection: key, trail: [label] }, base.fields, mine.fields),
		...(isReordered(base.fields, mine.fields)
			? [schemaChange("fieldsReordered", key, [label], { collection: key, view: "fields" })]
			: []),
	];
}

function collectionChanges(edit: CollectionsEdit): SettingsChange[] {
	const items = namesIn(edit.base, edit.mine).flatMap((key) => {
		const [before, after] = [own(edit.base, key), own(edit.mine, key)];
		const label = (after ?? before)?.label || key;
		// 지운 컬렉션의 키로는 옮기지 않는다.
		if (after === undefined)
			return [
				schemaChange(
					"collectionRemoved",
					key,
					[label],
					{},
					impactDetails(
						"collection",
						key,
						fieldPlaces(key, before?.fields ?? {}).map(({ path }) => path),
					),
				),
			];
		if (before === undefined) return [schemaChange("collectionAdded", key, [label], { collection: key })];
		return keptCollectionChanges(edit, key, before, after);
	});
	return isOrderChanged(Object.keys(edit.base), Object.keys(edit.mine))
		? [...items, schemaChange("collectionsReordered", "", [], {})]
		: items;
}

/** 초안에 담긴 변경 모두. 새로 만들거나 지운 것은 그 안의 것까지 한 건으로 센다. */
export function settingsChangesOf({ siteName, locales, collections }: SettingsDraft): SettingsChange[] {
	const site: SettingsChange = { id: "siteName", kind: "siteName", path: [], target: { tab: "site" } };
	return [
		...(siteName ? [site] : []),
		...(locales ? localeChanges(locales) : []),
		...(collections ? collectionChanges(collections) : []),
	];
}

/** 저장 확인 창은 같은 변경 목록에서 기존 확인 대상만 골라 같은 경로로 보여 준다. */
export function impactsOf(draft: SettingsDraft): Impact[] {
	return settingsChangesOf(draft).flatMap(({ path, impact }) => (impact === undefined ? [] : [{ ...impact, path }]));
}
