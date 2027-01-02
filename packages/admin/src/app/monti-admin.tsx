import type { HttpClientOptions, HttpFetch } from "@monti-cms/http/client";
import { TooltipProvider } from "@monti-cms/ui";
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type RouterHistory, RouterProvider } from "@tanstack/react-router";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { AdminPlugin } from "../entities/plugin/plugin.ts";
import { PluginsProvider } from "../entities/plugin/ui/plugins-provider.tsx";
import { sessionQueries } from "../entities/session/api/queries.ts";
import type { AdminClient } from "../shared/api/client.ts";
import { createHttpAdminClient } from "../shared/api/http-client.ts";
import { AdminClientProvider, createAdminQueryClient } from "../shared/api/provider.tsx";
import { putFile, type UploadTransport } from "../shared/api/upload-transport.ts";
import { I18nProvider } from "../shared/i18n/i18n.tsx";
import { AdminAddressContext } from "../shared/lib/admin-address.ts";
import { AppNoticeProvider } from "../shared/lib/app-notice.tsx";
import { type SiteBlocks, SiteBlocksContext } from "../shared/lib/site-blocks.ts";
import { usePref } from "../shared/settings/prefs.ts";
import { createAdminBrowserHistory, normalizeAdminBasePath } from "./admin-browser-history.ts";
import { ServerUrlContext } from "./entry-preview.ts";
import { createRouterAddress } from "./router-address.ts";
import { createAdminRouter } from "./routes.tsx";
import { useConnectedHistory } from "./use-connected-history.ts";

/** 화면 모드를 html의 `data-theme`에 건다(시스템이면 시스템의 모드를 따른다). */
function useScreenMode(mode: "system" | "light" | "dark") {
	useEffect(() => {
		const query = matchMedia("(prefers-color-scheme: dark)");
		const apply = () => {
			const theme = mode === "system" ? (query.matches ? "dark" : "light") : mode;
			document.documentElement.setAttribute("data-theme", theme);
			document.documentElement.style.colorScheme = theme;
		};
		apply();
		query.addEventListener("change", apply);
		return () => query.removeEventListener("change", apply);
	}, [mode]);
}

/** 업로드하는 자리는 각 화면이 처리한다. 처리되지 않은 파일 드롭으로 관리자 문서가 바뀌지 않도록 기본 동작만 막는다. */
function useFileDropGuard() {
	useEffect(() => {
		const prevent = (event: DragEvent) => {
			if (event.dataTransfer?.types && Array.from(event.dataTransfer.types).includes("Files")) {
				event.preventDefault();
			}
		};
		// 본문 편집기가 먼저 드롭을 처리할 수 있도록 캡처 단계가 아닌 버블 단계에서 받는다.
		window.addEventListener("dragover", prevent);
		window.addEventListener("drop", prevent);
		return () => {
			window.removeEventListener("dragover", prevent);
			window.removeEventListener("drop", prevent);
		};
	}, []);
}

export interface MontiAdminProps {
	/** 서버 API의 주소(기본 `"/api"`). 바뀌면 새 서버의 세션부터 다시 확인하고, 이전 서버의 화면과 캐시는 버린다. */
	baseUrl?: string;
	/** 관리자 화면이 놓인 브라우저 경로(기본 `"/admin"`, 사이트 루트는 `"/"`). 바뀌면 `baseUrl`이 바뀐 것과 같다. */
	basePath?: string;
	/** 요청을 보낼 `fetch`(기본: 브라우저의 `fetch`). 바꿔 넘기면 다음 요청부터 쓴다. */
	fetch?: HttpFetch;
	/** 쿠키 전송 정책(기본 `"same-origin"`). 바뀌면 `baseUrl`이 바뀐 것과 같다. */
	credentials?: RequestInit["credentials"];
	/** 모든 요청에 붙일 헤더나, 요청마다 헤더를 만드는 함수. 바꿔 넘기면 다음 요청부터 쓴다. */
	headers?: HttpClientOptions["headers"];
	/** 업로드 주소로 파일을 보내는 함수(기본 `putFile`). 바꿔 넘기면 다음 업로드부터 쓴다. */
	transport?: UploadTransport;
	/** 상태 줄 단추 · 팝업과 글쓰기 진단을 더하는 화면 확장 플러그인. */
	plugins?: readonly AdminPlugin[];
	/** 사이트의 맞춤 블록 정의. `monti.config.ts`의 `blocks`에 주는 것과 같은 목록이다. */
	blocks?: SiteBlocks["blocks"];
	/** 사이트의 맞춤 마크 정의. `monti.config.ts`의 `marks`에 주는 것과 같은 목록이다. */
	marks?: SiteBlocks["marks"];
	/** 맞춤 블록 · 마크를 그리는 컴포넌트. `<MontiDoc />`의 `components`에 주는 것과 같은 맵이다. */
	components?: SiteBlocks["components"];
	/** 편집기 본문에서만 `components` 대신 쓰는 블록 컴포넌트. 속성과 자식을 본문에서 바로 고치게 한다. */
	editorComponents?: SiteBlocks["editorComponents"];
	/** 맞춤 마크를 보일 아이콘 · 이름과 전용 속성 편집 UI. 없는 마크는 기본 아이콘과 `type`, 자동 폼을 쓴다. */
	editorMarks?: SiteBlocks["editorMarks"];
	/** 본문의 코드 블록을 그리고 고치는 컴포넌트와, 글자가 바뀔 때 속성을 따라 옮기는 함수. 없으면 기본 코드 편집 칸을 쓴다. */
	codeEditor?: SiteBlocks["codeEditor"];
}

