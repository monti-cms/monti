import { afterEach, describe, expect, it, vi } from "vitest";
import { createAdminBrowserHistory, normalizeAdminBasePath } from "./admin-browser-history.ts";

const initialUrl = window.location.href;

afterEach(() => {
	window.history.replaceState(null, "", initialUrl);
});

/** 예약된 쓰기와 알림(마이크로태스크)이 모두 돌 만큼 기다린다. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

const REJECTED = [
	"admin",
	"//evil",
	"/\\evil",
	"/admin?a=1",
	"/admin#x",
	"/admin\n",
	"/admin/..",
	"/admin/%2e%2e",
	"/admin/%E0%A4%A",
];

function isRejected(basePath: string): boolean {
	try {
		normalizeAdminBasePath(basePath);
		return false;
	} catch {
		return true;
	}
}

describe("createAdminBrowserHistory", () => {
	it("ADM-APP-61 <code>createAdminBrowserHistory</code>와 <code>basePath</code> 정규화는 안전하지 않은 <code>basePath</code>를 거절하고, 경로·쿼리가 같은 호스트 <code>replaceState</code>에는 알림을 보내지 않으며, 변경은 마이크로태스크로 반영하고 <code>pushState</code> 경합과 <code>destroy()</code> 정리를 보장한다", async () => {
		// ADM-APP-61.1
		expect(["/admin/", "", "/"].map(normalizeAdminBasePath)).toEqual(["/admin", "", ""]);
		// ADM-APP-61.1
		expect(REJECTED.filter((basePath) => !isRejected(basePath))).toEqual([]);

		window.history.replaceState(null, "", "/admin/media?folder=a");
		const originals = [window.history.pushState, window.history.replaceState];
		const history = createAdminBrowserHistory();
		const subscriber = vi.fn();
		history.subscribe(subscriber);
		const place = () => `${history.location.pathname}${history.location.search}`;
		const calls = () => subscriber.mock.calls.length;

		window.history.replaceState({ host: 1 }, "");
		await settle();
		// ADM-APP-61.2
		expect([window.history.state, calls()]).toEqual([{ host: 1 }, 0]);

		const moves = ["/admin/media?folder=b", "/admin/trash?folder=b"];
		const seen = [];
		for (const url of moves) {
			window.history.replaceState(null, "", url);
			const during = calls();
			await Promise.resolve();
			seen.push({ during, after: calls(), place: place() });
		}
		// ADM-APP-61.3
		expect(seen).toEqual([
			{ during: 0, after: 1, place: moves[0] },
			{ during: 1, after: 2, place: moves[1] },
		]);

		history.replace("/admin/c/posts");
		window.history.pushState({ host: 1 }, "", "/admin/settings/site");
		const beforePush = calls();
		await settle();
		// ADM-APP-61.4
		expect([window.location.pathname, window.history.state, place(), calls() > beforePush]).toEqual([
			"/admin/settings/site",
			{ host: 1 },
			"/admin/settings/site",
			true,
		]);
		const beforeBack = calls();
		window.history.back();
		await vi.waitFor(() =>
			// ADM-APP-61.4
			expect([window.location.pathname, place(), calls() > beforeBack]).toEqual([
				"/admin/c/posts",
				"/admin/c/posts",
				true,
			]),
		);

		window.history.replaceState(null, "", "/admin/c/posts?q=a#top");
		history.replace("/admin/media");
		const beforeDestroy = calls();
		history.destroy();
		await settle();
		// ADM-APP-61.5
		expect([window.history.pushState, window.history.replaceState]).toEqual(originals);
		// ADM-APP-61.5
		expect([window.location.pathname, window.location.search, calls()]).toEqual([
			"/admin/c/posts",
			"?q=a",
			beforeDestroy,
		]);
	});

	it("회귀: 끝의 공백을 떼면 다른 경로가 되는 basePath는 거절한다", () => {
		expect(["/admin/.. ", "/.. ", "/admin ", "/admin/%2e%2e%20"].filter((path) => !isRejected(path))).toEqual([]);
	});

	it("회귀: destroy() 뒤에 늦게 부른 이동은 주소를 바꾸지 않고, 그 위에 호스트가 덮어쓴 함수는 그대로 남아 쓰인다", async () => {
		window.history.replaceState(null, "", "/admin/media");
		const originals = [window.history.pushState, window.history.replaceState];
		const history = createAdminBrowserHistory();
		const subscriber = vi.fn();
		history.subscribe(subscriber);
		const beneath = window.history.replaceState;
		const hostReplace: History["replaceState"] = (...args) => beneath.apply(window.history, args);
		window.history.replaceState = hostReplace;
		history.destroy();
		expect([window.history.pushState, window.history.replaceState]).toEqual([originals[0], hostReplace]);

		history.push("/admin/trash");
		history.replace("/admin/trash");
		history.back();
		await settle();
		expect(window.location.pathname).toBe("/admin/media");

		subscriber.mockClear();
		window.history.replaceState({ host: 1 }, "", "/admin/c/posts");
		await settle();
		expect([window.location.pathname, window.history.state, subscriber.mock.calls]).toEqual([
			"/admin/c/posts",
			{ host: 1 },
			[],
		]);
		window.history.replaceState = originals[1] as History["replaceState"];
	});

	it("회귀: 주소가 바뀌었다는 알림을 받는 중에 연결을 바꿔도, 이전 히스토리의 이동은 새 연결의 주소와 자리를 덮지 않는다", async () => {
		window.history.replaceState(null, "", "/admin/media");
		const old = createAdminBrowserHistory();
		let next: ReturnType<typeof createAdminBrowserHistory> | undefined;
		old.subscribe(() => {
			if (next !== undefined) return;
			old.destroy();
			next = createAdminBrowserHistory();
		});
		window.history.replaceState(null, "", "/cms/c/posts");
		await settle();
		old.replace("/admin/trash");
		old.push("/admin/trash");
		await settle();
		const places = [window.location.pathname, next?.location.pathname];
		next?.destroy();
		expect(places).toEqual(["/cms/c/posts", "/cms/c/posts"]);
	});

	it("회귀: 호스트가 이전 관리자의 함수를 받아 두었다가 되돌려도 지금 관리자는 주소를 계속 따라가고, 모두 내려가면 원래 함수로 돌아간다", async () => {
		window.history.replaceState(null, "", "/admin/media");
		const originals = [window.history.pushState, window.history.replaceState];
		const functions = () => [window.history.pushState, window.history.replaceState];
		const first = createAdminBrowserHistory();
		const captured = { pushState: window.history.pushState, replaceState: window.history.replaceState };
		const hostCalls = vi.fn();
		const hostPatch = {
			pushState: (...args: Parameters<History["pushState"]>) => {
				hostCalls(args[2]);
				captured.pushState.apply(window.history, args);
			},
			replaceState: (...args: Parameters<History["replaceState"]>) => {
				hostCalls(args[2]);
				captured.replaceState.apply(window.history, args);
			},
		};
		Object.assign(window.history, hostPatch);
		first.destroy();
		const afterFirst = functions();

		const second = createAdminBrowserHistory();
		const subscriber = vi.fn();
		second.subscribe(subscriber);
		const moveTo = async (path: string) => {
			subscriber.mockClear();
			hostCalls.mockClear();
			window.history.replaceState(null, "", path);
			await settle();
			return [window.location.pathname, second.location.pathname, subscriber.mock.calls.length, hostCalls.mock.calls];
		};
		const beforeRestore = await moveTo("/admin/trash");
		Object.assign(window.history, captured);
		const afterRestore = await moveTo("/admin/c/posts");
		window.history.pushState(null, "", "/admin/tools/keys");
		await settle();
		const pushed = second.location.pathname;
		second.destroy();

		// 호스트의 함수가 위에 남아 있으면 건드리지 않는다.
		expect(afterFirst).toEqual([hostPatch.pushState, hostPatch.replaceState]);
		expect(beforeRestore).toEqual(["/admin/trash", "/admin/trash", 1, [["/admin/trash"]]]);
		expect(afterRestore).toEqual(["/admin/c/posts", "/admin/c/posts", 1, []]);
		expect(pushed).toBe("/admin/tools/keys");
		expect(functions()).toEqual(originals);
		window.history.replaceState({ host: 1 }, "", "/admin/media");
		expect([window.location.pathname, window.history.state]).toEqual(["/admin/media", { host: 1 }]);
	});

	it("회귀: 호스트의 replaceState가 안에서 pushState를 불러도, 대기 중이던 관리자 이동이 먼저 적히고 호스트가 쌓은 기록은 그대로 남는다", async () => {
		window.history.replaceState(null, "", "/admin/media");
		const native = window.history.replaceState;
		window.history.replaceState = (data, unused, url) => {
			if (data?.adds) window.history.pushState({ host: 1 }, "", "/admin/settings/site");
			else native.call(window.history, data, unused, url);
		};
		const history = createAdminBrowserHistory();
		const subscriber = vi.fn();
		history.replace("/admin/c/posts");
		history.subscribe(subscriber);
		window.history.replaceState({ adds: true }, "");
		await settle();
		const pushed = [window.location.pathname, window.history.state, history.location.pathname];
		const notified = subscriber.mock.calls.length;
		window.history.back();
		await vi.waitFor(() => expect(window.location.pathname).not.toBe("/admin/settings/site"));
		const previous = window.location.pathname;
		history.destroy();
		window.history.replaceState = native;
		expect(pushed).toEqual(["/admin/settings/site", { host: 1 }, "/admin/settings/site"]);
		expect([notified, previous]).toEqual([1, "/admin/c/posts"]);
	});

	it("회귀: Next.js처럼 bind한 함수를 되돌려 놓는 호스트와 여러 번 다시 연결해도 window.history에 우리 함수가 쌓이지 않는다", async () => {
		window.history.replaceState(null, "", "/admin/media");
		const functions = () => [window.history.pushState, window.history.replaceState];
		const originals = functions();
		const rounds = [];
		for (const round of [1, 2, 3, 4]) {
			const first = createAdminBrowserHistory();
			const pushState = window.history.pushState.bind(window.history);
			const replaceState = window.history.replaceState.bind(window.history);
			window.history.pushState = (...args) => pushState(...args);
			window.history.replaceState = (...args) => replaceState(...args);
			first.destroy();
			const second = createAdminBrowserHistory();
			Object.assign(window.history, { pushState, replaceState });
			window.history.replaceState(null, "", `/admin/c/round-${round}`);
			await settle();
			const place = second.location.pathname;
			second.destroy();
			rounds.push([place, functions().map((current, index) => current === originals[index])]);
		}
		Object.assign(window.history, { pushState: originals[0], replaceState: originals[1] });
		expect(rounds).toEqual([1, 2, 3, 4].map((round) => [`/admin/c/round-${round}`, [true, true]]));
	});

	it("회귀: 호스트가 쓰는 도중에 다른 주소를 거쳐 제자리로 돌아오면 구독자에게 알리지 않는다", async () => {
		window.history.replaceState(null, "", "/admin/media");
		const native = window.history.replaceState;
		window.history.replaceState = (data, unused, url) => {
			if (data?.roundTrip) window.history.replaceState(null, "", "/admin/trash");
			native.call(window.history, data, unused, url);
		};
		const history = createAdminBrowserHistory();
		const subscriber = vi.fn();
		history.subscribe(subscriber);
		window.history.replaceState({ roundTrip: true }, "", "/admin/media");
		await settle();
		const seen = [window.location.pathname, history.location.pathname, subscriber.mock.calls.length];
		history.destroy();
		window.history.replaceState = native;
		expect(seen).toEqual(["/admin/media", "/admin/media", 0]);
	});

	it("회귀: 덮어쓴 함수의 bind는 window.history에만 묶을 때 자기 자신을 주고, 나머지는 표준대로 새 함수를 준다", () => {
		const history = createAdminBrowserHistory();
		const { replaceState } = window.history;
		const other = function (this: unknown, ...args: unknown[]) {
			return [this, ...args];
		};
		const sameWhenBound = [
			replaceState.bind(window.history),
			replaceState.bind(null),
			replaceState.bind(window.history, { host: 1 }),
		].map((bound) => bound === replaceState);
		const borrowed = Reflect.apply(replaceState.bind, other, [window.history, 1]);
		replaceState.bind(window.history, { host: 2 }, "")("/admin/trash");
		const written = [window.location.pathname, window.history.state];
		history.destroy();
		expect(sameWhenBound).toEqual([true, false, false]);
		expect(borrowed(2)).toEqual([window.history, 1, 2]);
		expect(written).toEqual(["/admin/trash", { host: 2 }]);
	});
});
