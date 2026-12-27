import { PageShell } from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { schemaQueries } from "../entities/schema/api/queries.ts";
import { SettingsLoadError } from "../pages/settings/index.ts";
import { useAdminClient } from "../shared/api/provider.tsx";

/**
 * 기본 주소(`#/` · `#/c`)에 서서 스키마의 첫 컬렉션으로 옮긴다. 컬렉션이 없으면 만들 수 있는 설정 화면으로 보낸다.
 * 라우트의 `beforeLoad`가 아니라 `SessionGuard` 안에 서는 화면이라, 로그인 전에는 스키마를 읽지 않는다.
 */
export function FirstCollectionRedirect() {
	const client = useAdminClient();
	const navigate = useNavigate();
	const { data, isError, refetch } = useQuery(schemaQueries.get(client));

	useEffect(() => {
		if (data === undefined) return;
		const [collection] = Object.keys(data.collections);
		void (collection === undefined
			? navigate({ to: "/settings/collections", replace: true })
			: navigate({ to: "/c/$collection", params: { collection }, replace: true }));
	}, [data, navigate]);

	if (data !== undefined || !isError) return null;
	return (
		<PageShell flushBottom>
			<SettingsLoadError onRetry={() => void refetch()} />
		</PageShell>
	);
}
