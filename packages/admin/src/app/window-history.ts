// 창에 하나뿐인 `window.history`의 기록 함수를 덮어써서, 붙어 있는 연결들에 누가 기록을 쓰는지 알린다.
//
// 덮어쓴 함수는 연결마다 따로가 아니라 함께 쓴다. 호스트(Next.js 등)가 우리 함수를 받아 두고 그 위에 덮어썼다가 나중에 되돌리면, 처음의
// 연결은 이미 내려가고 다른 연결이 붙어 있을 수 있다. 되살아난 함수도 그때 붙어 있는 연결에 알린다.

export type HistoryWriter = Pick<History, "pushState" | "replaceState">;

interface HistoryConnection {
	/** 기록을 쓰기 바로 전. `adds`면 새 기록이고, `beneath`는 지금 불린 함수가 덮어쓴 아래의 함수들이다. */
	beforeWrite(adds: boolean, url: string | URL | null | undefined, beneath: HistoryWriter): void;
	afterWrite(): void;
}

const connections = new Set<HistoryConnection>();
/** 우리가 덮어쓴 함수 → 그 아래에 있던 함수. */
const beneathOf = new WeakMap<History["pushState"], History["pushState"]>();
/** 우리 함수가 겹쳐 있으면(그 사이에 호스트의 함수가 있으면) 가장 바깥 것만 알린다. */
let writing = false;

function patch() {
	const { pushState, replaceState } = window.history;
	if (beneathOf.has(pushState) && beneathOf.has(replaceState)) return;
	const beneath: HistoryWriter = {
		pushState: pushState.bind(window.history),
		replaceState: replaceState.bind(window.history),
	};
	const announce =
		(write: History["pushState"], adds: boolean): History["pushState"] =>
		(data, unused, url) => {
			if (writing) return write(data, unused, url);
			writing = true;
			try {
				for (const connection of connections) connection.beforeWrite(adds, url, beneath);
				write(data, unused, url);
				for (const connection of connections) connection.afterWrite();
			} finally {
				writing = false;
			}
		};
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
