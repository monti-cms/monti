import { queryOptions } from "@tanstack/react-query";
import type { AdminClient } from "../../../shared/api/client.ts";

// 사이트 구조(스키마) · 사이트 설정 · 템플릿의 쿼리 키와 읽기.

export const schemaQueries = {
	all: ["schema"] as const,
	/** 컬렉션 · 필드 · 콘텐츠 언어. 구조 공유는 순서만 바뀐 객체를 같다고 보고 옛 순서를 되돌려 주므로 끈다. */
	get: (client: AdminClient) =>
		queryOptions({
			queryKey: [...schemaQueries.all, "get"] as const,
			queryFn: () => client.schema.get({}),
			structuralSharing: false,
		}),
};

export const configQueries = {
	all: ["config"] as const,
	/** 사이트 설정(사이트 이름 등). */
	get: (client: AdminClient) =>
		queryOptions({ queryKey: [...configQueries.all, "get"] as const, queryFn: () => client.config.get({}) }),
};

export const keyQueries = {
	all: ["keys"] as const,
	/** 저장된 API 키 목록(원문 비밀값 제외). */
	list: (client: AdminClient) =>
		queryOptions({ queryKey: [...keyQueries.all, "list"] as const, queryFn: () => client.keys.list({}) }),
	/** 플러그인들이 등록한 키 서비스, 등록 순서대로. */
	services: (client: AdminClient) =>
		queryOptions({ queryKey: [...keyQueries.all, "services"] as const, queryFn: () => client.keys.services({}) }),
};

export const templateQueries = {
	all: ["templates"] as const,
	/** 템플릿 전부, `collection`을 주면 그 컬렉션의 것만. */
	list: (client: AdminClient, collection?: string) =>
		queryOptions({
			queryKey: [...templateQueries.all, "list", collection ?? null] as const,
			queryFn: () => client.templates.list(collection === undefined ? {} : { collection }),
		}),
	/** 템플릿 단건 조회. */
	get: (client: AdminClient, id: string) =>
		queryOptions({
			queryKey: [...templateQueries.all, "get", id] as const,
			queryFn: () => client.templates.get({ id }),
		}),
};
