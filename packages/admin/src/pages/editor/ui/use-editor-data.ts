import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import type { Collection, Entry, Field } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { blankEntry, NEW_ENTRY, titleFieldKey } from "../../../entities/entry/model/entry.ts";
import { folderQueries } from "../../../entities/folder/api/queries.ts";
import { schemaQueries } from "../../../entities/schema/api/queries.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";

/** 스키마(조건부 하위 포함)에서 참조하는 관계 대상 컬렉션 목록을 중복 없이 모은다. */
function collectRelationTargets(fields: Record<string, Field> | undefined): string[] {
	if (!fields) return [];
	const targets = new Set<string>();
	const visit = (map: Record<string, Field>) => {
		for (const field of Object.values(map)) {
			if (field.type === "relation") targets.add(field.to);
			else if (field.type === "conditional") {
				for (const branch of Object.values(field.options)) visit(branch.fields);
			}
		}
	};
	visit(fields);
	return [...targets];
}

const isNotFoundError = (error: unknown) => error instanceof AdminClientError && error.code === "NOT_FOUND";

export interface UseEditorDataInput {
	collectionKey: string;
	entryId: string;
	locale?: string;
	templateId?: string;
	folderId?: string;
	version: "draft" | "published";
}

/** 편집기에 필요한 스키마·폴더·글·발행본·템플릿·관계 대상·미디어를 불러온다. */
export function useEditorData({ collectionKey, entryId, locale, templateId, folderId, version }: UseEditorDataInput) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const isNew = entryId === NEW_ENTRY;

	const schemaQuery = useQuery(schemaQueries.get(client));
	const foldersQuery = useQuery(folderQueries.list(client, collectionKey));

	const detailQuery = useQuery({
		...entryQueries.detail(client, entryId, locale),
		enabled: !isNew,
		retry: false,
		refetchOnMount: "always",
	});

	const isMissing = !isNew && isNotFoundError(detailQuery.error);
	// 번역이 없는 언어인지, 글 자체가 없는지는 원문 작업본이 있는지로 가른다.
	const sourceQuery = useQuery({
		...entryQueries.detail(client, entryId),
		enabled: isMissing && locale !== undefined,
		retry: false,
	});

	const templateQuery = useQuery({
		...entryQueries.template(client, templateId ?? ""),
		enabled: isNew && Boolean(templateId),
		retry: false,
	});

	const publishedOptions = entryQueries.published(client, entryId, locale);
	const publishedQuery = useQuery({
		...publishedOptions,
		enabled: !isNew && version === "published",
		retry: false,
	});

	const schema = schemaQuery.data;
	const collection: Collection | undefined = schema?.collections[collectionKey];
	const hasBody = Boolean(collection?.body);
	const titleKey = schema ? titleFieldKey({ schema }, collectionKey) : "title";

	const relationTargets = useMemo(() => collectRelationTargets(collection?.fields), [collection?.fields]);
	const relationQueries = useQueries({
		queries: relationTargets.map((target) => ({
			...entryQueries.list(client, { collection: target, draft: true, limit: 200, offset: 0 }),
			enabled: Boolean(schema),
		})),
	});

	const relationsByCollection = useMemo(() => {
		const map: Record<string, readonly Entry[]> = {};
		relationTargets.forEach((target, idx) => {
			map[target] = relationQueries[idx]?.data?.items ?? [];
		});
		return map;
	}, [relationTargets, relationQueries]);

	const initialNewEntry = useMemo(() => {
		if (!isNew || !schema) return undefined;
		// 템플릿으로 여는 새 글은 템플릿이 올 때까지 만들지 않는다. 빈 본문으로 먼저 열리면 템플릿이 와도 채워지지 않는다.
		if (templateId && !templateQuery.data) return undefined;
		const chosenLocale = locale && schema.locales.includes(locale) ? locale : (schema.locales[0] ?? "ko");
		const base = blankEntry(collectionKey, chosenLocale, templateQuery.data, folderId);
		return hasBody ? base : { ...base, body: undefined };
	}, [isNew, schema, templateQuery.data, collectionKey, templateId, folderId, locale, hasBody]);

	// 읽지 못했으면 캐시에 남은 전의 글을 쓰지 않는다. 그사이 지워진 글일 수 있다.
	const isFresh = detailQuery.isFetchedAfterMount && !detailQuery.isError;
	const loadedEntry = isNew ? initialNewEntry : isFresh ? detailQuery.data : undefined;

	const isNotFound =
		(isMissing && (locale === undefined || isNotFoundError(sourceQuery.error))) ||
		(schemaQuery.isSuccess && collection === undefined);

	const templateFailed = isNew && Boolean(templateId) && templateQuery.isLoadingError;
	const isError =
		!isNotFound &&
		(schemaQuery.isError || (!isNew && detailQuery.isError && !isMissing) || sourceQuery.isError || templateFailed);

	function retryLoad() {
		if (schemaQuery.isError) void schemaQuery.refetch();
		if (sourceQuery.isError) void sourceQuery.refetch();
		else if (!isNew && detailQuery.isError) void detailQuery.refetch();
		if (templateFailed) void templateQuery.refetch();
	}

	return {
		isNotFound,
		isError,
		retryLoad,
		schema,
		collection,
		hasBody,
		titleKey,
		folders: foldersQuery.data ?? [],
		relationsByCollection,
		loadedEntry,
		/** 글은 있지만 `locale` 번역이 없을 때의 원문 작업본. */
		untranslatedSource: isMissing ? sourceQuery.data : undefined,
		// 발행본 값은 발행본 보기 안에서만 쓴다.
		publishedEntry: version === "published" ? publishedQuery.data : undefined,
		isPublishedLoading: publishedQuery.isPending && version === "published",
		isPublishedError: publishedQuery.isError && version === "published",
		retryPublished: () => void publishedQuery.refetch(),
		/** 발행본 보기에 들어갈 때 부른다. 전에 읽어 둔 발행본(다시 발행하기 전 것일 수 있다)을 그리지 않고 새로 읽는다. */
		forgetPublished: () => void queryClient.resetQueries({ queryKey: publishedOptions.queryKey, exact: true }),
	};
}
