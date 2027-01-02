import type { Meta, StoryObj } from "@storybook/react-vite";
import type { QueryClient } from "@tanstack/react-query";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Doc, CoreFolder as Folder } from "../../../data/types.ts";
import { allLoaded, collectByScrolling, loadMoreArea, scrollToEnd } from "../../../fixtures/batches.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import {
	longRejectedFiles,
	uploadNoticeGeometry,
	uploadRejectionWitness,
} from "../../../fixtures/upload-rejections.ts";
import { DRAFT_ID, mediaFile } from "./story-fixtures.ts";
import { chooseFile, EditorHarness, editorScene, isSaved, pick, press, pressSave } from "./story-harness.tsx";

// 미디어 필드와 미디어 피커(docs/acceptance/admin/pages/editor/blocks.md).

const BANNER_ID = "00000002-0000-4000-8000-000000000010";
const BANNER: Folder = { id: BANNER_ID, scope: "media", name: "배너", parent_id: null, created_at: new Date(0) };

interface FieldUpdate {
	fields: Record<string, unknown>;
}

/** 빈 문단 하나와 빈 `cover`를 가진 초안에, 미디어를 `files`로 채운다. */
function emptyCover(files: Fixtures["media"]) {
	return (fixtures: Fixtures) => {
		const draft = fixtures.entries.find((entry) => entry.id === DRAFT_ID);
		if (draft) draft.body = { blocks: [{ id: "p-1", type: "paragraph", content: [] }] } satisfies Doc;
		fixtures.media = files;
		fixtures.folders.push(BANNER);
	};
}

async function openSettings(canvasElement: HTMLElement) {
	const canvas = within(canvasElement);
	await userEvent.click(await canvas.findByRole("button", { name: "글 설정" }));
	await canvas.findByRole("textbox", { name: "주소" });
	// 피커는 화면 밖(포털)에 뜨므로 여기서 찾는 것은 모두 패널의 것이다.
	return canvas;
}

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Media Field",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const single = editorScene(
	emptyCover([mediaFile("m-1", "cover-1.png", "image/png"), mediaFile("m-2", "cover-2.png", "image/png")]),
	{ id: DRAFT_ID },
);

export const PickAndReplace: Story = {
	name: "ADM-BLK-1 글 설정 패널에서 단건 미디어 필드의 미디어를 선택하고 다른 미디어로 바꾼다",
	render: single.render,
	play: async ({ canvasElement }) => {
		const panel = await openSettings(canvasElement);
		await press("미디어 선택");
		await pick("cover-1.png");
		await waitFor(() => {
			// ADM-BLK-1.1
			expect([panel.queryByText("cover-1.png") !== null, panel.getByAltText("cover-1.png").tagName]).toEqual([
				true,
				"IMG",
			]);
		});
		await press("바꾸기");
		await pick("cover-2.png");
		await pressSave(canvasElement);
		await waitFor(() => {
			// ADM-BLK-1.2
			expect(single.calls<FieldUpdate>("entries.update")[0]?.fields.cover).toBe("m-2");
		});
	},
};

const gallery = editorScene(
	(fixtures) => {
		emptyCover([mediaFile("photo-1", "photo-1.png", "image/png"), mediaFile("photo-2", "photo-2.png", "image/png")])(
			fixtures,
		);
		const posts = fixtures.schema.collections.posts;
		if (posts) posts.fields.gallery = { type: "media", many: true, label: "사진첩" };
		const draft = fixtures.entries.find((entry) => entry.id === DRAFT_ID);
		if (draft) draft.fields.gallery = ["photo-1"];
	},
	{ id: DRAFT_ID },
);