const NO_PLUGINS: readonly AdminPlugin[] = [];

export interface MontiAdminAppProps extends SiteBlocks {
	client: AdminClient;
	queryClient: QueryClient;
	/** 파일 전송기(기본 `putFile`). 메모리 클라이언트에는 `memoryTransport`를 함께 넘긴다. */
	transport?: UploadTransport;
	history: RouterHistory;
	/** `history`가 경로로 움직일 때 관리자가 놓인 경로(`normalizeAdminBasePath`의 결과). 없으면 링크를 해시 주소(`#/...`)로 적는다. */
	basePath?: string;
	plugins?: readonly AdminPlugin[];
	/** 글의 초안 미리보기를 열 서버 API의 주소. 없으면 미리보기 단추가 보이지 않는다. */
	baseUrl?: string;
}

/** 클라이언트·쿼리 캐시·히스토리를 주입받아 전체 관리자 앱을 마운트한다(`MontiAdmin`, 데모, 앱 통합 스토리가 함께 쓴다). */
export function MontiAdminApp({
	client,
	queryClient,
	transport = putFile,
	history,
	basePath,
	plugins = NO_PLUGINS,
	baseUrl,
	blocks,
	marks,
	components,
	editorComponents,
	editorMarks,
	codeEditor,
}: MontiAdminAppProps) {
	const [router] = useState(() => createAdminRouter(history, basePath));
	const address = useMemo(() => createRouterAddress(router, basePath), [router, basePath]);
	const site = useMemo(
		() => ({ blocks, marks, components, editorComponents, editorMarks, codeEditor }),
		[blocks, marks, components, editorComponents, editorMarks, codeEditor],
	);
	const [language] = usePref("language");
	const [screenMode] = usePref("screenMode");
	useScreenMode(screenMode);
	useFileDropGuard();
	const handleUnauthorized = useCallback(() => {
		const cached = queryClient.getQueryData<{ admin: unknown }>(sessionQueries.currentKey);
		if (cached?.admin != null) void queryClient.invalidateQueries({ queryKey: sessionQueries.all });
	}, [queryClient]);
	return (
		<QueryClientProvider client={queryClient}>
			<AdminClientProvider client={client} transport={transport} onUnauthorized={handleUnauthorized}>
				<I18nProvider language={language}>
					<TooltipProvider>
						<PluginsProvider plugins={plugins}>
							<AppNoticeProvider>
								<ServerUrlContext value={baseUrl ?? null}>
									<AdminAddressContext value={address}>
										<SiteBlocksContext value={site}>
											<RouterProvider router={router} />
										</SiteBlocksContext>
									</AdminAddressContext>
								</ServerUrlContext>
							</AppNoticeProvider>
						</PluginsProvider>
					</TooltipProvider>
				</I18nProvider>
			</AdminClientProvider>
		</QueryClientProvider>
	);
}

/**
 * 처음 만든 클라이언트와 전송기가 늘 마지막에 받은 콜백을 쓰게 한다. 콜백이 바뀌어도 클라이언트의 정체는 그대로다. 연결이 닫힌 뒤에는
 * 아무것도 보내지 않는다. 화면이 내려가도 올리기처럼 이어지던 흐름이 이전 서버를 계속 부르지 않게 한다.
 */
