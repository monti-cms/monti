import type { AdminPluginApi, PluginResource } from "@monti-cms/admin";
import type { Monti } from "@monti-cms/core";
import type { InboxClient, InboxUpdateInput } from "../../types.ts";
import { findRootFolderByName } from "../model/folder.ts";

// 서버 작업을 부르는 길.

export const inboxOf = (api: AdminPluginApi): PluginResource<InboxClient> => api.resource<InboxClient>("inbox");

export type InboxListItem = Awaited<ReturnType<PluginResource<InboxClient>["list"]>>["items"][number];
export type InboxDetail = Awaited<ReturnType<PluginResource<InboxClient>["get"]>>;

export type ItemChange = Extract<InboxUpdateInput, { id: string }>;

/** 조각 하나를 고치고 새 상세를 돌려준다. */
export async function updateItem(api: AdminPluginApi, input: ItemChange): Promise<InboxDetail> {
	const updated = await inboxOf(api).update(input);
	if (Array.isArray(updated)) throw new Error("조각 하나를 고쳤는데 여럿을 돌려받았다");
	return updated;
}

/** 작업 오류의 코드(`CONFLICT` 등). */
export const codeOf = (error: unknown): unknown =>
	typeof error === "object" && error !== null && "code" in error ? error.code : undefined;

/** 파일을 모을 최상위 폴더의 id. 없으면 만들고, 그사이 다른 곳에서 만들었으면 그것을 찾아 쓴다. */
export async function ensureUploadFolder(api: AdminPluginApi, name: string): Promise<string> {
	const folders = api.resource<Monti["folders"]>("folders");
	const find = async () => findRootFolderByName(await folders.list({ scope: "media" }), name)?.id;
	const existing = await find();
	if (existing !== undefined) return existing;
	try {
		const created = await folders.create({ scope: "media", name, parent_id: null });
		void api.invalidate("folders");
		return created.id;
	} catch (error) {
		const made = codeOf(error) === "CONFLICT" ? await find() : undefined;
		if (made === undefined) throw error;
		return made;
	}
}
