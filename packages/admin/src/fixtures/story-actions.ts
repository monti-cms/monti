import { screen, userEvent, waitFor, within } from "storybook/test";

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

/** 화면 머리에 `되돌리기`와 `저장`이 눌리지 않게 서 있고 배지는 없는지. */
export const isHeaderLocked = (canvas: Canvas) => {
	const header = headerActions(canvas);
	const buttons = header.getAllByRole("button");
	return (
		buttons.map((button) => button.textContent).join() === "되돌리기,저장" &&
		buttons.every((button) => button.matches(":disabled") && button.checkVisibility()) &&
		header.queryByText("읽기 전용") === null
	);
};
/** 구역 제목 `name` 바로 옆에 `읽기 전용` 배지가 서 있는지. */
export const hasReadOnlyBadge = (canvas: Canvas, name: string) =>
	within(canvas.getByRole("heading", { name: `${name} 읽기 전용` }))
		.getByText("읽기 전용")
		.checkVisibility();

/** 글자가 앉은 줄(baseline)의 위치. */
function baselineOf(element: HTMLElement) {
	const probe = document.createElement("span");
	probe.style.display = "inline-block";
	element.append(probe);
	const { bottom } = probe.getBoundingClientRect();
	probe.remove();
	return bottom;
}
/** `scope` 안에서 `읽기 전용` 배지가 `label`의 오른쪽에, 같은 글자 줄에 서 있는지. */
export const isBadgeBeside = (scope: HTMLElement, label: string) => {
	const [name, badge] = [within(scope).getByText(label), within(scope).getByText("읽기 전용")];
	const isAfter = badge.getBoundingClientRect().left > name.getBoundingClientRect().right;
	return isAfter && Math.abs(baselineOf(badge) - baselineOf(name)) < 0.5;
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