function createSession(
	baseUrl: string,
	credentials: RequestInit["credentials"],
	latest: { readonly current: Pick<MontiAdminProps, "fetch" | "headers" | "transport"> },
	closed: { readonly current: boolean },
) {
	const refuse = () => Promise.reject(new DOMException("연결이 닫혔어요", "AbortError"));
	const options: HttpClientOptions = {
		baseUrl,
		credentials,
		// 브라우저의 `fetch`는 다른 객체의 메서드로 부르면 거절하므로 꺼내서 부른다.
		fetch: (input, init) => {
			if (closed.current) return refuse();
			const send = latest.current.fetch ?? globalThis.fetch;
			return send(input, init);
		},
		headers: () => {
			const { headers = {} } = latest.current;
			return typeof headers === "function" ? headers() : headers;
		},
	};
	const transport: UploadTransport = (ticket, file, onProgress, signal) => {
		if (closed.current) return refuse();
		const send = latest.current.transport ?? putFile;
		return send(ticket, file, onProgress, signal);
	};
	return { client: createHttpAdminClient(options), queryClient: createAdminQueryClient("http"), transport };
}

interface AdminSessionProps extends MontiAdminProps {
	baseUrl: string;
	basePath: string;
	credentials: RequestInit["credentials"];
}

/**
 * 한 서버 · 한 쿠키 정책 · 한 경로의 연결. 히스토리와 라우터, 클라이언트, 쿼리 캐시를 쥐고, 내려갈 때 더 보내거나 옮기지 않고 진행 중인
 * 조회와 캐시를 함께 버린다.
 */
function AdminSession({ baseUrl, basePath, credentials, fetch, headers, transport, ...shown }: AdminSessionProps) {
	const connected = useConnectedHistory(createAdminBrowserHistory);
	const latest = useRef({ fetch, headers, transport });
	latest.current = { fetch, headers, transport };
	const closed = useRef(false);
	const [session] = useState(() => createSession(baseUrl, credentials, latest, closed));
	const { queryClient } = session;
	// `StrictMode`는 정리한 뒤 같은 연결을 다시 세우므로 본문에서 다시 연다. 아래 화면들이 부르기 전에 열리고, 내려가는 즉시 닫히도록
	// 레이아웃 단계에서 한다.
	useLayoutEffect(() => {
		closed.current = false;
		return () => {
			closed.current = true;
		};
	}, []);
	useEffect(
		() => () => {
			void queryClient.cancelQueries();
			queryClient.clear();
		},
		[queryClient],
	);
	if (connected === null) return null;
	const { key, history } = connected;
	return <MontiAdminApp key={key} {...session} {...shown} history={history} basePath={basePath} baseUrl={baseUrl} />;
}

/** 서버 렌더와 하이드레이션의 첫 렌더에서만 `false`다. 처음부터 브라우저에서 그리면 바로 `true`다. */
const useInBrowser = () =>
	useSyncExternalStore(
		() => () => {},
		() => true,
		() => false,
	);

/** 연결 하나를 연다. 서버 주소나 관리자의 경로, 쿠키 정책이 바뀌면 `key`로 연결을 통째로 새로 만든다. */
function BrowserAdmin({
	baseUrl = "/api",
	basePath,
	credentials = "same-origin",
	...callbacks
}: MontiAdminProps & { basePath: string }) {
	return (
		<AdminSession
			key={`${credentials} ${basePath} ${baseUrl}`}
			baseUrl={baseUrl}
			basePath={basePath}
			credentials={credentials}
			{...callbacks}
		/>
	);
}

/**
 * 관리자 앱 한 벌: `basePath` 아래의 브라우저 경로로 움직이는 라우터, 말, 개인 설정, 서버 HTTP API에 붙는 데이터 클라이언트와 쿼리 캐시. 사이트(예:
 * `@monti-cms/admin/next`)는 이것 하나를 페이지에 놓는다. 주소와 저장소를 읽는 화면이라 서버에서는 아무것도 그리지 않는다.
 */
export function MontiAdmin({ basePath = "/admin", ...props }: MontiAdminProps) {
	const normalized = normalizeAdminBasePath(basePath);
	return useInBrowser() ? <BrowserAdmin {...props} basePath={normalized} /> : null;
}
