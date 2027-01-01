import { Button, CommandList, CommandListItem } from "@monti-cms/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Inbox } from "lucide-react";
import { useState } from "react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import type { Doc } from "../../../data/types.ts";
import { usePluginApi } from "../../../entities/plugin/api/plugin-api.ts";
import { defineAdminPlugin } from "../../../entities/plugin/plugin.ts";
import { PluginsProvider } from "../../../entities/plugin/ui/plugins-provider.tsx";
import { StatusBarScope, useStatusBarContext } from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { DocEditor, type DocEditorProps } from "./doc-editor.tsx";
import { makeDoc, recordCalls, seedFixtures } from "./story-fixtures.ts";
import { dropFile, EditorProviders, findBody, press, putCaret } from "./story-harness.tsx";

// 플러그인 화면이 쓰는 공개 본문 편집기(docs/acceptance/admin/pages/editor/core.md).

const meta: Meta<typeof DocEditor> = {
	title: "Tests/Editor/DocEditor",
	component: DocEditor,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof DocEditor>;

const FOLDER = "folder-inbox";

/** 미디어 폴더 하나가 있는 서버에 `DocEditor`만 놓은 화면과, 그 화면이 부른 미디어 작업의 기록. */
function docScene(props: Omit<DocEditorProps, "doc">) {
	let calls: Record<string, unknown[]> = {};
	return {
		render: () => {
			const recorder = recordCalls(
				seedFixtures((fixtures) => {
					fixtures.folders.push({
						id: FOLDER,
						scope: "media",
						name: "인박스",
						parent_id: null,
						created_at: new Date(0),
					});
				}),
			);
			calls = recorder.calls;
			return (
				<EditorProviders client={recorder.client}>
					<div className="h-full overflow-y-auto px-16 py-6">
						<DocEditor doc={makeDoc("메모")} {...props} />
					</div>
				</EditorProviders>
			);
		},
		calls: (operation: string) => calls[operation] ?? [],
		/** 등록한 파일들의 폴더. */
		folders: () => ((calls["media.create"] ?? []) as { folder_id: string | null }[]).map((input) => input.folder_id),
	};
}

const lastTypes = (onChange: { mock: { calls: [Doc][] } }) =>
	onChange.mock.calls.at(-1)?.[0].blocks.map((block) => block.type);

const imageShown = (body: HTMLElement) =>
	waitFor(() => {
		if (!body.querySelector("[data-monti-image] img")) throw new Error("이미지가 아직 올라가지 않았다");
	});

const changed = fn<(next: Doc) => void>();
const editing = docScene({ onChange: changed, uploadFolderId: async () => FOLDER });

export const EditAndUpload: Story = {
	name: "ADM-EDT-52 공개 DocEditor는 별도 미디어 래퍼 없이 본문 편집과 지정 폴더 이미지 업로드를 수행한다",
	render: () => {
		changed.mockReset();
		return editing.render();
	},
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const paragraph = body.querySelector("p") as Element;
		await putCaret(paragraph);
		await userEvent.keyboard(" 추가");
		await waitFor(() => {
			// ADM-EDT-52.1
			expect(changed.mock.calls.at(-1)?.[0].blocks[0]?.content).toEqual([{ type: "text", text: "메모 추가" }]);
		});
		dropFile(paragraph, "idea.png", "image/png");
		await imageShown(body);
		// ADM-EDT-52.2
		expect([editing.calls("media.startUpload").length, editing.folders(), lastTypes(changed)]).toEqual([
			1,
			[FOLDER],
			["paragraph", "image", "paragraph"],
		]);
	},
};

const locked = docScene({ readOnly: true });

export const ReadOnly: Story = {
	name: "ADM-EDT-53 공개 DocEditor에 readOnly를 주면 편집 영역이 잠겨 수정할 수 없다",
	render: locked.render,
	play: async ({ canvasElement }) => {
		const paragraph = await within(canvasElement).findByText("메모");
		// ADM-EDT-53.1
		expect(paragraph.closest(".ProseMirror")?.getAttribute("contenteditable")).toBe("false");
	},
};

const stored = fn<(next: Doc) => void>();
/** 부를 때마다 직접 끝내는 폴더 찾기들. */
let lookups: PromiseWithResolvers<string>[] = [];
const finding = docScene({
	onChange: stored,
	uploadFolderId: () => {
		const lookup = Promise.withResolvers<string>();
		lookups.push(lookup);
		return lookup.promise;
	},
});
/** `at`번째(0부터) 폴더 찾기가 시작되기를 기다린다. */
const lookupAt = (at: number) =>
	waitFor(() => {
		const lookup = lookups[at];
		if (!lookup) throw new Error("폴더를 아직 찾지 않는다");
		return lookup;
	});

