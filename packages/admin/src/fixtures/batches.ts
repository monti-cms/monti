import { screen, waitFor } from "storybook/test";

// 이어 불러오기 스토리의 도우미.

/** 화면의 이어 불러오기 영역. 남은 것이 없으면 `null`이다. */
export const loadMoreArea = () => document.querySelector<HTMLElement>('[data-slot="load-more"]');

/** 스토리에서 이어 불러오기 영역이 선 스크롤 칸(표 · 미디어 화면의 본문, 창의 몸)을 끝까지 내린다. */
export async function scrollToEnd(): Promise<HTMLElement> {
	const area = await waitFor(() => {
		const found = loadMoreArea();
		if (!found) throw new Error("이어 불러오기 영역이 없다");
		return found;
	});
	const scroller = scrollerOf(area);
	scroller.scrollTop = scroller.scrollHeight;
	return scroller;
}

/** `inside`를 담은 스크롤 칸. */
export function scrollerOf(inside: Element): HTMLElement {
	let scroller = inside.parentElement;
	while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
	if (!scroller) throw new Error("스크롤 칸이 없다");
	return scroller;
}

const painted = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

/** 마지막 묶음까지 다 불러올 때까지 기다린다. 끝까지 내려 보며 세는 것은 무거우므로, 되풀이하지 않고 이 뒤에 한 번만 센다. */
export const allLoaded = () =>
	waitFor(
		() => {
			if (loadMoreArea()) throw new Error("아직 남은 묶음이 있다");
		},
		{ timeout: 5000 },
	);

/** 끝까지 거듭 내려 남은 묶음을 모두 불러온다. `collectByScrolling`처럼 그동안 스크롤 칸을 숨긴다. */
export async function loadEveryBatch(): Promise<HTMLElement> {
	const scroller = await scrollToEnd();
	scroller.style.visibility = "hidden";
	await waitFor(
		() => {
			scroller.scrollTop = scroller.scrollHeight;
			if (loadMoreArea()) throw new Error("아직 남은 묶음이 있다");
		},
		{ timeout: 10_000 },
	);
	scroller.style.visibility = "";
	return scroller;
}

/**
 * 긴 목록은 화면 언저리의 것만 그린다. 맨 위부터 지금의 끝까지 한 화면씩 내리며 `selector`에 맞는 것의 글자나 주소를 서로 다른 것만 차례대로 모은다.
 * 다 보면 처음 보던 자리로 되돌린다. 세는 동안은 스크롤 칸을 숨긴다. 함께 도는 스토리들이 한 브라우저에서 칠하므로, 화면마다 칠하면 그쪽 움직임이 1초 넘게 멈춘다.
 */
export async function collectByScrolling(root: ParentNode, selector: string): Promise<string[]> {
	const first = root.querySelector(selector);
	if (!first) throw new Error(`화면에 ${selector}가 없다`);
	const scroller = scrollerOf(first);
	const start = scroller.scrollTop;
	const end = scroller.scrollHeight - scroller.clientHeight;
	const seen = new Set<string>();
	scroller.style.visibility = "hidden";
	for (let top = 0; ; top += scroller.clientHeight) {
		scroller.scrollTop = Math.min(top, end);
		await painted();
		for (const found of root.querySelectorAll(selector)) {
			seen.add(found.getAttribute("href") ?? found.textContent ?? "");
		}
		if (top >= end) break;
	}
	scroller.scrollTop = start;
	scroller.style.visibility = "";
	await painted();
	return [...seen];
}

/** 메모리 클라이언트의 `failOn`에 거는 것: `offset`에서 시작하는 묶음을 처음 한 번만 실패시킨다. */
export function failBatchOnce(offset: number) {
	let failed = false;
	return (input: unknown) => {
		if ((input as { offset?: number } | undefined)?.offset !== offset || failed) return undefined;
		failed = true;
		return "INTERNAL_ERROR" as const;
	};
}

/** 끝까지 내려 다음 묶음을 실패시키고, 저절로 다시 불렀다면 두 번째 호출이 성공했을 만큼 기다린 뒤 오류 알림을 돌려준다. */
export async function waitForFailedBatch(): Promise<HTMLElement> {
	await scrollToEnd();
	const alert = await screen.findByRole("alert");
	await new Promise((resolve) => setTimeout(resolve, 300));
	return alert;
}
