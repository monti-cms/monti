import { screen, userEvent, waitFor, within } from "storybook/test";
import { renderedInput, sendGesture } from "../../../ui/.storybook/gesture-client.ts";

// 여러 화면의 스토리가 `play`에서 함께 쓰는 손동작과, 설정 > 컬렉션의 필드 목록을 읽는 방법.

export type Canvas = ReturnType<typeof within>;

/** `check`가 참이 될 때까지 기다린다. */
export const until = (check: () => boolean, what: string) =>
	waitFor(() => {
		if (!check()) throw new Error(`기다리던 일이 일어나지 않았다: ${what}`);
	});

/** 화면 머리 오른쪽(되돌리기 · 저장). */
export const headerActions = (canvas: Canvas) =>
	within(canvas.getByRole("banner").querySelector('[data-slot="page-header-actions"]') as HTMLElement);

/** 화면 머리에 `되돌리기`와 `저장`이 눌리지 않게 서 있고 자물쇠는 없는지. */
export const isHeaderLocked = (canvas: Canvas) => {
	const header = headerActions(canvas);
	const buttons = header.getAllByRole("button");
	return (
		buttons.map((button) => button.textContent).join() === "되돌리기,저장" &&
		buttons.every((button) => button.matches(":disabled") && button.checkVisibility()) &&
		header.queryByRole("img") === null
	);
};
/** 운영 서버에서 고칠 수 없는 구역의 이름 옆에 서는 자물쇠. 글자는 없고 이름만 `읽기 전용`이다. */
export const READ_ONLY = { name: "읽기 전용" };
/** 구역 제목 `name` 옆에 이유를 품은 자물쇠가 서고 `읽기 전용` 글자는 보이지 않는지. */
export const hasReadOnlyLock = (canvas: Canvas, name: string) => {
	const lock = within(canvas.getByRole("heading", { name: `${name} 읽기 전용` })).getByRole("img", READ_ONLY);
	return (
		lock.checkVisibility() &&
		lock.getAttribute("aria-description") === "개발 서버에서만 수정할 수 있어요." &&
		canvas.queryByText("읽기 전용") === null
	);
};

/** 자물쇠 `lock`이 `label` 글자의 바로 오른쪽(6px)에, 세로 가운데를 맞춰 서 있는지. */
export const isLockBeside = (lock: HTMLElement, label: HTMLElement) => {
	const [icon, name] = [lock.getBoundingClientRect(), label.getBoundingClientRect()];
	const middleOf = (box: DOMRect) => (box.top + box.bottom) / 2;
	return Math.abs(icon.left - name.right - 6) < 0.5 && Math.abs(middleOf(icon) - middleOf(name)) <= 1;
};

/** 필드 목록에서 이름으로 찾은 줄의 버튼. */
export const findRow = (canvas: Canvas, name: string) =>
	canvas.findByRole("button", { name: new RegExp(`^${name}, `) });
export const queryRow = (canvas: Canvas, name: string) =>
	canvas.queryByRole("button", { name: new RegExp(`^${name}, `) });

/** 보이는 필드 줄의 이름 · 종류 · 필수를 위에서부터 읽는다. */
export const rowLabels = (canvas: Canvas) =>
	canvas.queryAllByRole("button", { name: /^[^,]+, / }).map((row: HTMLElement) => row.getAttribute("aria-label"));

/** 펼쳐진 조건부 필드의 분기 제목들. */
export const branchNames = (canvas: Canvas) =>
	canvas
		.queryAllByRole("heading", { name: /일 때$/ })
		.map((heading: HTMLElement) => heading.getAttribute("aria-label"));

/** 필드를 눌러 오른쪽 패널을 연다. */
export async function openField(canvas: Canvas, name: string) {
	await userEvent.click(await findRow(canvas, name));
	return findPanel(canvas, name);
}

export const findPanel = async (canvas: Canvas, name: string) => within(await canvas.findByRole("region", { name }));

export async function fill(scope: Canvas, name: string, value: string) {
	const input = await scope.findByRole("textbox", { name });
	await userEvent.clear(input);
	await userEvent.type(input, value);
	return input;
}

export async function press(scope: Canvas, name: string) {
	await userEvent.click(await scope.findByRole("button", { name }));
}

/** 열리는 중인 메뉴는 잠깐 포인터를 받지 않는다. 받을 때까지 다시 누른다. */
const clickWhenOpen = (role: "menuitem" | "option", name: string) =>
	waitFor(() => userEvent.click(screen.getByRole(role, { name })));

export async function chooseMenu(scope: Canvas, name: string, item: string) {
	await press(scope, `${name} 더 보기`);
	await clickWhenOpen("menuitem", item);
}

/** 선택 칸을 열어 하나를 고르고, 골라 볼 수 있던 이름들을 돌려준다. */
export async function chooseOption(scope: Canvas, name: string, option: string) {
	await userEvent.click(await scope.findByRole("combobox", { name }));
	await screen.findByRole("option", { name: option });
	const names = screen.getAllByRole("option").map((item) => item.textContent);
	await clickWhenOpen("option", option);
	return names;
}