export const FolderLookupStops: Story = {
	name: "ADM-EDT-54 DocEditor의 비동기 업로드 폴더 해석이 실패하거나 취소되면 최상위 폴더로 잘못 올리지 않고 안전하게 중단한다",
	render: () => {
		lookups = [];
		stored.mockReset();
		return finding.render();
	},
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const paragraph = body.querySelector("p") as Element;
		dropFile(paragraph, "first.png", "image/png");
		(await lookupAt(0)).reject(new Error("폴더를 만들지 못했다"));
		const failed = await within(body).findByText("올리지 못했어요");
		const retry = within(body).queryByRole("button", { name: "다시 시도" });
		// ADM-EDT-54.1
		expect([
			failed.isConnected,
			retry !== null,
			finding.calls("media.startUpload"),
			finding.calls("media.create"),
		]).toEqual([true, true, [], []]);
		await press("다시 시도");
		(await lookupAt(1)).resolve(FOLDER);
		await imageShown(body);
		// ADM-EDT-54.2
		expect([finding.folders(), lastTypes(stored)]).toEqual([[FOLDER], ["paragraph", "image", "paragraph"]]);
		dropFile(paragraph, "second.png", "image/png");
		const slow = await lookupAt(2);
		await press("올리기 취소");
		slow.resolve(FOLDER);
		await Promise.resolve();
		await Promise.resolve();
		// ADM-EDT-54.3
		await waitFor(() =>
			expect([finding.calls("media.startUpload").length, body.querySelector(".ma-upload")]).toEqual([1, null]),
		);
	},
};

export const RegressionDynamicReadOnlyToggle: Story = {
	name: "회귀: DocEditor 마운트 뒤 readOnly를 전환하면 편집 가능 상태가 즉시 바뀐다",
	render: () => {
		function ToggleSurface() {
			const [locked, setLocked] = useState(false);
			const [doc, setDoc] = useState(() => makeDoc("메모"));
			return (
				<EditorProviders client={seedFixtures()}>
					<div className="flex flex-col gap-3 px-16 py-6">
						<div className="flex">
							<Button onClick={() => setLocked((was) => !was)}>{locked ? "잠금 풀기" : "잠그기"}</Button>
						</div>
						<DocEditor doc={doc} onChange={setDoc} readOnly={locked} />
					</div>
				</EditorProviders>
			);
		}
		return <ToggleSurface />;
	},
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		expect(body.getAttribute("contenteditable")).toBe("true");
		await userEvent.click(within(canvasElement).getByRole("button", { name: "잠그기" }));
		await waitFor(() => expect(body.getAttribute("contenteditable")).toBe("false"));
		await userEvent.click(within(canvasElement).getByRole("button", { name: "잠금 풀기" }));
		await waitFor(() => expect(body.getAttribute("contenteditable")).toBe("true"));
	},
};

export const RegressionHungLookupFreesQueue: Story = {
	name: "회귀: 끝나지 않는 폴더 찾기를 취소하면 기다리던 다음 파일이 올라간다",
	render: FolderLookupStops.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const paragraph = body.querySelector("p") as Element;
		dropFile(paragraph, "stuck.png", "image/png");
		await lookupAt(0);
		await press("올리기 취소");
		dropFile(paragraph, "next.png", "image/png");
		(await lookupAt(1)).resolve(FOLDER);
		await imageShown(body);
		expect(finding.folders()).toEqual([FOLDER]);
	},
};

const slashAndPopupPlugin = defineAdminPlugin({
	name: "inbox",
	statusBar: [
		{
			id: "references",
			label: "자료",
			when: (ctx) => ctx.screen === "editor",
			Popup: () => <p className="m-0">연결된 자료 목록</p>,
		},
	],
	editorSlash: [
		{
			id: "pick",
			label: "인박스",
			keywords: "inbox 자료",
			icon: Inbox,
			when: (ctx) => ctx.screen === "editor",
			Picker: ({ insert, onClose }) => (
				<CommandList label="인박스 자료">
					<CommandListItem
						label="로컬 퍼스트 메모"
						active
						onSelect={() => {
							insert([{ id: "s1", type: "paragraph", content: [{ type: "text", text: "삽입한 참고 문장" }] }]);
							onClose();
						}}
					/>
				</CommandList>
			),
		},
	],
});

function SlashAndStatusBarScene() {
	const [editorScreen, setEditorScreen] = useState(false);
	const api = usePluginApi();
	useStatusBarContext(editorScreen ? { screen: "editor", collection: "posts", entryId: "p1" } : { screen: "other" });
	return (
		<div className="flex h-full flex-col gap-3 px-16 py-6">
			<div className="flex gap-2">
				<Button
					onClick={() => {
						api.openStatusBar("inbox:references");
						setEditorScreen(true);
					}}
				>
					편집 화면으로 이동
				</Button>
			</div>
			<DocEditor doc={makeDoc("")} />
		</div>
	);
}

export const PluginSlashAndOpenStatusBar: Story = {
	name: "ADM-EDT-55 편집기 슬래시 메뉴에서 플러그인 항목을 고르면 커서 아래 선택 창에서 본문에 블록을 삽입하고 api.openStatusBar는 전환된 화면에서 팝업을 연다",
	render: () => (
		<EditorProviders client={seedFixtures()}>
			<PluginsProvider plugins={[slashAndPopupPlugin]}>
				<StatusBarScope>
					<SlashAndStatusBarScene />
				</StatusBarScope>
			</PluginsProvider>
		</EditorProviders>
	),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(canvas.getByRole("button", { name: "편집 화면으로 이동" }));
		// ADM-EDT-55.2
		expect(await screen.findByText("연결된 자료 목록")).toBeVisible();
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p") as Element);
		await userEvent.keyboard("/자료");
		const option = await screen.findByRole("option", { name: "인박스" });
		await userEvent.click(option);
		const scrap = await screen.findByRole("option", { name: "로컬 퍼스트 메모" });
		await userEvent.click(scrap);
		// ADM-EDT-55.1
		await waitFor(() => expect(body.textContent).toContain("삽입한 참고 문장"));
	},
};
