import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import type { UploadTransport } from "../../../entities/media/api/upload.ts";
import { bodyScene, EditorHarness, findBody, press, putCaret, saveBody, uploadFile } from "./story-harness.tsx";

// 본문 직접 업로드(docs/acceptance/admin/pages/editor/blocks.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Pages/Editor/Upload",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

/** 40%를 알린 뒤 `finish`를 부를 때까지 기다리는 전송기. */
function heldTransport() {
	let settle: ((failed: boolean) => void) | undefined;
	const transport: UploadTransport = (_ticket, _file, onProgress) =>
		new Promise((resolve, reject) => {
			onProgress?.(40);
			settle = (failed) => (failed ? reject(new Error("연결이 끊겼다")) : resolve());
		});
	return {
		transport,
		/** 지금 보내는 파일을 끝낸다. */
		finish: ({ failed = false } = {}) => settle?.(failed),
	};
}

function carrying(name: string, type: string): DataTransfer {
	const data = new DataTransfer();
	data.items.add(uploadFile(name, type));
	return data;
}

/** 본문에 파일을 붙여넣는다. */
function pasteFile(body: HTMLElement, name: string, type: string) {
	const event = new ClipboardEvent("paste", {
		clipboardData: carrying(name, type),
		bubbles: true,
		cancelable: true,
	});
	body.dispatchEvent(event);
}

/** `target`의 줄 끝에 파일을 끌어 놓는다. */
function dropFile(target: Element, name: string, type: string) {
	const { right, top, height } = target.getBoundingClientRect();
	const at = { clientX: right - 4, clientY: top + height / 2, bubbles: true, cancelable: true };
	target.dispatchEvent(new DragEvent("drop", { ...at, dataTransfer: carrying(name, type) }));
}

const paragraph = (id: string, text: string): Block => ({ id, type: "paragraph", content: [{ type: "text", text }] });
const blockOf = (blocks: readonly Block[], type: string) => blocks.find((block) => block.type === type);

const direct = heldTransport();
const uploading = bodyScene([paragraph("p-1", "첫 문단"), paragraph("p-2", "둘째 문단")], [], {
	uploadTransport: direct.transport,
});

export const PasteAndDrop: Story = {
	name: "ADM-BLK-8 본문에 이미지를 붙여넣거나 파일을 끌어 놓으면 피커 없이 그 자리에 올라간다",
	render: uploading.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		pasteFile(body, "paste.png", "image/png");
		const bar = await within(body).findByRole("progressbar", { name: "올리는 중" });
		await waitFor(() => {
			if (bar.ariaValueNow !== "40") throw new Error("아직 진행률이 오지 않았다");
		});
		const dialogs = [screen.queryByRole("dialog")];
		direct.finish();
		await waitFor(() => {
			if (!body.querySelector("[data-monti-image] img")) throw new Error("이미지가 아직 올라가지 않았다");
		});
		dropFile(body.querySelectorAll("p")[1] as Element, "spec.pdf", "application/pdf");
		const progress = await within(body).findByText("올리는 중 40%");
		dialogs.push(screen.queryByRole("dialog"));
		// ADM-BLK-8.1
		expect([dialogs, progress.isConnected]).toEqual([[null, null], true]);
		direct.finish();
		await waitFor(() => {
			if (!body.querySelector("[data-monti-file]")) throw new Error("파일이 아직 올라가지 않았다");
		});
		const blocks = await saveBody(canvasElement, uploading);
		const created = uploading.calls<{ key: string; folder_id: string | null }>("media.create");
		// ADM-BLK-8.2
		expect([
			created.map((input) => input.folder_id),
			blocks.map((block) => block.type),
			new Set([blockOf(blocks, "image")?.attrs?.mediaId, blockOf(blocks, "file")?.attrs?.mediaId, undefined]).size,
		]).toEqual([[null, null], ["paragraph", "image", "paragraph", "file", "paragraph"], 3]);
	},
};

const flaky = heldTransport();
const retrying = bodyScene([paragraph("p-1", "첫 문단")], [], { uploadTransport: flaky.transport });

export const RetryFailedUpload: Story = {
	name: "ADM-BLK-21 본문 직접 업로드 중 저장해도 빈 블록이 저장되지 않고 실패 시 다시 시도로 복구한다",
	render: retrying.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		pasteFile(body, "drop.png", "image/png");
		await within(body).findByRole("progressbar", { name: "올리는 중" });
		await userEvent.type(within(canvasElement).getByRole("textbox", { name: "제목" }), " 고침");
		const during = await saveBody(canvasElement, retrying);
		// ADM-BLK-21.1
		expect(during.map((block) => block.type)).toEqual(["paragraph"]);
		flaky.finish({ failed: true });
		const failed = await within(body).findByText("올리지 못했어요");
		const shown = failed.isConnected;
		await press("다시 시도");
		await within(body).findByRole("progressbar", { name: "올리는 중" });
		flaky.finish();
		await waitFor(() => {
			if (!body.querySelector("[data-monti-image] img")) throw new Error("이미지가 아직 올라가지 않았다");
		});
		const blocks = await saveBody(canvasElement, retrying);
		// ADM-BLK-21.2
		expect([shown, blocks.map((block) => block.type), typeof blockOf(blocks, "image")?.attrs?.mediaId]).toEqual([
			true,
			["paragraph", "image", "paragraph"],
			"string",
		]);
	},
};

const closed = bodyScene([
	{
		id: "p-1",
		type: "paragraph",
		content: [
			{ type: "text", text: "본문" },
			{ type: "footnoteRef", id: "fn-1" },
		],
	},
	{ id: "c-1", type: "codeBlock", content: [{ type: "text", text: "const a = 1" }] },
	{ id: "t-1", type: "table", attrs: { rows: [[[{ type: "text", text: "칸" }]]] } },
	{ id: "fn-1", type: "footnote", content: [{ type: "text", text: "출처" }] },
]);

export const NoUploadInside: Story = {
	name: "ADM-BLK-22 표 셀, 코드 블록, 각주 본문 안에서는 파일 붙여넣기나 끌어넣기를 받지 않는다",
	render: closed.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		for (const place of ["const a = 1", "칸", "출처"].map((text) => within(body).getByText(text))) {
			await putCaret(place);
			pasteFile(body, "inside.png", "image/png");
			dropFile(place, "inside.png", "image/png");
		}
		await new Promise((resolve) => setTimeout(resolve, 100));
		// ADM-BLK-22.1
		expect([
			closed.calls("media.startUpload"),
			body.querySelector("[data-monti-image], .ma-upload"),
			body.textContent?.includes("출처"),
		]).toEqual([[], null, true]);
	},
};
