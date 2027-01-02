import { type UserEventObject, waitFor, within } from "storybook/test";

import { controlShown, tap } from "./pointer-gesture.ts";

// 고르기 스토리의 도우미.

/** Shift를 누른 채 한 번 누른다. 누른 뒤에는 바로 뗀다. */
export async function shiftClick(user: UserEventObject, target: Element) {
	await user.keyboard("{Shift>}");
	await user.click(target);
	await user.keyboard("{/Shift}");
}

/** `act`가 `root` 안에서 고친 것 가운데 `own` 안의 것이 있었는지(`inside`)와, `own` 밖에서 고친 것들. */
export async function mutatedOutside(root: HTMLElement, own: HTMLElement, act: () => Promise<void>) {
	// 앞서 누른 체크 표시가 나타나는 움직임이 끝난 뒤부터 본다.
	await waitFor(() => {
		if (root.querySelector("[data-starting-style]")) throw new Error("앞의 움직임이 아직 끝나지 않았다");
	});
	const records: MutationRecord[] = [];
	const observer = new MutationObserver((list) => records.push(...list));
	observer.observe(root, { subtree: true, attributes: true, childList: true, characterData: true });
	await act();
	await new Promise((resolve) => setTimeout(resolve, 300));
	records.push(...observer.takeRecords());
	observer.disconnect();
	const outside = records.filter(({ target }) => !own.contains(target));
	return {
		inside: records.length > outside.length,
		outside: outside.map(({ target, type, attributeName }) => {
			const label = target instanceof Element ? target.outerHTML.slice(0, 80) : target.textContent;
			return `${type} ${attributeName ?? ""} ${label}`;
		}),
	};
}

/** 실제 터치로 폴더와 항목 타일의 공통 동작을 확인한다. */
export async function touchTileActions(canvas: ReturnType<typeof within>, folder: string, item: string) {
	const choices = await Promise.all(
		[folder, item].map((name) => canvas.findByRole("checkbox", { name: `${name} 고르기` })),
	);
	const menu = (choice: HTMLElement) =>
		within(choice.closest("article") as HTMLElement).getByRole("button", { name: /더보기/ });
	return {
		shown: () => choices.flatMap((choice) => [choice, menu(choice)]).map(controlShown),
		select: async () => {
			for (const choice of choices) await tap(choice);
		},
		selection: () => ({
			picked: choices.map((choice) => choice.getAttribute("aria-checked")),
			count: canvas.getByText("2개 선택").textContent,
			folder: canvas.queryByRole("link", { name: folder }) !== null,
		}),
		openItemMenu: () => tap(menu(choices[1])),
	};
}
