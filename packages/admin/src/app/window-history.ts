// 창에 하나뿐인 `window.history`의 기록 함수를 덮어써서, 붙어 있는 연결들에 누가 기록을 쓰는지 알린다.
//
// 덮어쓴 함수는 연결마다 따로가 아니라 함께 쓴다. 호스트(Next.js 등)가 우리 함수를 받아 두고 그 위에 덮어썼다가 나중에 되돌리면, 처음의
// 연결은 이미 내려가고 다른 연결이 붙어 있을 수 있다. 되살아난 함수도 그때 붙어 있는 연결에 알린다.

export type HistoryWriter = Pick<History, "pushState" | "replaceState">;

interface HistoryConnection {
	/**
	 * 기록을 쓰기 바로 전. `adds`면 새 기록이고, `beneath`는 지금 불린 함수가 덮어쓴 아래의 함수들이다. 호스트의 함수가 쓰는 도중에 다른
	 * 기록을 또 쓰면 겹쳐서 불린다. 돌려준 값은 짝이 되는 `afterWrite`가 받는다.
	 */
	beforeWrite(adds: boolean, url: string | URL | null | undefined, beneath: HistoryWriter): string;
	/** 쓴 바로 뒤. 쓰는 도중에 붙은 연결은 `before`를 받지 못한다. */
	afterWrite(before: string | undefined): void;
}

const connections = new Set<HistoryConnection>();
/** 우리가 덮어쓴 함수 → 그 아래에 있던 함수. */
const beneathOf = new WeakMap<History["pushState"], History["pushState"]>();

/**
 * Next.js는 `pushState.bind(window.history)`로 받아 두었다가 그 새 함수를 되돌려 놓는다. 그러면 우리 것인지 알아볼 수 없어 연결할 때마다
 * 쌓인다. 우리 함수는 `this`를 쓰지 않으므로 이렇게 묶을 때만 자기 자신을 준다. 다르게 묶으면 표준대로 새 함수를 준다.
 */
function keepIdentityWhenBound(own: History["pushState"]) {
	function bind(this: unknown, thisArg: unknown, ...args: unknown[]) {
		if (this === own && thisArg === window.history && args.length === 0) return own;
		return Function.prototype.bind.call(this as typeof own, thisArg, ...args);
	}
	Object.defineProperty(own, "bind", { value: bind, writable: true, configurable: true });
	return own;
}

function patch() {
	const { pushState, replaceState } = window.history;
	if (beneathOf.has(pushState) && beneathOf.has(replaceState)) return;
	const beneath: HistoryWriter = {
		pushState: pushState.bind(window.history),
		replaceState: replaceState.bind(window.history),
	};
	const announce = (write: History["pushState"], adds: boolean) =>
		keepIdentityWhenBound((data, unused, url) => {
			const before = new Map<HistoryConnection, string>();
			for (const connection of connections) before.set(connection, connection.beforeWrite(adds, url, beneath));
			write(data, unused, url);
			for (const connection of connections) connection.afterWrite(before.get(connection));
		});
	window.history.pushState = announce(beneath.pushState, true);
	window.history.replaceState = announce(beneath.replaceState, false);
	beneathOf.set(window.history.pushState, pushState);
	beneathOf.set(window.history.replaceState, replaceState);
}

/** 맨 위에 있는 우리 함수를 걷는다. 호스트의 함수 아래에 남는 것은 알릴 연결이 없으면 그대로 넘기기만 한다. */
function unpatch() {
	for (const name of ["pushState", "replaceState"] as const) {
		let beneath = beneathOf.get(window.history[name]);
		while (beneath !== undefined) {
			window.history[name] = beneath;
			beneath = beneathOf.get(beneath);
		}
	}
}

/** 창의 기록에 연결을 붙인다. 돌려준 함수로 뗀다. 마지막 연결이 떨어지면 `window.history`를 되돌린다. */
export function connectWindowHistory(connection: HistoryConnection): () => void {
	patch();
	connections.add(connection);
	return () => {
		connections.delete(connection);
		if (connections.size === 0) unpatch();
	};
}
