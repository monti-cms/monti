import { screen } from "storybook/test";

// 이어 불러오기 스토리의 도우미.

/** 스토리에서 `inside`를 담은 스크롤 칸(표 · 미디어 화면의 본문, 창의 몸)을 끝까지 내린다. */
export function scrollToEnd(inside: HTMLElement): HTMLElement {
	let scroller = inside.parentElement;
	while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
	if (!scroller) throw new Error("스크롤 칸이 없다");
	scroller.scrollTop = scroller.scrollHeight;
	return scroller;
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
	scrollToEnd(await screen.findByRole("button", { name: "더 보기" }));
	const alert = await screen.findByRole("alert");
	await new Promise((resolve) => setTimeout(resolve, 300));
	return alert;
}
