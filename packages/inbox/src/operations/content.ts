import {
	type Doc,
	MontiError,
	removePluginMediaUses,
	replacePluginMediaUses,
	type WriteContext,
} from "@monti-cms/core";
import type { z } from "zod";
import type { InboxStatus, ItemColumns } from "../types";
import type { createInput } from "./inputs";

type ContentInput = z.infer<typeof createInput>;

/** 조각이 비어 있지 않은지를 정하는 열. */
type CoreColumns = Pick<ItemColumns, "title" | "link_url" | "body">;

/** 블록이 하나도 없는 본문인지. */
function isEmptyDoc(body: unknown): boolean {
	const blocks = Object(body).blocks;
	return Array.isArray(blocks) && blocks.length === 0;
}

/** 저장할 링크 열들. 링크는 통째로 바꾸므로 생략한 정보는 비운다. */
function linkColumns(link: ContentInput["link"]): ItemColumns {
	if (link === undefined) return {};
	return {
		link_url: link?.url ?? null,
		link_title: link?.title ?? null,
		link_description: link?.description ?? null,
		link_image: link?.image ?? null,
		link_site_name: link?.site_name ?? null,
	};
}

/** 입력이 저장할 열들. 빈 제목과 블록 없는 본문은 `null`로 정리한다. 본문 구조는 `syncMediaUses`가 검사한다. */
export function columnsOf(input: ContentInput): ItemColumns {
	return {
		title: input.title === "" ? null : input.title,
		...linkColumns(input.link),
		body: isEmptyDoc(input.body) ? null : (input.body as Doc | null | undefined),
		tags: input.tags,
		status: input.status,
	};
}

/** `columns`를 저장한 뒤 제목·링크·본문이 모두 비면 거절한다. `current`는 고치기 전의 값이다. */
export function rejectEmpty(columns: CoreColumns, current: Required<CoreColumns>): void {
	const { title = current.title, link_url = current.link_url, body = current.body } = columns;
	if (title === null && link_url === null && body === null) {
		throw new MontiError("BAD_REQUEST", "제목·링크·본문 중 하나는 있어야 한다");
	}
}

/**
 * 저장할 고정 시각. 보관한 조각은 고정할 수 없고, 보관하면 고정이 풀린다. 이미 고정한 조각을 다시 고정하면 처음 고정한 시각
 * (`current`)을 지켜 차례가 바뀌지 않는다. `status`는 저장한 뒤의 상태다.
 */
export function pinnedAtOf(
	pinned: boolean | undefined,
	status: InboxStatus,
	current: Date | null,
): ItemColumns["pinned_at"] {
	if (status === "archived") {
		if (pinned) throw new MontiError("BAD_REQUEST", "보관한 조각은 고정할 수 없다");
		return null;
	}
	if (pinned === undefined) return undefined;
	return pinned ? (current ?? new Date()) : null;
}

/**
 * 저장할 본문을 검사하고 조각의 미디어 사용처를 본문에 맞춘다. 본문을 생략했으면 그대로 두고, 비우면 지운다. `kept`는
 * 고치기 전의 본문으로, 거기 있던 미디어는 휴지통에 있어도 받는다.
 */
export async function syncMediaUses(ctx: WriteContext, id: string, body: ItemColumns["body"], kept?: Doc) {
	const source = { source_kind: "inbox", source_id: id };
	if (body === undefined) return;
	if (body === null) await removePluginMediaUses(ctx, source);
	else await replacePluginMediaUses(ctx, source, "body", body, kept);
}