export const AddMany: Story = {
	name: "ADM-BLK-2 다건 미디어 필드에서 여러 미디어를 추가하고 중복 없이 저장한다",
	render: gallery.render,
	play: async ({ canvasElement }) => {
		const panel = await openSettings(canvasElement);
		await panel.findByText("photo-1.png");
		await press("추가");
		await pick("photo-1.png", "photo-2.png");
		await waitFor(() => {
			// ADM-BLK-2.1
			expect(panel.getAllByText(/^photo-\d\.png$/).map((each) => each.textContent)).toEqual([
				"photo-1.png",
				"photo-2.png",
			]);
		});
		await pressSave(canvasElement);
		await waitFor(() => {
			// ADM-BLK-2.2
			expect(gallery.calls<FieldUpdate>("entries.update")[0]?.fields.gallery).toEqual(["photo-1", "photo-2"]);
		});
	},
};

const focusing = editorScene(
	(fixtures) => {
		emptyCover([mediaFile("m-1", "cover-1.png", "image/png"), mediaFile("m-2", "cover-2.png", "image/png")])(fixtures);
		const posts = fixtures.schema.collections.posts;
		if (posts) posts.fields.gallery = { type: "media", many: true, label: "사진첩" };
	},
	{ id: DRAFT_ID },
);

export const FocusAfterPick: Story = {
	name: "회귀: 빈 미디어 칸에서 고르면 초점이 사라지지 않고 그 칸에 새로 선 버튼으로 간다",
	render: focusing.render,
	play: async ({ canvasElement }) => {
		const panel = await openSettings(canvasElement);
		const focusAfter = async (label: string, name: string) => {
			const field = panel.getByText(label).closest<HTMLElement>('[data-slot="field"]');
			if (!field) throw new Error(`${label} 칸이 없다`);
			await userEvent.click(within(field).getByRole("button", { name: "미디어 선택" }));
			await pick(name);
			await within(field).findByText(name);
			await waitFor(() => {
				if (screen.queryByRole("dialog")) throw new Error("피커가 아직 열려 있다");
			});
			// 창은 닫힌 뒤에 초점을 돌려준다.
			await new Promise((resolve) => setTimeout(resolve, 100));
			return document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent;
		};
		expect([await focusAfter("대표 이미지", "cover-1.png"), await focusAfter("사진첩", "cover-2.png")]).toEqual([
			"바꾸기",
			"추가",
		]);
	},
};

const shelf = editorScene(
	emptyCover([
		...Array.from({ length: 65 }, (_, index) => mediaFile(`bulk-${index}`, `bulk-${index}.png`, "image/png")),
		mediaFile("hero", "hero-banner.png", "image/png", BANNER_ID),
		mediaFile("guide", "hero-guide.pdf", "application/pdf", BANNER_ID),
	]),
	{ id: DRAFT_ID },
);

async function search(text: string) {
	const box = await screen.findByRole("searchbox");
	await userEvent.clear(box);
	await userEvent.type(box, `${text}{Enter}`);
}

export const BrowsePicker: Story = {
	name: "ADM-BLK-3 미디어 피커에서 이어 불러오기, 폴더 이동, 종류 필터, 검색과 빈 상태를 확인한다",
	render: shelf.render,
	play: async ({ canvasElement }) => {
		const panel = await openSettings(canvasElement);
		await press("미디어 선택");
		const dialog = within(await screen.findByRole("dialog"));
		await dialog.findByText("bulk-0.png", { selector: "label" });
		await scrollToEnd();
		await waitFor(() => {
			// ADM-BLK-3.1
			expect(shelf.calls("media.list").at(-1)).toMatchObject({ limit: 60, offset: 60, folder_id: null });
		});
		await allLoaded();
		const files = await collectByScrolling(document, '[data-slot="media-pick-tile"] label[title]');
		// ADM-BLK-3.2
		expect([files.length, loadMoreArea()]).toEqual([65, null]);
		await userEvent.click(await dialog.findByText("배너"));
		await dialog.findByText("hero-guide.pdf", { selector: "label" });
		await userEvent.click(dialog.getByRole("button", { name: "종류" }));
		await userEvent.click(await screen.findByRole("menuitemradio", { name: "이미지" }));
		await search("없는파일");
		await waitFor(() => {
			// ADM-BLK-3.3
			expect([
				dialog.getByRole("heading", { name: /배너/ }).textContent,
				dialog.queryByText("맞는 파일이 없어요") !== null,
			]).toEqual(["미디어 고르기배너", true]);
		});
		await search("hero");
		await pick("hero-banner.png");
		await waitFor(() => {
			// ADM-BLK-3.4
			expect(panel.queryByText("hero-banner.png")).not.toBeNull();
		});
	},
};

