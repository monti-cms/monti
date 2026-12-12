import { queryOptions } from "@tanstack/react-query";
import type { AdminClient } from "../../../shared/api/client.ts";

// 사이트 구조(스키마) · 사이트 설정 · 템플릿의 쿼리 키와 읽기.

export const schemaQueries = {
	all: ["schema"] as const,
	/** 컬렉션 · 필드 · 콘텐츠 언어. */
	get: (client: AdminClient) =>
		queryOptions({ queryKey: [...schemaQueries.all, "get"] as const, queryFn: () => client.schema.get({}) }),
};

export const configQueries = {
	all: ["config"] as const,
	/** 사이트 설정(사이트 이름 등). */
	get: (client: AdminClient) =>
		queryOptions({ queryKey: [...configQueries.all, "get"] as const, queryFn: () => client.config.get({}) }),
};

export const templateQueries = {
	all: ["templates"] as const,
	/** 템플릿 전부, `collection`을 주면 그 컬렉션의 것만. */
	list: (client: AdminClient, collection?: string) =>
		queryOptions({
			queryKey: [...templateQueries.all, "list", collection ?? null] as const,
			queryFn: () => client.templates.list(collection === undefined ? {} : { collection }),
		}),
};
