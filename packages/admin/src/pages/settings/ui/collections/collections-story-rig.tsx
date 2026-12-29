import { useState } from "react";
import type { Schema } from "../../../../data/types.ts";
import { createSchemaRig, type SchemaRig, type SchemaRigOptions } from "../../../../fixtures/schema-rig.ts";
import type { CollectionsLocation } from "../../model/collections-location.ts";
import { SettingsStoryHost, type SettingsStoryHostProps } from "../settings-story-host.tsx";

// 스키마를 고치는 설정 스토리가 함께 쓰는 화면과 손동작.

type Collections = Schema["collections"];

let current: SchemaRig;

/** 지금 선 스토리의 클라이언트와 적어 둔 호출. `play`에서 읽는다. */
export const rig = () => current;

type Place = Pick<SettingsStoryHostProps, "initialTab" | "initialCollections" | "plugins">;

function SettingsStory({ place, options }: { place: Place; options: SchemaRigOptions }) {
	const [own] = useState(() => createSchemaRig(options));
	current = own;
	return <SettingsStoryHost {...place} client={own.client} queryClient={own.queryClient} />;
}

/** 설정의 `place`에서 시작하는 스토리의 `render`. 스토리가 다시 설 때마다 새 클라이언트를 쓴다. */
export function settingsAt(place: Place, options: SchemaRigOptions | (() => SchemaRigOptions)) {
	return () => <SettingsStory place={place} options={typeof options === "function" ? options() : options} />;
}

/** 컬렉션 탭의 `location` 자리에서 시작하는 스토리의 `render`. */
export function collectionsAt(location: CollectionsLocation, options: SchemaRigOptions | (() => SchemaRigOptions)) {
	return settingsAt({ initialCollections: location }, options);
}

/** 컬렉션 맵을 `change`로 바꾸는 저장. `from`은 저장 기준으로 함께 보낼 맵이다(생략하면 처음 스키마). */
export function collectionsUpdate(change: (collections: Collections) => Collections, from = current.start.collections) {
	return { collections: change(structuredClone(from)), expected: { collections: from } };
}

/** 컬렉션 하나의 필드들만 바꾸는 저장. */
export function fieldsUpdate(change: (fields: Collections[string]["fields"]) => Collections[string]["fields"]) {
	return collectionsUpdate((map) => ({ ...map, posts: { ...map.posts, fields: change(map.posts?.fields ?? {}) } }));
}

/** 읽기 전용 값 목록을 `이름: 값`으로 읽는다. */
export function detailsIn(root: Element | null): Record<string, string | null> {
	const items = [...(root?.querySelectorAll('[data-slot="detail-item"]') ?? [])];
	return Object.fromEntries(
		items.map((item) => [item.querySelector("dt")?.textContent ?? "", item.querySelector("dd")?.textContent ?? null]),
	);
}
