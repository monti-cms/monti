import { createBrowserHistory } from "@tanstack/react-router";
import { connectWindowHistory, type HistoryWriter } from "./window-history.ts";

interface AddressSpace {
	/** 지금 주소에서 라우터가 읽을 경로와 쿼리. */
	read: () => string;
	/** 라우터의 주소를 브라우저에 적을 모양으로. 없으면 그대로 적는다. */
	createHref?: (href: string) => string;
}

const NOWHERE: HistoryWriter = { pushState: () => {}, replaceState: () => {} };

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
 *
 * 만들면 곧바로 `window.history`를 덮어쓰고 창의 이벤트를 듣는다. 다 쓰면 `destroy()`로 되돌린다(`useConnectedHistory`).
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
	let destroyed = false;
	/** 라우터가 쓰는 것이 가는 곳. 평소에는 호스트가 덮어쓴 함수까지 거치는 `window.history`다. */
	let sink: HistoryWriter = window.history;
	const writeInto = (writer: HistoryWriter, work: () => void) => {
		const previous = sink;
		sink = writer;
		try {
			work();
		} finally {
			sink = previous;
		}
	};
	/** 치운 뒤에는 `sink`가 무엇이든 쓰지 않는다. 구독자가 알림을 받는 중에(`writeInto` 안에서) 치울 수도 있다. */
	const writer = () => (destroyed ? NOWHERE : sink);
	// 라우터에는 창 대신 이것을 준다. 라우터가 덮어쓰는 함수가 진짜 `window.history`에 남지 않고, 치운 뒤의 이동은 어디에도 가지 않는다.
	const routerHistory = {
		get state() {
			return window.history.state;
		},
		get length() {
			return window.history.length;
		},
		pushState: (...args: Parameters<History["pushState"]>) => writer().pushState(...args),
		replaceState: (...args: Parameters<History["replaceState"]>) => writer().replaceState(...args),
		go: (delta: number) => {
			if (!destroyed) window.history.go(delta);
		},
		back: () => routerHistory.go(-1),
		forward: () => routerHistory.go(1),
	};
	const history = createBrowserHistory({
		window: {
			history: routerHistory,
			addEventListener: window.addEventListener.bind(window),
			removeEventListener: window.removeEventListener.bind(window),
		},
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
	let notifying = false;
	/** 한 번에 여러 번 쓰여도(호스트의 함수가 우리 함수를 거듭 부를 때) 끝난 자리를 한 번만 알린다. */
	const notifyLater = () => {
		if (notifying) return;
		notifying = true;
		queueMicrotask(() => {
			notifying = false;
			if (destroyed) return;
			// 그사이 라우터가 옮긴 자리가 있으면 먼저 주소에 적는다. 안 그러면 옛 주소를 읽어 그 이동을 되돌린다.
			history.flush();
			// 그사이 라우터가 보고 있는 자리로 돌아왔으면 알릴 것이 없다. 자리가 그대로인 호스트의 기록은 상태가 달라도 알리지 않는다.
			if (readPlace().href === history.location.href) return;
			// 라우터가 덮어쓴 함수를 부르면 주소를 다시 읽어 구독자에게 알린다. 적을 것은 없다.
			writeInto(NOWHERE, () => routerHistory.replaceState(null, ""));
		});
	};
	const connectedAt = readPlace().href;
	const disconnect = connectWindowHistory({
		/**
		 * 호스트가 주소를 바꾸거나 기록을 새로 쌓으면 라우터의 대기 중인 이동을 먼저 적는다. 나중에 적히면 호스트가 쓴 것을 덮는다.
		 * 호스트가 준 주소로 곧바로 바뀌면 덮어쓰기 전의 함수로 적는다. Next.js가 덮어쓴 함수로 적으면 Next.js가 이 옛 주소를 새 주소로
		 * 알고 되돌려 놓는다. 주소를 주지 않았으면 이 이동이 그대로 지금 주소로 남으므로 Next.js도 알게 한다.
		 */
		beforeWrite: (adds, url, beneath) => {
			if (!history._ignoreSubscribers) {
				if (adds && url == null) history.flush();
				else if (adds || changesAddress(url)) writeInto(beneath, history.flush);
			}
			return readPlace().href;
		},
		afterWrite: (before = connectedAt) => {
			if (!history._ignoreSubscribers && readPlace().href !== before) notifyLater();
		},
	});
	const stopListening = history.destroy;
	history.destroy = () => {
		// 적지 않은 이동과 이 뒤의 이동은 버린다. 두면 치운 뒤에 호스트의 주소를 바꾼다.
		destroyed = true;
		stopListening();
		disconnect();
	};
	return history;
}
