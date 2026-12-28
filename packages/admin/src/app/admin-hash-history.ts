import { createBrowserHistory } from "@tanstack/react-router";

/** 해시 안의 주소: 경로와 쿼리. */
function readHash() {
	const raw = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "/";
	// `//`로 시작하면 라우터가 주소가 아니라 다른 사이트의 이름으로 읽어 처음부터 멈춘다. 앞의 `/`는 늘 하나로 둔다.
	const href = `/${raw.replace(/^[/\\]+/, "")}`;
	const queryIndex = href.indexOf("?");
	const pathname = queryIndex === -1 ? href : href.slice(0, queryIndex) || "/";
	const search = queryIndex === -1 ? "" : href.slice(queryIndex);
	return { href, pathname, search };
}

/**
 * 호스트 페이지 쿼리(`?scenario=extreme`)와 해시 내부 쿼리(`#/c/posts?q=a`)가 충돌하지 않는 해시 히스토리.
 * 기본 `createHashHistory`는 해시 뒤에 호스트 `location.search`를 이어 붙여 `?q=a?scenario=extreme`로 깨뜨린다.
 *
 * 호스트가 해시 안의 주소는 그대로 두고 기록만 고쳐 쓰면 라우터에 알리지 않는다. Next.js는 React가 화면을 고치는 중
 * (`useInsertionEffect`)에 그렇게 하는데, 그때 라우터가 다시 그리려 하면 React가 오류로 막는다. 해시가 바뀌었으면 알리되,
 * 같은 까닭으로 그 자리가 아니라 고치던 일이 끝난 뒤(마이크로태스크)에 알린다.
 */
export function createAdminHashHistory() {
	const original = window.history.replaceState;
	const history = createBrowserHistory({
		parseLocation: () => {
			const state = (window.history.state ?? { __TSR_index: 0, key: "init", __TSR_key: "init" }) as {
				__TSR_index: number;
				key?: string;
				__TSR_key?: string;
			};
			return { ...readHash(), hash: "", state };
		},
		createHref: (href) => `${window.location.pathname}${window.location.search}#${href}`,
	});
	// 라우터가 덮어쓴 함수. 부르면 주소를 다시 읽어 구독자에게 알린다. `history.destroy()`가 `original`로 되돌린다.
	const notifying = window.history.replaceState;
	const destroy = history.destroy;
	let destroyed = false;
	history.destroy = () => {
		destroyed = true;
		destroy();
	};
	const notifyLater = () =>
		queueMicrotask(() => {
			if (destroyed) return;
			// 그사이 라우터가 옮긴 자리가 있으면 먼저 주소에 적는다. 안 그러면 옛 주소를 읽어 그 이동을 되돌린다.
			history.flush();
			notifying.call(window.history, window.history.state, "");
		});
	window.history.replaceState = function replaceState(...args) {
		const before = readHash().href;
		original.apply(window.history, args);
		const ownWrite = history._ignoreSubscribers === true;
		if (!ownWrite && readHash().href !== before) notifyLater();
	};
	return history;
}
