import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import type { UploadTransport } from "../../../shared/api/upload-transport.ts";
import {
	bodyScene,
	chooseInMenu,
	clip,
	EditorHarness,
	findBody,
	isSaved,
	menuClosed,
	openBlockMenu,
	press,
	putCaret,
	saveBody,
	uploadFile,
} from "./story-harness.tsx";

// 본문 직접 업로드(docs/acceptance/admin/pages/editor/blocks.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Upload",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

/** 40%를 알린 뒤 `finish`를 부를 때까지 기다리는 전송기. 취소 신호를 받아도 스스로 멈추지 않는다. */
function heldTransport() {
	const held: ((failed: boolean) => void)[] = [];
	const transport: UploadTransport = (_ticket, _file, onProgress) =>
		new Promise((resolve, reject) => {
			onProgress?.(40);
			held.push((failed) => (failed ? reject(new Error("연결이 끊겼다")) : resolve()));
		});
	return {
		transport,
		/** 지금 보내는 파일을 끝낸다. `at`을 주면 그 차례(0부터)에 보낸 파일을 끝낸다. */
		finish: ({ failed = false, at = -1 } = {}) => held.at(at)?.(failed),
	};
}

function carrying(name: string, type: string): DataTransfer {
	const data = new DataTransfer();
	data.items.add(uploadFile(name, type));
	return data;
}

/** 본문에 파일을 붙여넣는다. */
function pasteFile(body: HTMLElement, name: string, type: string) {
	clip(body, "paste", carrying(name, type));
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

const moving = heldTransport();
const changing = bodyScene([paragraph("p-1", "첫 문단"), paragraph("p-2", "둘째 문단")], [], {
	uploadTransport: moving.transport,
});

export const KeepPlaceWhileEditing: Story = {
	name: "회귀: 올리는 동안 곁의 블록을 바꾸거나 모두 지워도 올린 파일이 본문에 들어간다",
	render: changing.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		/** 첫 블록 끝에 파일을 붙여넣고, 40%까지 올라간 사이에 본문을 고친 뒤 다 올린다. */
		const uploadDuring = async (change: () => Promise<void>) => {
			await putCaret(body.firstElementChild);
			pasteFile(body, "spec.pdf", "application/pdf");
			await within(body).findByText("올리는 중 40%");
			await change();
			moving.finish();
			await waitFor(() => {
				if (!body.querySelector("[data-monti-file]")) throw new Error("파일이 아직 없다");
			});
		};
		await uploadDuring(async () => {
			await openBlockMenu(within(body).getByText("둘째 문단"));
			await userEvent.click(screen.getByRole("menuitem", { name: "전환" }));
			await userEvent.click(await screen.findByRole("menuitemradio", { name: "제목 2" }));
			await menuClosed();
			await openBlockMenu(within(body).getByText("첫 문단"));
			await chooseInMenu("지우기");
		});
		const converted = await saveBody(canvasElement, changing);
		expect(converted.map((block) => block.type)).toEqual(["file", "paragraph", "heading"]);
		await uploadDuring(async () => {
			await userEvent.click(within(body).getByText("둘째 문단"));
			await userEvent.keyboard("{Control>}a{/Control}{Meta>}a{/Meta}{Backspace}");
			await waitFor(() => {
				if (body.querySelector("h2, [data-monti-file]")) throw new Error("아직 다 지워지지 않았다");
			});
		});
		const cleared = await saveBody(canvasElement, changing);
		expect(cleared.map((block) => block.type)).toEqual(["paragraph", "file", "paragraph"]);
	},
};

const joining = heldTransport();
const joined = bodyScene([paragraph("p-1", "첫 문단"), paragraph("p-2", "둘째 문단")], [], {
	uploadTransport: joining.transport,
});

export const JoinAcrossUpload: Story = {
	name: "회귀: 올리는 동안 앞뒤 문단을 합쳐도 글이 갈라지지 않고 파일은 그 아래에 놓인다",
	render: joined.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(within(body).getByText("첫 문단"));
		pasteFile(body, "spec.pdf", "application/pdf");
		await within(body).findByText("올리는 중 40%");
		await putCaret(within(body).getByText("둘째 문단"), "start");
		await userEvent.keyboard("{Backspace}");
		await within(body).findByText("첫 문단둘째 문단");
		joining.finish();
		await waitFor(() => {
			if (!body.querySelector("[data-monti-file]")) throw new Error("파일이 아직 없다");
		});
		const blocks = await saveBody(canvasElement, joined);
		expect(blocks.map((block) => [block.type, block.content?.[0]])).toEqual([
			["paragraph", { type: "text", text: "첫 문단둘째 문단" }],
			["file", undefined],
			["paragraph", undefined],
		]);
	},
};

