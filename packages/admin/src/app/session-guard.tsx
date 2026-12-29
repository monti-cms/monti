import { AuthShell, Button, EmptyState, MontiMotion } from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { sessionQueries } from "../entities/session/api/queries.ts";
import { useAdminClient } from "../shared/api/provider.tsx";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { signInNextOf } from "./auth-next.ts";

/** 바뀌면 다른 편집기가 서는 쿼리: 옆 패널의 글과 언어. */
const EDITOR_SEARCH = ["entry", "locale"];

/**
 * 편집 화면(사이드 패널 포함)의 정체성 키. 목록 검색·정렬·필터처럼 편집기가 유지되는 쿼리 변경은 같은 키로 본다. 설정은 탭과 필드를
 * 오가도 초안 하나가 이어지므로 모든 주소가 같은 키다.
 */
function editorScopeOf(pathname: string, search: Record<string, unknown>): string {
	if (/^\/settings(\/|$)/i.test(pathname)) return "/settings";
	const read = (name: string) => (typeof search[name] === "string" ? search[name] : "");
	const folder = search.entry === "new" ? read("folder") : "";
	return [pathname, ...EDITOR_SEARCH.map(read), folder].join("|");
}

/**
 * 보호 화면(`AdminFrame`)의 진입·수명 인증 가드.
 * - 초기 `session.get`이 관리자 세션을 돌려주기 전에는 자식을 마운트하지 않아 보호 API 호출을 막는다.
 * - 초기 조회가 실패하면 로그인 화면으로 보내지 않고 `AuthShell` 안에 오류 안내와 `다시 시도` 버튼을 띄운다.
 * - 인증된 상태에서 세션이 만료(`{ admin: null }`)되면 이동이 확정될 때까지 자식을 유지해 편집기 이탈 확인 창을 존중한다.
 */
export function SessionGuard({ children }: { children: ReactNode }) {
	const client = useAdminClient();
	const m = useMessages();
	const location = useLocation();
	const navigate = useNavigate();
	const sessionQuery = useQuery(sessionQueries.current(client));

	const [authenticated, setAuthenticated] = useState(() => sessionQuery.data?.admin != null);
	if (!authenticated && sessionQuery.data?.admin != null) setAuthenticated(true);

	const expiredScopeRef = useRef<string | null>(null);
	const redirectedScopeRef = useRef<string | null>(null);
	const isExpired = sessionQuery.data?.admin === null;
	const scope = editorScopeOf(location.pathname, location.search as Record<string, unknown>);

	if (authenticated && isExpired && expiredScopeRef.current === null) {
		expiredScopeRef.current = scope;
	}
	if (!isExpired) {
		expiredScopeRef.current = null;
		redirectedScopeRef.current = null;
	}

	useEffect(() => {
		if (!isExpired) return;
		// 이미 로그인 화면으로 전환 중인 렌더에서는 `next` 쿼리를 덮어쓰지 않는다.
		if (location.pathname.toLowerCase().replace(/\/+$/, "") === "/sign-in") return;
		if (redirectedScopeRef.current === scope) return;
		redirectedScopeRef.current = scope;
		const next = signInNextOf(location.href);
		void navigate({ to: "/sign-in", search: next ? { next } : {}, replace: true });
	}, [isExpired, location.href, location.pathname, navigate, scope]);

	if (authenticated) {
		if (isExpired && expiredScopeRef.current !== scope) {
			return (
				<AuthShell title="Monti" pending>
					{null}
				</AuthShell>
			);
		}
		return <>{children}</>;
	}

	if (sessionQuery.isError) {
		return (
			<AuthShell title="Monti">
				<EmptyState
					illustration={<MontiMotion state="problem" size="lg" />}
					title={m.signIn.sessionLoadError}
					description={m.errors.unknown}
					action={
						<Button variant="primary" onClick={() => void sessionQuery.refetch()}>
							{m.list.retry}
						</Button>
					}
				/>
			</AuthShell>
		);
	}

	return (
		<AuthShell title="Monti" pending>
			{null}
		</AuthShell>
	);
}
