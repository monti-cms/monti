import { type Collections, type FieldGroup, fieldAt, fieldsAt } from "./schema-edit.ts";

// 설정 > 컬렉션의 주소(`#/settings/collections/posts?view&field&new&in`)가 어떤 화면인지 정하는 계산.

/** 주소에 남는 컬렉션 탭의 상태. */
export interface CollectionsLocation {
	collection?: string;
	/** `기본` 보기. 없으면 `필드` 보기. */
	view?: "info";
	/** 오른쪽 패널에 연 필드의 자리(`title`, `hero.영상.url`). */
	field?: string;
	/** 만들고 있는 것. */
	new?: "collection" | "field";
	/** 새 하위 필드를 넣을 분기(`hero.영상`). */
	in?: string;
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

export type CollectionsScreen =
	/** 주소가 없는 컬렉션을 가리켜 첫 컬렉션으로 옮긴다. */
	| { kind: "moveTo"; collection: string }
	| { kind: "waiting" }
	| { kind: "empty" }
	| { kind: "createCollection" }
	| { kind: "info"; collection: string }
	| { kind: "fields"; collection: string; panel?: { field: string } | { createIn: FieldGroup } };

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
): { field: string } | { createIn: FieldGroup } | undefined {
	if (location.new === "field") {
		const createIn = { collection, branch: location.in };
		return dev && (drafting || fieldsAt(collections, createIn)) ? { createIn } : undefined;
	}
	if (location.field === undefined) return undefined;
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
	if (location.view === "info") return { kind: "info", collection };
	return { kind: "fields", collection, panel: panelOf(location, collection, situation) };
}

/** 탭 안의 자리로 가는 해시 주소. */
export function collectionsHref({ collection, ...search }: CollectionsLocation): string {
	const path = `#/settings/collections${collection === undefined ? "" : `/${encodeURIComponent(collection)}`}`;
	const query = Object.entries(search).filter(([, value]) => value !== undefined);
	return query.length === 0 ? path : `${path}?${new URLSearchParams(query as [string, string][])}`;
}