const hung = heldTransport();
const stopping = bodyScene([paragraph("p-1", "첫 문단")], [], { uploadTransport: hung.transport });

export const CancelUpload: Story = {
	name: "ADM-BLK-35 본문에 올리는 파일을 전송 중에 취소하면 글과 미디어에 남지 않는다",
	render: stopping.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		pasteFile(body, "stuck.png", "image/png");
		pasteFile(body, "spec.pdf", "application/pdf");
		const bar = await within(body).findByRole("progressbar", { name: "올리는 중" });
		await waitFor(() => {
			if (bar.ariaValueNow !== "40") throw new Error("이미지를 아직 보내지 않는다");
			if (!within(body).queryByText("올리는 중 0%")) throw new Error("다음 파일이 차례를 기다리지 않는다");
		});
		const card = bar.closest<HTMLElement>(".ma-upload");
		if (!card) throw new Error("올리는 이미지의 카드가 없다");
		await userEvent.click(within(card).getByRole("button", { name: "올리기 취소" }));
		await waitFor(() => {
			// ADM-BLK-35.1
			expect([body.contains(card), within(body).queryByRole("progressbar", { name: "올리는 중" })]).toEqual([
				false,
				null,
			]);
		});
		// 취소한 이미지의 전송이 끝나지 않아도 다음 파일이 나간다.
		await within(body).findByText("올리는 중 40%");
		// 멈추지 못한 전송이 뒤늦게 성공해도 등록하지 않는지 본다.
		hung.finish({ at: 0 });
		hung.finish();
		await waitFor(() => {
			if (!body.querySelector("[data-monti-file]")) throw new Error("기다리던 파일이 아직 올라가지 않았다");
		});
		const blocks = await saveBody(canvasElement, stopping);
		// ADM-BLK-35.2
		expect(stopping.calls<{ filename: string }>("media.create").map((input) => input.filename)).toEqual(["spec.pdf"]);
		// ADM-BLK-35.3
		expect([blocks.map((block) => block.type), typeof blockOf(blocks, "file")?.attrs?.mediaId]).toEqual([
			["paragraph", "file", "paragraph"],
			"string",
		]);
	},
};

const broken = heldTransport();
const removing = bodyScene([paragraph("p-1", "첫 문단")], [], { uploadTransport: broken.transport });

export const RemoveFailedUpload: Story = {
	name: "회귀: 올리지 못한 파일은 본문에서 뺄 수 있다",
	render: removing.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		pasteFile(body, "spec.pdf", "application/pdf");
		await within(body).findByText("올리는 중 40%");
		broken.finish({ failed: true });
		await press("올리지 못한 파일 빼기");
		await waitFor(() => {
			expect([body.querySelector(".ma-upload"), document.activeElement]).toEqual([null, body]);
		});
		expect([removing.calls("media.create"), isSaved(canvasElement)]).toEqual([[], true]);
	},
};

const guarded = heldTransport();
const leaving = bodyScene([paragraph("p-1", "첫 문단")], [], { uploadTransport: guarded.transport });

export const HoldWhileUploading: Story = {
	name: "회귀: 올리는 중에는 발행을 막고 나가기 전에 묻는다",
	render: leaving.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		pasteFile(body, "slow.png", "image/png");
		await within(body).findByRole("progressbar", { name: "올리는 중" });
		await press("발행하기");
		await screen.findByText("파일을 다 올린 뒤에 할 수 있어요");
		await press("글 목록");
		const asked = await screen.findByText("올리는 중인 파일이 글에 들어가지 않아요.");
		expect([asked.isConnected, leaving.calls("entries.publish")]).toEqual([true, []]);
		await press("취소");
		guarded.finish();
		await waitFor(() => {
			if (!body.querySelector("[data-monti-image] img")) throw new Error("이미지가 아직 올라가지 않았다");
		});
		await press("발행하기");
		await waitFor(() => {
			expect(leaving.calls("entries.publish").length).toBe(1);
		});
		const saved = leaving.calls<{ body?: { blocks: Block[] } }>("entries.update").at(-1);
		expect(saved?.body?.blocks.map((block) => block.type)).toEqual(["paragraph", "image", "paragraph"]);
	},
};
