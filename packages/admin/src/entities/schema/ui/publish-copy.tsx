import { useQuery } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext } from "react";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { PublishCopy } from "../../../shared/i18n/ko.ts";
import { schemaQueries } from "../api/queries.ts";

const HasBodyContext = createContext(true);

/** 아래 화면이 쓸 공개 어휘를 컬렉션으로 정한다. 스키마를 읽는 동안에는 본문이 있는 글로 본다. */
export function PublishCopyScope({ collection, children }: { collection: string; children: ReactNode }) {
	const client = useAdminClient();
	const { data: schema } = useQuery(schemaQueries.get(client));
	const found = schema?.collections[collection];
	return <HasBodyContext value={found ? Boolean(found.body) : true}>{children}</HasBodyContext>;
}

/** 지금 컬렉션의 공개 어휘: 본문이 있으면 글의 말(`발행`), 없으면 항목의 말(`공개`). */
export function usePublishCopy(): PublishCopy {
	const { publishCopy } = useMessages();
	return useContext(HasBodyContext) ? publishCopy.post : publishCopy.item;
}
