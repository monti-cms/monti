import { type Collections, type FieldGroup, fieldAt, fieldsAt } from "./schema-edit.ts";

// 설정 > 컬렉션의 주소(`/settings/collections/posts?view&field&new&in&preview`)가 어떤 화면인지 정하는 계산.

/** 주소에 남는 컬렉션 탭의 상태. */
export interface CollectionsLocation {
	collection?: string;
	/** `필드` 보기. 없으면 `기본` 보기. `field` · `new=field` · `preview`가 있으면 이 값과 상관없이 `필드` 보기다. */
	view?: "fields";
	/** 오른쪽 패널에 연 필드의 자리(`title`, `hero.영상.url`). */
	field?: string;
	/** 만들고 있는 것. */
	new?: "collection" | "field";
	/** 새 하위 필드를 넣을 분기(`hero.영상`). */
	in?: string;
	/** 오른쪽 패널에 연 폼 미리보기. `field`나 `new=field`가 함께 있으면 그 패널이 이긴다. */
	preview?: "form";
}

/** 탭 안의 자리를 옮기는 방법. */
export type NavigateCollections = (
	next: CollectionsLocation,
	options?: {
		replace?: boolean;
		/** 스스로 저장을 마친 뒤처럼 잃을 초안이 없으면 묻지 않고 옮긴다. */
		force?: boolean;
	},
) => void;

/** `필드` 보기의 오른쪽 패널에 열린 것. */
type FieldsPanel = { field: string } | { createIn: FieldGroup } | { preview: true };

export type CollectionsScreen =
	/** 주소가 없는 컬렉션을 가리켜 첫 컬렉션으로 옮긴다. */
	| { kind: "moveTo"; collection: string }
	| { kind: "waiting" }
	| { kind: "empty" }
	| { kind: "createCollection" }
	| { kind: "info"; collection: string }
	| { kind: "fields"; collection: string; panel?: FieldsPanel };

interface Situation {
	collections: Collections;
	/** 개발 서버인지. 아직 모르면 `undefined`. */
	dev: boolean | undefined;
	/** 저장하지 않은 초안이 있는지. 있으면 보던 것이 서버에서 사라져도 화면을 옮기지 않는다. */
	drafting: boolean;
}

function panelOf(
	location: CollectionsLocation,
	collection: string,
	{ collections, dev, drafting }: Situation,
): FieldsPanel | undefined {
	const preview = location.preview === undefined ? undefined : ({ preview: true } as const);
	if (location.new === "field") {
		// 운영 서버는 만들기 주소를 무시하므로 함께 적힌 미리보기가 열린다.
		if (dev === false) return preview;
		// 빈 분기는 어디에 넣을지 알 수 없는 주소라, 앞 화면의 초안이 남아 있어도 만들기를 열지 않는다.
		if (location.in === "") return undefined;
		const createIn = { collection, branch: location.in };
		return dev && (drafting || fieldsAt(collections, createIn)) ? { createIn } : undefined;
	}
	if (location.field === undefined) return preview;
	const isOpen = drafting || fieldAt(collections, { collection, path: location.field }) !== undefined;
	return isOpen ? { field: location.field } : undefined;
}

/** 주소와 스키마를 보고 그릴 화면을 정한다. 운영 서버에서는 만들기 주소를 무시한다. */
export function resolveCollectionsScreen(location: CollectionsLocation, situation: Situation): CollectionsScreen {
	const { collections, dev, drafting } = situation;
	if (location.new === "collection" && dev !== false) return { kind: dev ? "createCollection" : "waiting" };
	const [first] = Object.keys(collections);
	const { collection } = location;
	const isKnown = collection !== undefined && (drafting || Object.hasOwn(collections, collection));
	if (!isKnown) return first === undefined ? { kind: "empty" } : { kind: "moveTo", collection: first };
	const { view, field, preview } = location;
	const isFields = view === "fields" || (field ?? preview) !== undefined || location.new === "field";
	if (!isFields) return { kind: "info", collection };
	return { kind: "fields", collection, panel: panelOf(location, collection, situation) };
}

/** 보던 컬렉션 · 필드 · 분기가 `collections`에 없을 때 대신 갈 자리. 그대로 있으면 `undefined`. */
export function placeLeft(location: CollectionsLocation, collections: Collections): CollectionsLocation | undefined {
	const { collection, field } = location;
	if (collection === undefined || location.new === "collection") return undefined;
	if (!Object.hasOwn(collections, collection)) return { collection: Object.keys(collections)[0] };
	const isLeft =
		location.new === "field"
			? fieldsAt(collections, { collection, branch: location.in }) !== undefined
			: field === undefined || fieldAt(collections, { collection, path: field }) !== undefined;
	return isLeft ? undefined : { collection, view: "fields" };
}

/** 라우터는 주소의 값을 JSON으로 읽는다. `true` · `123`처럼 다른 값으로 읽힐 이름은 라우터가 쓰는 대로 따옴표로 감싼다. */
function searchValue(value: string): string {
	try {
		JSON.parse(value);
		return JSON.stringify(value);
	} catch {
		return value;
	}
}

/** 관리자 안에서 본 탭 안의 자리. */
export function collectionsPath({ collection, ...search }: CollectionsLocation): string {
	const path = `/settings/collections${collection === undefined ? "" : `/${encodeURIComponent(collection)}`}`;
	const query = Object.entries(search).flatMap(([name, value]) =>
		value === undefined ? [] : [[name, searchValue(value)]],
	);
	return query.length === 0 ? path : `${path}?${new URLSearchParams(query)}`;
}