const uploading = editorScene(emptyCover([]), { id: DRAFT_ID });

export const UploadInPicker: Story = {
	name: "ADM-BLK-4 미디어 피커에서 새 파일을 바로 올려 현재 폴더에 등록하고 선택한다",
	render: uploading.render,
	play: async ({ canvasElement }) => {
		await openSettings(canvasElement);
		await press("미디어 선택");
		await userEvent.click(await screen.findByText("배너"));
		await chooseFile("new-shot.png", "image/png");
		await waitFor(() => {
			// ADM-BLK-4.1
			expect([uploading.calls("media.startUpload").length, uploading.calls("media.create")[0]]).toEqual([
				1,
				expect.objectContaining({ folder_id: BANNER_ID, filename: "new-shot.png" }),
			]);
		});
		const choice = await screen.findByRole<HTMLElement>("radio", { name: "new-shot.png" });
		const picked = choice.getAttribute("aria-checked");
		await press("선택");
		await pressSave(canvasElement);
		await waitFor(() => {
			// ADM-BLK-4.2
			expect([picked, uploading.calls<FieldUpdate>("entries.update")[0]?.fields.cover]).toEqual([
				"true",
				expect.stringMatching(/^[0-9a-f-]{36}$/),
			]);
		});
	},
};

const closing = editorScene(emptyCover([mediaFile("m-1", "cover-1.png", "image/png")]), { id: DRAFT_ID });

export const CloseWithoutPicking: Story = {
	name: "ADM-BLK-18 글 설정 패널의 미디어 피커를 Escape나 닫기 버튼으로 닫으면 필드가 바뀌지 않는다",
	render: closing.render,
	play: async ({ canvasElement }) => {
		const panel = await openSettings(canvasElement);
		const closeWith = async (close: () => Promise<void>) => {
			await press("미디어 선택");
			await userEvent.click(await screen.findByText("cover-1.png", { selector: "label" }));
			await close();
			await waitFor(() => {
				if (screen.queryByRole("dialog")) throw new Error("피커가 아직 열려 있다");
			});
			return isSaved(canvasElement) && panel.queryByRole("button", { name: "미디어 선택" }) !== null;
		};
		const byEscape = await closeWith(async () => {
			await userEvent.keyboard("{Escape}");
		});
		const byButton = await closeWith(async () => {
			await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "닫기" }));
		});
		// ADM-BLK-18.1
		expect([byEscape, byButton]).toEqual([true, true]);
	},
};

let pickerFails = 0;
let pickerRefreshFailure: "media.list" | "folders.list" | null = null;
let pickerQueries: QueryClient;
const failing = editorScene(
	emptyCover([
		mediaFile("m-1", "cover-1.png", "image/png"),
		...Array.from({ length: 180 }, (_, index) =>
			mediaFile(`bulk-${index}`, `bulk-${index}.png`, "image/png", BANNER_ID),
		),
	]),
	{
		id: DRAFT_ID,
		onQueryClient: (next) => {
			pickerQueries = next;
		},
		failOn: {
			// 피커 목록(60건)만 실패한다. 화면이 미리 읽는 목록(200건)은 그대로 둔다.
			"media.list": (input) => {
				const request = input as { limit?: number; offset?: number } | undefined;
				if (request?.limit !== 60) return undefined;
				if (pickerFails > 0) {
					pickerFails--;
					return "INTERNAL_ERROR";
				}
				return pickerRefreshFailure === "media.list" && request.offset === 0 ? "INTERNAL_ERROR" : undefined;
			},
			"folders.list": (input) =>
				pickerRefreshFailure === "folders.list" && (input as { scope?: string } | undefined)?.scope === "media"
					? "INTERNAL_ERROR"
					: undefined,
		},
	},
);

