import { queryOptions } from "@tanstack/react-query";
import type { EntryListInput } from "../../../data/types.ts";
import type { AdminClient } from "../../../shared/api/client.ts";

// 글의 쿼리 키와 읽기. 키는 `["entries", ...]`로 시작하므로 `entryQueries.all`로 한 번에 무효로 할 수 있다.
// 원문을 고치면 번역 상태도 바뀌므로 번역 상태의 키도 그 아래에 둔다.

export const entryQueries = {
	all: ["entries"] as const,
	/** 조건에 맞는 글 한 페이지와 전체 수. */
	list: (client: AdminClient, input: EntryListInput = {}) =>
		queryOptions({
			queryKey: [...entryQueries.all, "list", input] as const,
			queryFn: () => client.entries.list(input),
		}),
	/** 편집할 글 하나의 작업본. */
	detail: (client: AdminClient, id: string, locale?: string) =>
		queryOptions({
			queryKey:
				locale === undefined
					? ([...entryQueries.all, "detail", id] as const)
					: ([...entryQueries.all, "detail", id, locale] as const),
			queryFn: () => client.entries.get({ id, locale, draft: true }),
		}),
	/** 글 하나의 발행본(읽기 전용 확인 · 되돌리기용). */
	published: (client: AdminClient, id: string, locale?: string) =>
		queryOptions({
			queryKey:
				locale === undefined
					? ([...entryQueries.all, "published", id] as const)
					: ([...entryQueries.all, "published", id, locale] as const),
			queryFn: () => client.entries.get({ id, locale, draft: false }),
		}),
	/** 번역 언어 하나에서 원문 필드 · 본문 블록마다의 확인 상태. */
	translationStatus: (client: AdminClient, id: string, locale: string) =>
		queryOptions({
			queryKey: [...entryQueries.all, "translationStatus", id, locale] as const,
			queryFn: () => client.translationStatus.get({ id, locale }),
		}),
	/** 글 하나의 번역 언어마다 원문이 바뀐 항목과 확인하지 않은 항목의 수. */
	translationCounts: (client: AdminClient, id: string) =>
		queryOptions({
			queryKey: [...entryQueries.all, "translationCounts", id] as const,
			queryFn: () => client.translationStatus.list({ id }),
		}),
	/** 새 글 시작용 템플릿 단건. */
	template: (client: AdminClient, id: string) =>
		queryOptions({
			queryKey: ["templates", "detail", id] as const,
			queryFn: () => client.templates.get({ id }),
		}),
};
