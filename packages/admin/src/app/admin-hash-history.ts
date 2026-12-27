import { createBrowserHistory } from "@tanstack/react-router";

/**
 * 호스트 페이지 쿼리(`?scenario=extreme`)와 해시 내부 쿼리(`#/c/posts?q=a`)가 충돌하지 않는 해시 히스토리.
 * 기본 `createHashHistory`는 해시 뒤에 호스트 `location.search`를 이어 붙여 `?q=a?scenario=extreme`로 깨뜨린다.
 */
export function createAdminHashHistory() {
	return createBrowserHistory({
		parseLocation: () => {
			const raw = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "/";
			// `//`로 시작하면 라우터가 주소가 아니라 다른 사이트의 이름으로 읽어 처음부터 멈춘다. 앞의 `/`는 늘 하나로 둔다.
			const href = `/${raw.replace(/^[/\\]+/, "")}`;
			const queryIndex = href.indexOf("?");
			const pathname = queryIndex === -1 ? href : href.slice(0, queryIndex) || "/";
			const search = queryIndex === -1 ? "" : href.slice(queryIndex);
			const state = (window.history.state ?? { __TSR_index: 0, key: "init", __TSR_key: "init" }) as {
				__TSR_index: number;
				key?: string;
				__TSR_key?: string;
			};
			return { href, pathname, search, hash: "", state };
		},
		createHref: (href) => `${window.location.pathname}${window.location.search}#${href}`,
	});
}