export const RetryFailedList: Story = {
	name: "ADM-BLK-19 미디어 피커 목록 조회가 실패하면 오류 안내에서 다시 시도할 수 있다",
	render: () => {
		pickerFails = 1;
		pickerRefreshFailure = null;
		return failing.render();
	},
	play: async ({ canvasElement }) => {
		await openSettings(canvasElement);
		await press("미디어 선택");
		const dialog = within(await screen.findByRole("dialog"));
		const alert = (await dialog.findByRole("alert")).textContent;
		await press("다시 시도");
		await dialog.findByText("cover-1.png", { selector: "label" });
		// ADM-BLK-19.1
		expect([alert, dialog.queryByRole("alert")]).toEqual(["미디어를 불러오지 못했어요다시 시도", null]);

		await userEvent.click(await dialog.findByText("배너"));
		const first = await dialog.findByText("bulk-0.png", { selector: "label" });
		await userEvent.click(first);
		await waitFor(() => {
			if (dialog.getByRole("radio", { name: "bulk-0.png" }).getAttribute("aria-checked") !== "true")
				throw Error("고른 파일이 아직 반영되지 않았다");
		});
		const staleText = "최신 목록을 불러오지 못했어요. 이전 목록을 표시하고 있어요.";
		const reads = () => failing.calls<{ limit?: number; offset?: number }>("media.list");
		const folders = () => failing.calls("folders.list").length;
		const failures = [];
		const recoveries = [];
		const active = () => pickerQueries.getQueryCache().findAll({ queryKey: ["media", "batches"], type: "active" })[0];
		for (const operation of ["folders.list", "media.list"] as const) {
			pickerRefreshFailure = operation;
			await pickerQueries.invalidateQueries();
			await waitFor(() => {
				if (dialog.queryAllByText(staleText).length === 0) throw Error("이전 목록 안내 대기");
			});
			failures.push({
				operation,
				tile: dialog.queryByText("bulk-0.png", { selector: "label" }) !== null,
				folder: dialog.queryByText("배너") !== null,
				picked: dialog.queryByRole("radio", { name: "bulk-0.png" })?.getAttribute("aria-checked") === "true",
				fullError: dialog.queryByText("미디어를 불러오지 못했어요") !== null,
				notice: dialog.queryAllByText(staleText).length > 0,
			});
			const readCount = reads().length;
			const folderCount = folders();
			pickerRefreshFailure = null;
			if (operation === "folders.list") {
				await userEvent.click(await dialog.findByRole("button", { name: "다시 시도" }));
				await waitFor(() => {
					if (dialog.queryAllByText(staleText).length > 0) throw Error("폴더 복구 대기");
				});
				recoveries.push({
					operation,
					readOnly: reads().length === readCount && folders() === folderCount + 1,
					paused: true,
					visible: true,
					resumed: true,
				});
			} else {
				// 스크롤 끝의 재시도는 다음 묶음이 아니라 실패한 목록 전체를 다시 읽는다.
				const area = loadMoreArea();
				if (!area) throw Error("이어 불러오기 자리가 없다");
				const retry = await within(area).findByRole("button", { name: "다시 시도" });
				const scroller = area.closest<HTMLElement>('[data-slot="dialog-body"]');
				if (!scroller) throw Error("피커 스크롤 칸이 없다");
				const pages = () => (active().state.data as { pages: unknown[] }).pages.length;
				const oldPages = pages();
				scroller.scrollTop = scroller.scrollHeight;
				await new Promise((resolve) => setTimeout(resolve, 300));
				const paused = reads().length === readCount && pages() === oldPages;
				const rect = retry.getBoundingClientRect(),
					viewport = scroller.getBoundingClientRect();
				const visible = rect.top >= viewport.top && rect.bottom <= viewport.bottom;
				await userEvent.click(retry);
				await waitFor(() => {
					if (dialog.queryAllByText(staleText).length > 0) throw Error("목록 복구 대기");
				});
				scroller.scrollTop = scroller.scrollHeight;
				await waitFor(() => {
					if (pages() <= oldPages) throw Error("이어 불러오기 복구 대기");
				});
				recoveries.push({
					operation,
					readOnly:
						folders() === folderCount &&
						reads()[readCount]?.offset === 0 &&
						reads()
							.slice(readCount)
							.every((r) => r.limit === 60),
					paused,
					visible,
					resumed: pages() > oldPages,
				});
			}
		}
		// ADM-BLK-19.2
		expect(failures).toEqual(
			["folders.list", "media.list"].map((operation) => ({
				operation,
				tile: true,
				folder: true,
				picked: true,
				fullError: false,
				notice: true,
			})),
		);
		// ADM-BLK-19.3
		expect(recoveries).toEqual(
			["folders.list", "media.list"].map((operation) => ({
				operation,
				readOnly: true,
				paused: true,
				visible: true,
				resumed: true,
			})),
		);
	},
};

