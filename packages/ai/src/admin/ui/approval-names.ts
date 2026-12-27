import { type AdminPluginApi, type AdminPluginContext, representativeTextFieldKey } from "@monti-cms/admin";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useAi } from "./ai-context.tsx";

// 승인 상자에 ID 대신 보일 이름을 찾는다. 찾지 못하면 조용히 비우고, 상자는 이름 없이 그대로 쓴다.

type CollectionSchema = NonNullable<AdminPluginContext["collectionSchema"]>;
type Collections = Record<string, CollectionSchema>;

interface Found {
	name: string;
	collection?: string;
	/** 대상이 글일 때 편집 화면 주소. */
	href?: string;
}

interface Row {
	id: string;
	name?: string | null;
	filename?: string;
	collection?: string;
	fields?: Record<string, unknown>;
	entry_id?: string;
	version?: number;
	last4?: string;
}

interface Readable {
	get(input: object): Promise<Row>;
	list(input: object): Promise<Row[]>;
}

const read = (api: AdminPluginApi, resource: string) => api.resource<Readable>(resource);

async function findEntry(api: AdminPluginApi, id: string, collections: Collections): Promise<Found> {
	const entry = await read(api, "entries").get({ id, draft: true });
	const collection = entry.collection ?? "";
	const title = entry.fields?.[representativeTextFieldKey(collections[collection]?.fields) ?? "title"];
	if (typeof title !== "string") throw new Error("글 제목이 없다");
	return { name: title, collection, href: `#/c/${encodeURIComponent(collection)}/${encodeURIComponent(id)}` };
}

async function findFolder(api: AdminPluginApi, id: string, collections: Collections): Promise<Found> {
	const scopes = [...Object.keys(collections), "media"];
	const lists = await Promise.all(scopes.map((scope) => read(api, "folders").list({ scope })));
	const folder = lists.flat().find((row) => row.id === id);
	return nameOf(folder?.name);
}

function nameOf(name: string | null | undefined): Found {
	if (!name) throw new Error("이름이 없다");
	return { name };
}

async function findIn(api: AdminPluginApi, resource: string, id: string): Promise<Found> {
	const row = await read(api, resource).get({ id });
	return nameOf(row.filename ?? row.name);
}

async function findRevision(api: AdminPluginApi, id: string, collections: Collections): Promise<Found> {
	const revision = await read(api, "revisions").get({ id });
	const title =
		revision.fields?.[representativeTextFieldKey(collections[revision.collection ?? ""]?.fields) ?? "title"];
	if (typeof title !== "string") throw new Error("글 제목이 없다");
	return { name: `${title} v${revision.version}`, collection: revision.collection };
}

async function findKey(api: AdminPluginApi, id: string): Promise<Found> {
	const keys = await read(api, "keys").list({});
	return nameOf(keys.find((row) => row.id === id)?.name);
}

/** 도구가 다루는 리소스에서 `id`의 이름을 찾는다. 휴지통 도구의 ID는 글 · 파일 · 폴더 · 버린 항목 가운데 무엇이든 될 수 있다. */
async function findName(api: AdminPluginApi, resource: string, id: string, collections: Collections): Promise<Found> {
	switch (resource) {
		case "entries":
		case "translationStatus":
			return findEntry(api, id, collections);
		case "folders":
			return findFolder(api, id, collections);
		case "revisions":
			return findRevision(api, id, collections);
		case "keys":
			return findKey(api, id);
		case "trash":
			return findEntry(api, id, collections)
				.catch(() => findIn(api, "media", id))
				.catch(() => findIn(api, "trash", id))
				.catch(() => findFolder(api, id, collections));
		default:
			return findIn(api, resource, id);
	}
}

export interface ApprovalNames {
	collections: Collections;
	/** 찾은 대상들. 찾지 못한 것은 빠진다. */
	found: Found[];
	folder?: string;
}

/** 승인 상자의 대상 ID와 옮길 폴더 ID를 이름으로 바꾼다. */
export function useApprovalNames(
	resource: string,
	ids: readonly string[],
	folderId: string | undefined,
): ApprovalNames {
	const { api } = useAi();
	const schema = useQuery({
		queryKey: ["schema", "ai"],
		queryFn: () => api.resource<{ get(input: object): Promise<{ collections: Collections }> }>("schema").get({}),
		staleTime: 60_000,
	});
	const collections = schema.data?.collections ?? {};
	// 스키마를 읽지 못해도 이름은 찾아본다(제목 필드는 `title`로 본다).
	const enabled = !schema.isPending;
	const named = useQueries({
		queries: ids.map((id) => ({
			queryKey: [resource, "ai-name", id],
			queryFn: () => findName(api, resource, id, collections),
			enabled,
		})),
	});
	const folder = useQuery({
		queryKey: ["folders", "ai-name", folderId],
		queryFn: () => findFolder(api, folderId ?? "", collections),
		enabled: enabled && folderId !== undefined,
	});
	return {
		collections,
		found: named.flatMap((query) => (query.data === undefined ? [] : [query.data])),
		folder: folder.data?.name,
	};
}
