// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Settings } from "../icons.ts";
import { markup, mount } from "../test/dom.ts";
import { Button } from "./button.tsx";
import { Icon } from "./icon.tsx";
import { IconButton, IconButtonContext } from "./icon-button.tsx";
import { UiLabelsProvider } from "./labels.tsx";
import { MenuItem } from "./menu.tsx";
import { SplitButton } from "./split-button.tsx";
import { TextButton } from "./text-button.tsx";

let cleanup: (() => void) | undefined;
afterEach(() => {
	cleanup?.();
	cleanup = undefined;
});

const press = (element: Element) => act(() => (element as HTMLElement).click());

describe("Button", () => {
	it("일하는 동안 disabled 속성이 아니라 aria-disabled · aria-busy라서 포커스가 남는다", () => {
		const html = markup(<Button loading>저장 중</Button>);
		expect(html).toContain('aria-disabled="true"');
		expect(html).toContain('aria-busy="true"');
		expect(html).not.toMatch(/\sdisabled=""/);
	});

	it("일하는 동안 누름이 onClick에 닿지 않고, 포커스를 지킨다", () => {
		const onClick = vi.fn();
		const view = mount(
			<Button loading onClick={onClick}>
				저장 중
			</Button>,
		);
		cleanup = view.unmount;
		const button = view.container.querySelector("button") as HTMLButtonElement;
		button.focus();
		press(button);
		expect(onClick).not.toHaveBeenCalled();
		expect(document.activeElement).toBe(button);
	});

	it("focusableWhenDisabled는 흐리지만 aria-disabled로 Tab에 남고, 그냥 disabled는 disabled 속성이다", () => {
		expect(
			markup(
				<Button disabled focusableWhenDisabled>
					발행됨
				</Button>,
			),
		).toContain('aria-disabled="true"');
		expect(markup(<Button disabled>발행됨</Button>)).toMatch(/\sdisabled=""/);
	});

	it("reserve의 말과 일하는 줄을 숨은 겹으로 깔아 폭을 지키고, 말은 한 번만 글로 읽힌다", () => {
		const view = mount(
			<Button reserve={["발행 중…", "발행됨"]} loading={false}>
				발행하기
			</Button>,
		);
		cleanup = view.unmount;
		const button = view.container.querySelector("button") as HTMLButtonElement;
		const ghosts = [...button.querySelectorAll(".mt-ghost")];
		expect(ghosts.map((ghost) => ghost.getAttribute("aria-hidden"))).toEqual(["true", "true", "true"]);
		expect(ghosts.map((ghost) => ghost.querySelector("[data-label]")?.getAttribute("data-label"))).toEqual([
			"발행하기",
			"발행 중…",
			"발행됨",
		]);
		// 숨은 겹마다 고리 자리가 있어 일을 시작해도 폭이 같다.
		expect(ghosts.every((ghost) => ghost.querySelector(".mt-spinner"))).toBe(true);
		expect(button.textContent).toBe("발행하기");
	});

	it("앞 아이콘이 있으면 일하는 동안 고리가 그 자리에 선다", () => {
		const html = markup(
			<Button icon={<Settings />} loading>
				검색 중
			</Button>,
		);
		expect(html).toMatch(/<span class="mt-icon" data-slot="lead"><span class="mt-spinner"/);
		expect(html).not.toContain("<svg");
	});

	it("className과 style은 타입을 건너뛰어도 버튼에 닿지 않는다", () => {
		const bypass = { className: "x-escape", style: { color: "red" } } as object;
		const html = markup(<Button {...bypass}>저장</Button>);
		expect(html).not.toContain("x-escape");
		expect(html).not.toContain("style=");
	});

	it("href가 있으면 같은 모양의 링크다", () => {
		const html = markup(<Button href="/docs">문서</Button>);
		expect(html).toMatch(/^<a [^>]*href="\/docs"[^>]*class="mt-btn"/);
	});
});

describe("버튼의 일하는 줄", () => {
	// happy-dom에는 배치가 없어, 가운데 서는 것은 한 칸에 겹치는 클래스(mt-layers)를 쓰는지로 본다.
	// 배치 부품 Stack의 mt-stack(세로 flex)을 쓰면 숨은 겹이 아래로 쌓여 보이는 줄이 위로 밀린다.
	const loadingButtons = {
		Button: <Button loading>저장 중</Button>,
		TextButton: <TextButton loading>저장 중</TextButton>,
		SplitButton: (
			<SplitButton loading menuLabel="발행 방법" menu={<MenuItem>오늘 날짜로</MenuItem>}>
				저장 중
			</SplitButton>
		),
	};
	it.each(Object.entries(loadingButtons))("%s는 고리와 말을 숨은 겹과 한 칸(mt-layers)에 겹친다", (_name, node) => {
		const view = mount(node);
		cleanup = view.unmount;
		const layers = view.container.querySelector("button .mt-layers");
		expect(layers?.firstElementChild?.querySelector(".mt-spinner")).not.toBeNull();
		expect(layers?.querySelectorAll(":scope > .mt-ghost").length).toBeGreaterThan(0);
		expect(view.container.querySelector("button .mt-stack")).toBeNull();
	});

	it("버튼 밖의 Icon은 버튼 아이콘 칸(mt-icon)이 아니라 제 클래스(mt-glyph)를 쓴다", () => {
		const html = markup(<Icon icon={Settings} size="sm" />);
		expect(html).toContain('class="mt-glyph"');
		expect(html).not.toContain("mt-icon");
	});
});

describe("TextButton", () => {
	it("일하는 동안 aria-disabled이고 흐리지 않으며, 말이 없으면 UiLabelsProvider의 말을 쓴다", () => {
		const html = markup(
			<UiLabelsProvider labels={{ loading: "불러오는 중" }}>
				<TextButton loading />
			</UiLabelsProvider>,
		);
		expect(html).toContain('aria-disabled="true"');
		expect(html).toContain("불러오는 중");
	});
});

describe("IconButton", () => {
	it("label이 접근성 이름이고, pressed는 aria-pressed다", () => {
		const html = markup(
			<IconButton label="속성" pressed>
				<Settings />
			</IconButton>,
		);
		expect(html).toContain('aria-label="속성"');
		expect(html).toContain('aria-pressed="true"');
	});

	it("담은 것이 IconButtonContext로 크기와 톤을 정하고, 직접 준 prop이 이긴다", () => {
		const html = markup(
			<IconButtonContext value={{ size: "xs", tone: "quiet" }}>
				<IconButton label="보기">
					<Settings />
				</IconButton>
				<IconButton label="닫기" size="sm">
					<Settings />
				</IconButton>
			</IconButtonContext>,
		);
		expect(html).toMatch(/aria-label="보기"[^>]*data-size="xs"[^>]*data-tone="quiet"/);
		expect(html).toMatch(/aria-label="닫기"[^>]*data-size="sm"/);
	});
});
