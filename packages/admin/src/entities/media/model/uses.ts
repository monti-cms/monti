import type { Block, Entry, MediaDetail, Schema } from "../../../data/types.ts";

// 미디어 파일을 쓰는 글 찾기: 미디어 필드 값, 본문의 그림 블록, 파일이 처음부터 가진 사용 기록(`uses`)을 모두 본다.

/** 블록 트리 안에 `mediaId`를 가리키는 그림 블록이 있는지. 자식 블록까지 본다. */
export function blocksUseMedia(blocks: readonly Block[] | undefined, mediaId: string): boolean {
	if (!blocks) return false;
	for (const block of blocks) {
		if (block.type === "image" && block.attrs?.mediaId === mediaId) return true;
		if (blocksUseMedia(block.children, mediaId)) return true;
	}
	return false;
}

/** 글의 미디어 필드(스키마에서 `type: "media"`) 가운데 `mediaId`를 값으로 가진 것이 있는지. */
function fieldsUseMedia(schema: Schema, entry: Entry, mediaId: string): boolean {
	const fields = schema.collections[entry.collection]?.fields ?? {};
	return Object.entries(fields).some(([key, field]) => field.type === "media" && entry.fields[key] === mediaId);
}

/** 미디어 파일 하나를 지금 쓰고 있는 글 목록. */
export function mediaUsesOf(
	source: { schema: Schema; entries: readonly Entry[]; media: readonly MediaDetail[] },
	mediaId: string,
): Entry[] {
	const file = source.media.find((item) => item.id === mediaId);
	const staticIds = new Set((file?.uses ?? []).map((use) => use.source_id));
	return source.entries.filter(
		(entry) =>
			staticIds.has(entry.id) ||
			fieldsUseMedia(source.schema, entry, mediaId) ||
			blocksUseMedia(entry.body?.blocks, mediaId),
	);
}
