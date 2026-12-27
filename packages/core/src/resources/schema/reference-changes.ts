import type { CollectionSchema, Schema } from "../../engine/types";
import { isMany, slotsOf } from "../entries/slots";

interface ReferenceSlot {
	target: string;
	storage: "column" | "rels" | "body";
}

/** 컬렉션에서 더 이상 유효하지 않은 연결 행과 미디어 사용처의 경로. */
export interface ReferenceChanges {
	collection: string;
	paths: string[];
}

function referenceSlots(collection: CollectionSchema): Map<string, ReferenceSlot> {
	const slots = new Map<string, ReferenceSlot>();
	for (const { path, field } of slotsOf(collection)) {
		if (field.type === "media") {
			slots.set(path, { target: "media", storage: isMany(field) ? "rels" : "column" });
		} else if (field.type === "relation" && isMany(field)) {
			slots.set(path, { target: field.to, storage: "rels" });
		}
	}
	if (collection.body === true) slots.set("body", { target: "media", storage: "body" });
	return slots;
}

/** 경로가 남아 있어도 참조 대상이나 저장 방식이 바뀌면 이전 연결과 사용처를 지운다. */
export function referenceChanges(previous: Schema, next: Schema): ReferenceChanges[] {
	const changes: ReferenceChanges[] = [];
	const remaining = new Map(Object.entries(next.collections));
	for (const [collection, original] of Object.entries(previous.collections)) {
		const updated = remaining.get(collection);
		if (updated === undefined) continue;
		const slots = referenceSlots(updated);
		const paths: string[] = [];
		for (const [path, before] of referenceSlots(original)) {
			const after = slots.get(path);
			if (after?.target === before.target && after.storage === before.storage) continue;
			paths.push(path);
		}
		if (paths.length > 0) changes.push({ collection, paths });
	}
	return changes;
}