let finishUpload = () => {};
let transferFails = false;
const busy = editorScene(emptyCover([]), {
	id: DRAFT_ID,
	uploadTransport: async () => {
		if (transferFails) throw new Error("연결이 끊겼다");
		await new Promise<void>((resolve) => {
			finishUpload = resolve;
		});
	},
});

export const UploadGuards: Story = {
	name: "ADM-BLK-20 미디어 피커에서 업로드 진행 중 버튼을 잠그고 실패 시 오류를 알리며 이미지 전용 피커는 비이미지를 거절한다",
	render: () => {
		transferFails = false;
		return busy.render();
	},
	play: async ({ canvasElement }) => {
		await openSettings(canvasElement);
		await press("미디어 선택");
		const dialog = within(await screen.findByRole("dialog"));
		const locked = () =>
			["올리기", "선택"].map((name) => dialog.getByRole("button", { name }).matches(":disabled, [data-disabled]"));
		await chooseFile("slow.png", "image/png");
		await waitFor(() => {
			if (!locked().every(Boolean)) throw new Error("아직 잠기지 않았다");
		});
		const during = locked();
		finishUpload();
		await dialog.findByText("slow.png", { selector: "label" });
		// ADM-BLK-20.1
		expect([during, locked(), busy.calls("media.create").length]).toEqual([[true, true], [false, false], 1]);

		transferFails = true;
		await chooseFile("broken.png", "image/png");
		// ADM-BLK-20.2
		expect((await dialog.findByRole("alert")).textContent).toBe("broken.png 파일을 올리지 못했어요");
		await userEvent.click(dialog.getByRole("button", { name: "취소" }));

		const body = await within(canvasElement).findByRole("textbox", { name: "본문" });
		await userEvent.click(body);
		await userEvent.type(body, "/이미지");
		await userEvent.click(await screen.findByRole("option", { name: "이미지" }));
		const tickets = busy.calls("media.startUpload").length;
		await chooseFile("spec.pdf", "application/pdf");
		const alert = await within(await screen.findByRole("dialog")).findByRole("alert");
		// ADM-BLK-20.3
		expect([alert.textContent, busy.calls("media.startUpload").length - tickets]).toEqual([
			"이미지 파일만 올릴 수 있어요",
			0,
		]);
	},
};

async function openGalleryUpload(canvasElement: HTMLElement) {
	const panel = await openSettings(canvasElement);
	const field = panel.getByText("사진첩").closest<HTMLElement>('[data-slot="field"]');
	if (!field) throw new Error("사진첩 칸이 없다");
	await userEvent.click(within(field).getByRole("button", { name: "미디어 선택" }));
	const dialog = await screen.findByRole("dialog");
	const input = dialog.querySelector<HTMLInputElement>('input[type="file"][name="files"]');
	if (!input) throw new Error("upload input missing");
	return { dialog, input, area: within(dialog) };
}

