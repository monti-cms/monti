/// <reference types="@vitest/browser-playwright" />
import { createComponents } from "@monti-cms/blocks/react";
import mermaid from "mermaid";
import { expect, onTestFinished, test, vi } from "vitest";
import { cdp, page, userEvent } from "vitest/browser";
import { block, code, codeAs, effect, holding, paragraph, text } from "../__test__/docs";
import { allowClipboard, mountDoc, pasted } from "./__test__/blog";
import { english } from "./__test__/locale";

const localized = createComponents({ labels: english });
const viewport = () => page.viewport(1280, 900);
const byButton = (name: string) => page.getByRole("button", { name, exact: true });

test("BLK-LBL-2 복사·접기·파일 트리·코드 연결·Mermaid의 동적 문구가 지정한 언어로 표시된다", async () => {
	await viewport();
	const { find, unmount } = await mountDoc(
		[
			codeAs("folded", {}, text("visible "), text("hidden", { type: "codeFold" })),
			holding("codeExplorer", {}, code("const x=1", "src/a.ts")),
		],
		localized,
	);
	await allowClipboard();
	const copy = find('[aria-label="Copy code"]')[0] as HTMLElement;
	await userEvent.click(copy);
	await vi.waitUntil(() => find('[role="status"]')[0]?.textContent === english.copied);
	const copied = await pasted();
	const failure = vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("denied"));
	await userEvent.click(copy);
	await vi.waitUntil(() => find('[role="status"]')[0]?.textContent === english.copyFailed);
	const failedLabel = find('[role="status"]')[0]?.textContent;
	failure.mockRestore();
	await byButton("Expand folded text").click();
	await byButton("Collapse text").click();
	await byButton("Hide file tree").click();
	const hiddenTree = find('[role="tree"]')[0]?.checkVisibility();
	await byButton("Show file tree").click();
	// BLK-LBL-2.1
	expect([
		copied,
		copy.title,
		failedLabel,
		find('[aria-label="Expand folded text"]')[0]?.title,
		find('[aria-label="Hide file tree"]')[0]?.title,
		hiddenTree,
		find('[role="tree"]')[0]?.checkVisibility(),
	]).toEqual([
		"visible hidden",
		english.copy,
		english.copyFailed,
		english.expandFold,
		english.collapseFileTree,
		false,
		true,
	]);
	unmount();

	const ref = paragraph(text("Reference", { type: "codeRef", block: "target", anchor: "line" }));
	const target = codeAs("target", { lines: [effect("anchor", 0, 1, { id: "line" })] }, text("target()"));
	const spacer = Array.from({ length: 60 }, () => paragraph(text("Spacer")));
	const touch = (enabled: boolean) =>
		cdp().send("Emulation.setTouchEmulationEnabled", { enabled, ...(enabled ? { maxTouchPoints: 1 } : {}) });
	onTestFinished(() => touch(false).then(() => window.scrollTo(0, 0)));
	await mountDoc([ref, ...spacer, target], localized);
	const trigger = byButton("Reference");
	await trigger.hover();
	const popover = page.getByRole("region", { name: "Linked code" });
	await vi.waitUntil(() => popover.query());
	await byButton("View full code").click();
	await vi.waitUntil(() => byButton("Return to reading").query());
	const jumped = window.scrollY > 0;
	await byButton("Return to reading").click();
	await vi.waitUntil(() => window.scrollY === 0);
	await touch(true);
	await trigger.click();
	const sheet = page.getByRole("dialog", { name: "Linked code" });
	await vi.waitUntil(() => sheet.query());
	const sheetOpen = sheet.element().querySelector("code")?.textContent;
	await byButton("Close").click();
	await vi.waitUntil(() => !sheet.query());
	// BLK-LBL-2.2
	expect([jumped, window.scrollY, sheetOpen, sheet.query()]).toEqual([true, 0, "target()\n", null]);

	const render = vi.spyOn(mermaid, "render");
	render.mockImplementation(async (_id, source) => {
		if (source === "bad") throw { line: 7, shortMessage: "Third-party reason" };
		throw new Error("raw error");
	});
	onTestFinished(() => render.mockRestore());
	const diagrams = await mountDoc(
		["bad", "failed", "x".repeat(50_001)].map((source) => block("mermaid", { source })),
		localized,
	);
	await vi.waitUntil(() => diagrams.find('[role="alert"]').length === 3);
	// BLK-LBL-2.3
	expect(diagrams.find('[role="alert"]').map((each) => each.textContent)).toEqual([
		"Line 7: Third-party reason",
		english.mermaidFailed,
		english.mermaidTooLong,
	]);
});
