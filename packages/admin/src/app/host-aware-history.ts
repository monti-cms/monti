import { createBrowserHistory } from "@tanstack/react-router";

interface AddressSpace {
	/** 지금 주소에서 라우터가 읽을 경로와 쿼리. */
	read: () => string;
	/** 라우터의 주소를 브라우저에 적을 모양으로. 없으면 그대로 적는다. */
	createHref?: (href: string) => string;
}

/** 이 주소를 적으면 지금 주소가 바뀌는지. 주소를 안 주면 그대로이고, 못 읽는 주소는 브라우저가 거절한다. */
function changesAddress(url: string | URL | null | undefined): boolean {
	const base = document.baseURI;
	return url != null && URL.canParse(url, base) && new URL(url, base).href !== window.location.href;
}

/**
 * 호스트 페이지와 한 창의 기록(`window.history`)을 나눠 쓰는 히스토리.
 *
 * 호스트가 라우터의 경로와 쿼리는 그대로 두고 기록만 쓰면 라우터에 알리지 않는다. Next.js는 React가 화면을 고치는 중
 * (`useInsertionEffect`)에 그렇게 하는데, 그때 라우터가 다시 그리려 하면 React가 오류로 막는다. 경로나 쿼리가 바뀌었으면 알리되,
 * 같은 까닭으로 그 자리가 아니라 고치던 일이 끝난 뒤(마이크로태스크)에 알린다.
 */
export function createHostAwareHistory({ read, createHref }: AddressSpace) {
	const readPlace = () => {
		// `//`로 시작하면 라우터가 주소가 아니라 다른 사이트의 이름으로 읽어 처음부터 멈춘다. 앞의 `/`는 늘 하나로 둔다.
		const href = `/${read().replace(/^[/\\]+/, "")}`;
		const queryIndex = href.indexOf("?");
		const pathname = queryIndex === -1 ? href : href.slice(0, queryIndex) || "/";
		const search = queryIndex === -1 ? "" : href.slice(queryIndex);
		return { href, pathname, search };
	};
	const originalPush = window.history.pushState.bind(window.history);
	const original = window.history.replaceState.bind(window.history);
	const history = createBrowserHistory({
		parseLocation: () => {
			const state = (window.history.state ?? { __TSR_index: 0, key: "init", __TSR_key: "init" }) as {
				__TSR_index: number;
				key?: string;
				__TSR_key?: string;
			};
			return { ...readPlace(), hash: "", state };
		},
		createHref,
	});
	/** 라우터가 아직 주소에 적지 않은 이동을 이 함수들로 지금 적는다. */
	const flushWith = (writers: Pick<History, "pushState" | "replaceState">) => {
		const { pushState, replaceState } = window.history;
		Object.assign(window.history, writers);
		history.flush();
		Object.assign(window.history, { pushState, replaceState });
	};
	// 라우터가 덮어쓴 함수. 부르면 주소를 다시 읽어 구독자에게 알린다. `history.destroy()`가 `original`로 되돌린다.
	const notifying = window.history.replaceState;
	const destroy = history.destroy;
	let destroyed = false;
	history.destroy = () => {
		destroyed = true;
		// 적지 않은 이동은 버린다. 두면 치운 뒤에 호스트의 주소를 바꾼다.
		flushWith({ pushState: () => {}, replaceState: () => {} });
		destroy();
	};
	const notifyLater = () =>
		queueMicrotask(() => {
			if (destroyed) return;
			// 그사이 라우터가 옮긴 자리가 있으면 먼저 주소에 적는다. 안 그러면 옛 주소를 읽어 그 이동을 되돌린다.
			history.flush();
			notifying.call(window.history, window.history.state, "");
		});
	/**
	 * 호스트가 주소를 바꾸거나 기록을 새로 쌓으면 라우터의 대기 중인 이동을 먼저 적는다. 나중에 적히면 호스트가 쓴 것을 덮는다.
	 * 호스트가 준 주소로 곧바로 바뀌면 덮어쓰기 전의 함수로 적는다. Next.js가 덮어쓴 함수로 적으면 Next.js가 이 옛 주소를 새 주소로
	 * 알고 되돌려 놓는다. 주소를 주지 않았으면 이 이동이 그대로 지금 주소로 남으므로 Next.js도 알게 한다.
	 */
	const hostWrite =
		(write: History["replaceState"], adds: boolean): History["replaceState"] =>
		(data, unused, url) => {
			if (history._ignoreSubscribers) return write(data, unused, url);
			if (adds && url == null) history.flush();
			else if (adds || changesAddress(url)) flushWith({ pushState: originalPush, replaceState: original });
			const before = readPlace().href;
			write(data, unused, url);
			if (readPlace().href !== before) notifyLater();
		};
	window.history.pushState = hostWrite(originalPush, true);
	window.history.replaceState = hostWrite(original, false);
	return history;
}
