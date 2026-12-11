// @vitest-environment happy-dom
import { act, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Renew } from "../icons.ts";
import { markup, mount } from "../test/dom.ts";
import { Field } from "./field.tsx";
import { IconButton } from "./icon-button.tsx";
import { Input, SecretInput } from "./input.tsx";
import { SearchBox } from "./search-box.tsx";
import { Select } from "./select.tsx";

let cleanup: (() => void) | undefined;
afterEach(() => {
	cleanup?.();
	cleanup = undefined;
});

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));

describe("Field", () => {
	it("라벨이 Base UI Field로 칸에 이어지고, 오류는 aria-invalid · role=alert로 같은 줄에 선다", async () => {
		const view = mount(
			<Field label="주소" description="영문자로 시작합니다." error="이미 쓰는 주소입니다.">
				<Input defaultValue="spring" />
			</Field>,
		);
		cleanup = view.unmount;
		await settle();
		const input = view.container.querySelector("input") as HTMLInputElement;
		const label = view.container.querySelector("label") as HTMLLabelElement;
		expect(label.htmlFor).toBe(input.id);
		expect(input.getAttribute("aria-invalid")).toBe("true");
		const alert = view.container.querySelector("[role=alert]");
		expect(alert?.textContent).toBe("이미 쓰는 주소입니다.");
		// 설명은 오류가 있는 동안 같은 자리를 오류에게 내준다.
		expect(view.container.textContent).not.toContain("영문자로 시작합니다.");
	});

	it("error={null}이면 오류 줄의 자리를 쉴 때도 지킨다", () => {
		const html = markup(
			<Field label="이름" error={null}>
				<Input />
			</Field>,
		);
		expect(html).toContain("mt-form-field-note");
		expect(
			markup(
				<Field label="이름">
					<Input />
				</Field>,
			),
		).not.toContain("mt-form-field-note");
	});
});

describe("Input", () => {
	it("끝 컨트롤의 IconButton은 칸보다 한 단계 작다(md 칸 → xs, lg 칸 → sm)", () => {
		const action = (
			<IconButton label="다시 만들기">
				<Renew />
			</IconButton>
		);
		expect(markup(<Input action={action} />)).toMatch(/aria-label="다시 만들기"[^>]*data-size="xs"/);
		expect(markup(<Input size="lg" action={action} />)).toMatch(/aria-label="다시 만들기"[^>]*data-size="sm"/);
	});
});

describe("SecretInput", () => {
	it("눈 버튼이 값을 보이고 가리며, 이름은 props에서 온다", async () => {
		const view = mount(<SecretInput defaultValue="sk-1" showLabel="키 보기" hideLabel="키 가리기" />);
		cleanup = view.unmount;
		const input = view.container.querySelector("input") as HTMLInputElement;
		const eye = view.container.querySelector("button") as HTMLButtonElement;
		expect(input.type).toBe("password");
		expect(eye.getAttribute("aria-label")).toBe("키 보기");
		await act(async () => eye.click());
		expect(input.type).toBe("text");
		expect(eye.getAttribute("aria-label")).toBe("키 가리기");
	});
});

describe("SearchBox", () => {
	it("×는 글을 지우고 칸에 포커스를 돌려주며, 글이 없으면 숨는다", async () => {
		function Box() {
			const [value, setValue] = useState("봄");
			return <SearchBox value={value} onValueChange={setValue} label="글 찾기" clearLabel="검색어 지우기" />;
		}
		const view = mount(<Box />);
		cleanup = view.unmount;
		const clear = view.container.querySelector("button") as HTMLButtonElement;
		expect(clear.getAttribute("aria-label")).toBe("검색어 지우기");
		await act(async () => clear.click());
		const input = view.container.querySelector("input") as HTMLInputElement;
		expect(input.value).toBe("");
		expect(document.activeElement).toBe(input);
		expect(clear.hidden).toBe(true);
	});
});

describe("Select", () => {
	it("닫힌 칸은 items의 말로 지금 값을 보인다", async () => {
		const view = mount(
			<Select
				label="주제"
				items={[
					{ value: "guide", label: "안내" },
					{ value: "notice", label: "공지" },
				]}
				defaultValue="notice"
			/>,
		);
		cleanup = view.unmount;
		await settle();
		expect(view.container.querySelector(".mt-select-value")?.textContent).toBe("공지");
		expect(view.container.querySelector(".mt-select")?.getAttribute("aria-label")).toBe("주제");
	});
});