const pickerRejections = uploadRejectionWitness();
const mixedGalleryUpload = editorScene(
	(fixtures) => {
		emptyCover([])(fixtures);
		const posts = fixtures.schema.collections.posts;
		if (posts) posts.fields.gallery = { type: "media", many: true, label: "사진첩" };
	},
	{ id: DRAFT_ID, failOn: pickerRejections.failOn, uploadTransport: pickerRejections.uploadTransport },
);

export const PickerUploadRejectionReasons: Story = {
	name: "ADM-BLK-39 미디어 피커도 파일별 업로드 거절 이유를 알리고 성공한 파일을 유지한다",
	render: () => {
		pickerRejections.reset();
		return mixedGalleryUpload.render();
	},
	play: async ({ canvasElement }) => {
		const { dialog, input, area } = await openGalleryUpload(canvasElement);
		await userEvent.upload(input, pickerRejections.files());
		const alert = await area.findByRole("alert");
		const selected = await area.findByRole("checkbox", { name: "ok.png" });
		// ADM-BLK-39.1
		expect([dialog.isConnected, selected.getAttribute("aria-checked"), pickerRejections.calls().registered]).toEqual([
			true,
			"true",
			["ok.png"],
		]);
		// ADM-BLK-39.2
		expect([
			area.getAllByRole("alert").length,
			...[
				"photo.heic: 허용되지 않는 파일 형식이에요.",
				"large.png: 파일 크기는 1–1,024바이트여야 해요.",
				"malformed.svg 파일을 올리지 못했어요",
				"unknown.bin 파일을 올리지 못했어요",
				"internal.pdf 파일을 올리지 못했어요",
			].map((message) => within(alert).getByText(message).textContent),
			alert.textContent?.includes(pickerRejections.secret),
			pickerRejections.calls(),
		]).toEqual([
			1,
			"photo.heic: 허용되지 않는 파일 형식이에요.",
			"large.png: 파일 크기는 1–1,024바이트여야 해요.",
			"malformed.svg 파일을 올리지 못했어요",
			"unknown.bin 파일을 올리지 못했어요",
			"internal.pdf 파일을 올리지 못했어요",
			false,
			{ requests: 6, transferred: ["ok.png"], registered: ["ok.png"] },
		]);
	},
};

const deepPicker = editorScene(
	(fixtures) => {
		emptyCover(Array.from({ length: 58 }, (_, i) => mediaFile(`m-scroll-${i}`, `scroll-${i}.png`, "image/png")))(
			fixtures,
		);
		const posts = fixtures.schema.collections.posts;
		if (posts) posts.fields.gallery = { type: "media", many: true, label: "사진첩" };
	},
	{ id: DRAFT_ID, failOn: pickerRejections.failOn, uploadTransport: pickerRejections.uploadTransport },
);

export const DeepPickerUploadErrors: Story = {
	name: "회귀: 깊게 내린 미디어 피커에서도 여러 파일의 오류 안내를 모두 읽을 수 있다",
	render: () => {
		pickerRejections.reset();
		return deepPicker.render();
	},
	play: async ({ canvasElement }) => {
		const { dialog, input, area } = await openGalleryUpload(canvasElement);
		await area.findByText("scroll-0.png");
		const viewport = dialog.querySelector<HTMLElement>('[data-slot="dialog-body"]');
		if (!viewport) throw new Error("picker scroll viewport missing");
		viewport.scrollTop = viewport.scrollHeight;
		await waitFor(() => {
			if (viewport.scrollTop < 100) throw new Error("picker deep scroll pending");
		});
		await userEvent.upload(input, longRejectedFiles());
		const alert = await area.findByRole("alert");
		const geometry = await uploadNoticeGeometry(alert, viewport);
		expect([geometry, pickerRejections.calls()]).toEqual([
			{ visible: true, withinWidth: true, bounded: true, horizontal: true, reachable: true, count: 20 },
			{ requests: 20, transferred: [], registered: [] },
		]);
	},
};
