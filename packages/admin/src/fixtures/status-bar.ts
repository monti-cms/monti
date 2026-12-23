// 스토리가 함께 쓰는 하단 상태 줄 조작. 화면 코드는 이 파일을 가져오지 않는다.

import { screen, userEvent, waitFor, within } from "storybook/test";

/** 상태 줄 단추(`확인할 일`이나 플러그인 단추)의 팝업. 닫혀 있으면 단추를 눌러 연다. */
export async function openStatusPopup(label: string): Promise<HTMLElement> {
	const open = screen.queryByRole("region", { name: label });
	if (open) return open;
	const trigger = await waitFor(() => {
		const bar = document.querySelector<HTMLElement>('[data-slot="status-bar"]');
		if (!bar) throw new Error("상태 줄이 없다");
		return within(bar).getByRole("button", { name: new RegExp(`^${label}`) });
	});
	await userEvent.click(trigger);
	return screen.findByRole("region", { name: label });
}
