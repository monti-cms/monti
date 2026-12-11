// @vitest-environment happy-dom
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "../primitives/button.tsx";
import { Input } from "../primitives/input.tsx";
import { mount } from "../test/dom.ts";
import { AlertDialog, Dialog, DialogFormFooter, Sheet } from "./overlay.tsx";

let cleanup: (() => void) | undefined;
afterEach(() => {
	cleanup?.();
	cleanup = undefined;
});
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
const pressEscape = () =>
	act(async () => {
		(document.activeElement ?? document.body).dispatchEvent(
			new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
		);
	});

describe("Dialog", () => {
	it("열리면 첫 글 입력 칸이 포커스를 받고, 폼을 보내면 onSubmit이 불린다", async () => {
		const onSubmit = vi.fn();
		const view = mount(
			<Dialog defaultOpen title="언어 직접 입력" onSubmit={onSubmit} footer={<DialogFormFooter submitLabel="추가" />}>
				<Input aria-label="언어 코드" />
			</Dialog>,
		);
		cleanup = view.unmount;
		await settle();
		const input = document.querySelector<HTMLInputElement>("input[aria-label='언어 코드']");
		expect(document.activeElement).toBe(input);
		await act(async () => document.querySelector<HTMLButtonElement>("button[type=submit]")?.click());
		expect(onSubmit).toHaveBeenCalledOnce();
	});

	it("일하며 잠긴 창은 Esc로 닫히지 않고 취소가 꺼진다. 잠금이 풀리면 Esc로 닫힌다", async () => {
		function Busy() {
			const [busy, setBusy] = useState(true);
			const [open, setOpen] = useState(true);
			return (
				<>
					<Button onClick={() => setBusy(false)}>풀기</Button>
					<span data-open={open} />
					<Dialog
						open={open}
						onOpenChange={setOpen}
						title="키 넣기"
						footer={<DialogFormFooter submitLabel="저장" busy={busy} busyLabel="확인 중…" lockWhileBusy />}
					/>
				</>
			);
		}
		const view = mount(<Busy />);
		cleanup = view.unmount;
		await settle();
		const cancel = [...document.querySelectorAll<HTMLButtonElement>(".mt-dialog button")].find(
			(button) => button.textContent === "Cancel",
		);
		expect(cancel?.disabled).toBe(true);
		expect(document.querySelector("button[type=submit]")?.textContent).toContain("확인 중…");
		await pressEscape();
		await settle();
		expect(view.container.querySelector("[data-open]")?.getAttribute("data-open")).toBe("true");
		await act(async () => view.container.querySelector<HTMLButtonElement>("button")?.click());
		await settle();
		document.querySelector<HTMLElement>(".mt-dialog")?.focus();
		await pressEscape();
		await settle();
		expect(view.container.querySelector("[data-open]")?.getAttribute("data-open")).toBe("false");
	});
});

describe("AlertDialog", () => {
	it("취소를 누르면 닫히고, 하는 답은 화면이 쥔 동작을 부른다", async () => {
		const onOpenChange = vi.fn();
		const onAction = vi.fn();
		const view = mount(
			<AlertDialog
				defaultOpen
				onOpenChange={onOpenChange}
				title="영구 삭제할까요?"
				cancelLabel="취소"
				actions={
					<Button variant="danger" onClick={onAction}>
						영구 삭제
					</Button>
				}
			/>,
		);
		cleanup = view.unmount;
		await settle();
		expect(document.querySelector("[role=alertdialog]")).not.toBeNull();
		const buttons = [...document.querySelectorAll<HTMLButtonElement>(".mt-dialog-footer button")];
		await act(async () => buttons.find((button) => button.textContent === "영구 삭제")?.click());
		expect(onAction).toHaveBeenCalledOnce();
		await act(async () => buttons.find((button) => button.textContent === "취소")?.click());
		expect(onOpenChange).toHaveBeenLastCalledWith(false);
	});
});

describe("Sheet", () => {
	it("머리의 ×로 닫히고, closable={false}이면 ×가 없다", async () => {
		const onOpenChange = vi.fn();
		const view = mount(
			<>
				<Sheet defaultOpen title="필드 추가" of="노트" onOpenChange={onOpenChange}>
					<Input aria-label="식별자" />
				</Sheet>
			</>,
		);
		cleanup = view.unmount;
		await settle();
		expect(document.querySelector(".mt-sheet-title")?.textContent).toContain("노트");
		await act(async () =>
			document.querySelector<HTMLButtonElement>(".mt-sheet-head button[aria-label=Close]")?.click(),
		);
		expect(onOpenChange).toHaveBeenLastCalledWith(false);
		view.unmount();
		const locked = mount(
			<Sheet defaultOpen closable={false} title="저장 중">
				<p>잠시만요</p>
			</Sheet>,
		);
		cleanup = locked.unmount;
		await settle();
		expect(document.querySelector(".mt-sheet-head button")).toBeNull();
	});
});
