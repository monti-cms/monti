import { useQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import type { Entry } from "../data/types.ts";
import { configQueries } from "../entities/schema/api/queries.ts";
import { useAdminClient } from "../shared/api/provider.tsx";
import { previewUrlOf } from "./preview-url.ts";

/** 관리자가 붙은 서버 API의 주소. 서버 없이 도는 데모에서는 `null`이다. */
export const ServerUrlContext = createContext<string | null>(null);

/** 빈 새 탭. 사이트의 페이지가 관리자 창을 만지지 못하게 `opener`를 끊는다. 브라우저가 막으면 `null`이다. */
function reserveTab(): Window | null {
	const tab = window.open("", "_blank");
	if (tab) tab.opener = null;
	return tab;
}

/** 글의 초안을 사이트의 새 탭에서 여는, 편집기의 미리보기 props. 사이트 설정에 미리보기 주소가 없는 컬렉션이면 `undefined`다. */
export function useEntryPreview(collection: string) {
	const baseUrl = useContext(ServerUrlContext);
	const config = useQuery(configQueries.get(useAdminClient()));
	if (baseUrl === null || !config.data?.previewCollections?.includes(collection)) return undefined;
	return {
		reservePreviewTab: reserveTab,
		onPreview: (entry: Entry, tab: Window | null) => tab?.location.replace(previewUrlOf(baseUrl, entry)),
	};
}
