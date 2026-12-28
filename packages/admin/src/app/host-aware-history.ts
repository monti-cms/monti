import { createBrowserHistory } from "@tanstack/react-router";

interface AddressSpace {
	/** 지금 주소에서 라우터가 읽을 경로와 쿼리. */
	read: () => string;
	/** 라우터의 주소를 브라우저에 적을 모양으로. 없으면 그대로 적는다. */
	createHref?: (href: string) => string;
}

type Writer = Pick<History, "pushState" | "replaceState">;

const NOWHERE: Writer = { pushState: () => {}, replaceState: () => {} };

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
	const { pushState: beneathPush, replaceState: beneathReplace } = window.history;
	const beneath: Writer = {
		pushState: beneathPush.bind(window.history),
		replaceState: beneathReplace.bind(window.history),
	};
	let destroyed = false;
	/** 라우터가 쓰는 것이 가는 곳. 평소에는 호스트가 덮어쓴 함수까지 거치는 `window.history`다. */
	let sink: Writer = window.history;
	const writeInto = (writer: Writer, work: () => void) => {
		const previous = sink;
		sink = writer;
		try {
			work();
		} finally {
			sink = previous;
		}
	};
	// 라우터에는 창 대신 이것을 준다. 라우터가 덮어쓰는 함수가 진짜 `window.history`에 남지 않고, 치운 뒤의 이동은 어디에도 가지 않는다.
	const routerHistory = {
		get state() {
			return window.history.state;
		},
		get length() {
			return window.history.length;
		},
		pushState: (...args: Parameters<History["pushState"]>) => sink.pushState(...args),
		replaceState: (...args: Parameters<History["replaceState"]>) => sink.replaceState(...args),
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
	const notifyLater = () =>
		queueMicrotask(() => {
			if (destroyed) return;
			// 그사이 라우터가 옮긴 자리가 있으면 먼저 주소에 적는다. 안 그러면 옛 주소를 읽어 그 이동을 되돌린다.
			history.flush();
			// 라우터가 덮어쓴 함수를 부르면 주소를 다시 읽어 구독자에게 알린다. 적을 것은 없다.
			writeInto(NOWHERE, () => routerHistory.replaceState(null, ""));
		});
	/**
	 * 호스트가 주소를 바꾸거나 기록을 새로 쌓으면 라우터의 대기 중인 이동을 먼저 적는다. 나중에 적히면 호스트가 쓴 것을 덮는다.
	 * 호스트가 준 주소로 곧바로 바뀌면 덮어쓰기 전의 함수로 적는다. Next.js가 덮어쓴 함수로 적으면 Next.js가 이 옛 주소를 새 주소로
	 * 알고 되돌려 놓는다. 주소를 주지 않았으면 이 이동이 그대로 지금 주소로 남으므로 Next.js도 알게 한다.
	 */
	const hostWrite =
		(write: History["replaceState"], adds: boolean): History["replaceState"] =>
		(data, unused, url) => {
			if (destroyed || history._ignoreSubscribers) return write(data, unused, url);
			if (adds && url == null) history.flush();
			else if (adds || changesAddress(url)) writeInto(beneath, history.flush);
			const before = readPlace().href;
			write(data, unused, url);
			if (readPlace().href !== before) notifyLater();
		};
	const patchedPush = hostWrite(beneath.pushState, true);
	const patchedReplace = hostWrite(beneath.replaceState, false);
	window.history.pushState = patchedPush;
	window.history.replaceState = patchedReplace;
	const stopListening = history.destroy;
	history.destroy = () => {
		destroyed = true;
		// 적지 않은 이동과 이 뒤의 이동은 버린다. 두면 치운 뒤에 호스트의 주소를 바꾼다.
		sink = NOWHERE;
		stopListening();
		// 그 위에 호스트가 덮어쓴 함수가 있으면 지우지 않는다. 그 아래 남는 우리 함수는 이제 그대로 넘기기만 한다.
		if (window.history.pushState === patchedPush) window.history.pushState = beneathPush;
		if (window.history.replaceState === patchedReplace) window.history.replaceState = beneathReplace;
	};
	return history;
}
