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
	it("ADM-APP-61 createAdminBrowserHistory와 basePath 정규화는 안전하지 않은 basePath를 거절하고, 경로·쿼리가 같은 호스트 replaceState에는 알림을 보내지 않으며, 변경은 마이크로태스크로 반영하고 pushState 경합과 destroy() 정리를 보장한다", async () => {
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
});