/** 화면 머리의 `저장`. 사이트 · 언어 · 컬렉션에서 고친 것을 한 번에 저장한다. */
export const saveAll = (canvas: Canvas) => press(headerActions(canvas), "저장");
/** 화면 머리의 `되돌리기`. */
export const revertAll = (canvas: Canvas) => press(headerActions(canvas), "되돌리기");

/** 설정의 `name` 탭으로 옮긴다. */
export const openTab = async (canvas: Canvas, name: string) =>
	userEvent.click(await canvas.findByRole("tab", { name }));

export const findDialog = async () => within(await screen.findByRole("alertdialog"));

/** 저장을 묻는 창의 영향 한 줄을 `[이름, 작업]`으로 읽는다. */
export const impactOf = (item: HTMLElement): [string, string] => [
	item.querySelector('[data-slot="impact-item-name"]')?.textContent?.trim().replace(/\s+/g, " ") ?? "",
	item.querySelector('[data-slot="impact-item-tag"]')?.textContent?.trim() ?? "",
];

/** 확인 창에서 `name`을 누르고 창이 닫힐 때까지 기다린다. */
export async function answerDialog(name: string) {
	await press(await findDialog(), name);
}

/** `저장`을 눌렀다가 확인 창에서 취소하고 `되돌리기`를 누른다. */
export async function cancelSaveAndRevert(canvas: Canvas) {
	await saveAll(canvas);
	await answerDialog("취소");
	await until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");
	await revertAll(canvas);
}

/** `언어 추가` 창을 연다. */
export async function openLanguageAdd(canvas: Canvas) {
	await press(canvas, "언어 추가");
	return within(await screen.findByRole("dialog"));
}

/** `언어 추가`에서 `query`로 찾아 `option`을 고른다. */
export async function pickLanguage(canvas: Canvas, query: string, option: string) {
	const popover = await openLanguageAdd(canvas);
	await userEvent.type(popover.getByRole("searchbox"), query);
	await press(popover, option);
}

/** 컬렉션의 아이콘 칸을 여는 버튼. */
export const findIconButton = (canvas: Canvas) => canvas.findByRole("button", { name: /^아이콘 / });

/** 컬렉션의 아이콘 칸을 열고 `query`로 찾아 `name`을 고른다. */
export async function pickIcon(canvas: Canvas, name: string, query = "") {
	await userEvent.click(await findIconButton(canvas));
	const popup = within(await screen.findByRole("dialog", { name: "아이콘" }));
	if (query) await userEvent.type(popup.getByRole("searchbox"), query);
	await waitFor(() => userEvent.click(popup.getByRole("button", { name })));
}

/** 실제 퇴장 중 보이는 제목·설명·본문·단추의 변화만 기록한다. */
export async function observeDialogExit(dialog: HTMLElement, close: () => Promise<unknown>, includeBody = false) {
	const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
	const emulated = import.meta.env.MODE === "test" && reduced;
	if (emulated) await sendGesture({ kind: "reducedMotion", value: "no-preference" });
	const normal = !matchMedia("(prefers-reduced-motion: reduce)").matches;
	if (emulated && !normal) throw new Error("실제 일반 모션 환경이 아니다");
	const prefix = dialog.getAttribute("data-slot") === "alert-dialog-content" ? "alert-dialog" : "dialog";
	const parts = ["title", "description", ...(includeBody ? ["body"] : []), "footer"];
	const read = () =>
		parts.map((part) => dialog.querySelector(`[data-slot="${prefix}-${part}"]`)?.textContent?.trim() ?? "");
	let previous = read();
	let frames = 0;
	let frame = 0;
	const changed: { before: string[]; after: string[] }[] = [];
	const sample = () => {
		if (!dialog.isConnected) return;
		if (dialog.hasAttribute("data-open")) {
			previous = read();
			return;
		}
		if (
			!dialog.hasAttribute("data-closed") ||
			!dialog.checkVisibility() ||
			Number(getComputedStyle(dialog).opacity) <= 0.05
		)
			return;
		frames++;
		const current = read();
		if (JSON.stringify(current) !== JSON.stringify(previous)) changed.push({ before: previous, after: current });
	};
	const observer = new MutationObserver(sample);
	const tick = () => {
		sample();
		frame = requestAnimationFrame(tick);
	};
	try {
		await renderedInput();
		await until(() => dialog.getAnimations().every((animation) => animation.playState === "finished"), "창 열림");
		observer.observe(dialog, { attributes: true, childList: true, characterData: true, subtree: true });
		tick();
		await close();
		await until(() => !dialog.isConnected, "창 닫힘");
		return { observed: !normal || frames > 0, changed, removed: !dialog.isConnected };
	} finally {
		observer.disconnect();
		cancelAnimationFrame(frame);
		if (emulated) await sendGesture({ kind: "reducedMotion", value: "reduce" });
	}
}

export const stableDialogExit = { observed: true, changed: [], removed: true };
