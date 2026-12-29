import { afterEach, describe, expect, it, vi } from "vitest";
import { createAdminHashHistory } from "./admin-hash-history.ts";

const initialUrl = window.location.href;

afterEach(() => {
	window.history.replaceState(null, "", initialUrl);
});

describe("createAdminHashHistory", () => {
	it("ADM-APP-57 <code>createAdminHashHistory</code>는 해시 안 경로와 쿼리가 바뀌지 않은 호스트 <code>window.history.replaceState</code> 호출에는 구독자에게 알림을 보내지 않고, 해시 변경은 커밋 이후 마이크로태스크로 안전하게 반영하며 대기 중인 관리자 이동을 덮어쓰지 않는다", async () => {
		window.history.replaceState(null, "", "#/media?folder=a");
		const original = window.history.replaceState;
		const history = createAdminHashHistory();
		const subscriber = vi.fn();
		history.subscribe(subscriber);
		const place = () => ({ pathname: history.location.pathname, search: history.location.search });

		window.history.replaceState({ host: 1 }, "");
		// ADM-APP-57.1
		expect([window.history.state, subscriber.mock.calls.length]).toEqual([{ host: 1 }, 0]);

		window.history.replaceState({ host: 2 }, "", "?host=2#/media?folder=a");
		// ADM-APP-57.2
		expect([window.location.search, subscriber.mock.calls.length]).toEqual(["?host=2", 0]);

		history.replace("/media?folder=a", { own: 1 } as object);
		history.flush();
		// ADM-APP-57.3
		expect(subscriber).toHaveBeenCalledTimes(1);

		const during: number[] = [];
		window.history.replaceState(null, "", "#/media?folder=b");
		during.push(subscriber.mock.calls.length);
		await Promise.resolve();
		// ADM-APP-57.4
		expect([during, subscriber.mock.calls.length, place()]).toEqual([
			[1],
			2,
			{ pathname: "/media", search: "?folder=b" },
		]);

		window.history.replaceState(null, "", "#/trash?folder=b");
		during.push(subscriber.mock.calls.length);
		await Promise.resolve();
		// ADM-APP-57.5
		expect([during, subscriber.mock.calls.length, place()]).toEqual([
			[1, 2],
			3,
			{ pathname: "/trash", search: "?folder=b" },
		]);

		history.replace("/c/posts");
		window.history.replaceState(null, "", "#/settings/site");
		await new Promise((resolve) => setTimeout(resolve));
		// ADM-APP-57.6
		expect([window.location.hash, place()]).toEqual(["#/settings/site", { pathname: "/settings/site", search: "" }]);

		const notified = subscriber.mock.calls.length;
		history.destroy();
		window.history.replaceState(null, "", "#/c/posts");
		await Promise.resolve();
		// ADM-APP-57.7
		expect([window.history.replaceState === original, subscriber.mock.calls.length]).toEqual([true, notified]);
	});

	it("회귀: 호스트가 덮어쓴 함수로 해시를 바꾸면, 대기 중이던 관리자 이동은 호스트에 알려지지 않는다", async () => {
		window.history.replaceState(null, "", "#/media");
		const history = createAdminHashHistory();
		const beneath = window.history.replaceState;
		const seen: unknown[] = [];
		// Next.js처럼 주소를 먼저 받아 적고 아래 함수를 부른다.
		window.history.replaceState = (data, unused, url) => {
			seen.push(url);
			beneath.call(window.history, data, unused, url);
		};
		history.push("/c/posts");
		window.history.replaceState(null, "", "#/settings/site");
		await new Promise((resolve) => setTimeout(resolve));
		expect([
			seen[0],
			seen.some((url) => String(url).includes("#/c/posts")),
			window.location.hash,
			history.location.pathname,
		]).toEqual(["#/settings/site", false, "#/settings/site", "/settings/site"]);
		history.destroy();
	});

	it("회귀: 호스트가 pushState로 주소를 바꾸거나 replaceState로 호스트 쿼리만 바꿔도, 대기 중이던 관리자 이동이 되돌리지 않는다", async () => {
		window.history.replaceState(null, "", "#/media");
		const history = createAdminHashHistory();
		const moveThen = async (write: () => void) => {
			history.replace("/c/posts");
			write();
			await new Promise((resolve) => setTimeout(resolve));
			return [window.location.search, window.location.hash, history.location.pathname];
		};
		const pushed = await moveThen(() => window.history.pushState(null, "", "#/settings/site"));
		const queried = await moveThen(() => window.history.replaceState(null, "", "?host=2#/settings/site"));
		expect([pushed.slice(1), queried]).toEqual([
			["#/settings/site", "/settings/site"],
			["?host=2", "#/settings/site", "/settings/site"],
		]);
		history.destroy();
	});

	it("회귀: 호스트가 지금 주소 그대로 pushState를 불러도, 대기 중이던 관리자 이동이 새 기록과 그 상태를 덮지 않는다", async () => {
		const pushDuringMove = async (url?: string) => {
			window.history.replaceState(null, "", "#/media");
			const history = createAdminHashHistory();
			history.replace("/c/posts");
			window.history.pushState({ host: 1 }, "", url);
			await new Promise((resolve) => setTimeout(resolve));
			const pushed = [window.location.hash, window.history.state, history.location.pathname];
			history.destroy();
			const popped = new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
			window.history.back();
			await popped;
			return [...pushed, window.location.hash];
		};
		// 주소를 주면 그 주소가, 주지 않으면 관리자가 옮긴 주소가 새 기록이 된다. 바로 앞 기록은 어느 쪽이든 관리자가 옮긴 곳이다.
		expect([await pushDuringMove("#/media"), await pushDuringMove()]).toEqual([
			["#/media", { host: 1 }, "/media", "#/c/posts"],
			["#/c/posts", { host: 1 }, "/c/posts", "#/c/posts"],
		]);
	});

	it("회귀: destroy() 전에 대기 중이던 관리자 이동은 그 뒤에 주소를 바꾸지 않는다", async () => {
		for (const move of ["push", "replace"] as const) {
			window.history.replaceState(null, "", "#/media");
			const history = createAdminHashHistory();
			history[move]("/c/posts");
			history.destroy();
			await new Promise((resolve) => setTimeout(resolve));
			expect(window.location.hash).toBe("#/media");
		}
	});
});
