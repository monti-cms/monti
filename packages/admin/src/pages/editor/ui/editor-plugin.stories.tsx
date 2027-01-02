// 플러그인이 편집 중인 글에 닿는 길: 상태 줄 맥락, `api.replaceEntry`, 편집기 전체 화면 모드.

import { Button } from "@monti-cms/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileCode2, History } from "lucide-react";
import { useState } from "react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block, Entry } from "../../../data/types.ts";
import {
	type AdminEntryCreatedEvent,
	type AdminPlugin,
	type AdminPluginPopupProps,
	defineAdminPlugin,
	type PluginEntryWrite,
} from "../../../entities/plugin/plugin.ts";
import { PluginsProvider } from "../../../entities/plugin/ui/plugins-provider.tsx";
import { fixtureVersions } from "../../../fixtures/builders.ts";
import { prefersReducedMotion, withMotion } from "../../../fixtures/motion.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import { tiptapToDoc } from "../model/doc-adapter.ts";
import type { TiptapDoc } from "../model/tiptap-json.ts";
import { BASE_TIME, COVER_ID, DRAFT_ID, ENTRY_ID, PUBLISHED_ID, seedFixtures } from "./story-fixtures.ts";
import {
	EditorHarness,
	editorOf,
	findBody,
	focusReturns,
	isSaved,
	line,
	press,
	pressSave,
	putCaret,
	text,
} from "./story-harness.tsx";

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Plugin",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
	beforeEach: () => localStorage.clear(),
};

export default meta;
type Story = StoryObj<typeof EditorHarness>;

const editor =
	(plugins: readonly AdminPlugin[], id: string, makeClient: () => AdminClient = seedFixtures) =>
	() => (
		<PluginsProvider plugins={plugins}>
			<EditorHarness client={makeClient()} collection="posts" id={id} autosaveDelayMs={600_000} />
		</PluginsProvider>
	);

const titleBox = () => screen.findByRole<HTMLTextAreaElement>("textbox", { name: "제목" });
const openPopup = async (name: string) => {
	await press(name);
	return within(await screen.findByRole("region", { name }));
};

const contextPlugin = defineAdminPlugin({
	name: "context",
	statusBar: [
		{
			id: "main",
			label: "맥락",
			Popup: ({ context: { collectionSchema, entry, isDirty } }) => (
				<ul>
					<li>스키마: {Object.keys(collectionSchema?.fields ?? {}).join(",")}</li>
					<li>고친 시각: {entry?.updated_at}</li>
					<li>발행 시각: {entry?.published_at}</li>
					<li>상태: {JSON.stringify(entry?.locales)}</li>
					<li>미저장: {String(isDirty)}</li>
				</ul>
			),
		},
	],
});

export const ContextReachesPlugin: Story = {
	name: "ADM-EDT-46 편집 화면의 상태 줄 플러그인은 열린 글의 스키마와 서버 상태와 미저장 여부를 받는다",
	render: editor([contextPlugin], PUBLISHED_ID),
	play: async () => {
		const title = await titleBox();
		const popup = await openPopup("맥락");
		const at = new Date(BASE_TIME).toISOString();
		// ADM-EDT-46.1
		expect(popup.getByText(/^스키마: title,summary/)).toBeVisible();
		// ADM-EDT-46.2
		expect(popup.getByText(`고친 시각: ${at}`)).toBeVisible();
		// ADM-EDT-46.2
		expect(popup.getByText(`발행 시각: ${at}`)).toBeVisible();
		// ADM-EDT-46.2
		expect(popup.getByText('상태: {"ko":"published"}')).toBeVisible();
		// ADM-EDT-46.3
		expect(popup.getByText("미저장: false")).toBeVisible();
		await userEvent.type(title, "!");
		// ADM-EDT-46.3
		expect(await popup.findByText("미저장: true")).toBeVisible();
	},
};

/** 단추를 누르면 `write`로 글을 바꾸는 플러그인. 거절되면 그 까닭을 팝업에 적는다. */
function replacePlugin(write: (entry: Entry, expectedVersion: string) => ReturnType<PluginEntryWrite>) {
	function ReplacePopup({ context, api }: AdminPluginPopupProps) {
		return (
			<Button
				onClick={(event) => {
					const note = event.currentTarget;
					void api
						.replaceEntry((expected) => write(context.entry as Entry, expected))
						.catch(() => note.setAttribute("aria-description", "거절됨"));
				}}
			>
				글 바꾸기
			</Button>
		);
	}
	return defineAdminPlugin({ name: "replace", statusBar: [{ id: "main", label: "바꾸기", Popup: ReplacePopup }] });
}

const replacedEntry = (entry: Entry): Entry => ({
	...entry,
	slug: "replaced-slug",
	fields: { ...entry.fields, title: "플러그인이 바꾼 제목" },
	updated_at: new Date(BASE_TIME + 60_000).toISOString(),
	version: fixtureVersions().version,
});

export const ReplaceReturnsToDraft: Story = {
	name: "ADM-EDT-47 상태 줄 플러그인이 편집 중인 글을 교체하면 초안 보기로 돌아오며 새 내용이 즉시 반영된다",
	render: editor([replacePlugin(async (entry) => replacedEntry(entry))], ENTRY_ID),
	play: async ({ canvasElement }) => {
		await titleBox();
		await press("발행 및 글 작업");
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행본 보기" }));
		await screen.findByRole("button", { name: "이 버전으로 되돌리기" });
		await (await openPopup("바꾸기")).findByRole("button", { name: "글 바꾸기" });
		await press("글 바꾸기");
		const title = await titleBox();
		// ADM-EDT-47.1
		expect(screen.queryByRole("button", { name: "이 버전으로 되돌리기" })).toBeNull();
		// ADM-EDT-47.2
		await waitFor(() => expect(title).toHaveValue("플러그인이 바꾼 제목"));
		// ADM-EDT-47.3
		expect(isSaved(canvasElement)).toBe(true);
	},
};

export const OtherEntryIsRefused: Story = {
	name: "ADM-EDT-48 상태 줄 플러그인이 다른 글이나 다른 언어를 돌려주면 열려 있는 편집기 내용은 바뀌지 않는다",
	render: editor([replacePlugin(async (entry) => ({ ...replacedEntry(entry), id: PUBLISHED_ID }))], ENTRY_ID),
	play: async () => {
		const title = await titleBox();
		const popup = await openPopup("바꾸기");
		await userEvent.click(popup.getByRole("button", { name: "글 바꾸기" }));
		await waitFor(() => {
			if (!popup.getByRole("button", { name: "글 바꾸기" }).hasAttribute("aria-description"))
				throw new Error("아직 거절되지 않았다");
		});
		// ADM-EDT-48.1
		expect(title).toHaveValue("고친 제목");
	},
};

const serial = (() => {
	const seen: { expected: string[]; saved: string | null; release: () => void } = {
		expected: [],
		saved: null,
		release: () => undefined,
	};
	const plugin = replacePlugin(async (entry, expected) => {
		seen.expected.push(expected);
		return replacedEntry(entry);
	});
	const makeClient = (): AdminClient => {
		const base = seedFixtures();
		const held = new Promise<void>((resolve) => {
			seen.release = resolve;
		});
		seen.expected = [];
		return {
			...base,
			entries: {
				...base.entries,
				update: async (input) => {
					await held;
					const saved = await base.entries.update(input);
					seen.saved = Array.isArray(saved) ? null : saved.version;
					return saved;
				},
			},
		};
	};
	return { seen, render: editor([plugin], ENTRY_ID, makeClient) };
})();

export const ReplaceWaitsForSave: Story = {
	name: "ADM-EDT-49 편집기 저장이 진행 중일 때 플러그인이 글 교체를 요청하면 저장이 끝난 뒤 최신 시점으로 이어서 실행된다",
	render: serial.render,
	play: async ({ canvasElement }) => {
		const title = await titleBox();
		await userEvent.type(title, "!");
		await pressSave(canvasElement);
		const popup = await openPopup("바꾸기");
		await userEvent.click(popup.getByRole("button", { name: "글 바꾸기" }));
		await new Promise((resolve) => setTimeout(resolve, 100));
		// ADM-EDT-49.1
		expect(serial.seen.expected).toEqual([]);
		serial.seen.release();
		// ADM-EDT-49.2
		await waitFor(() => expect(title).toHaveValue("플러그인이 바꾼 제목"));
		// ADM-EDT-49.2
		expect(serial.seen.expected).toEqual([serial.seen.saved]);
	},
};

const historyPlugin = defineAdminPlugin({
	name: "history",
	editorViews: [
		{
			id: "main",
			label: "이력",
			menuLabel: "발행 이력",
			Component: ({ onClose }) => (
				<section aria-label="이력 화면">
					<Button onClick={onClose}>초안으로 돌아가기</Button>
				</section>
			),
		},
	],
});

export const OpensEditorViewFromMenu: Story = {
	name: "ADM-EDT-50 편집기 상단 메뉴에서 플러그인 전체 화면 모드를 열고 초안으로 돌아올 수 있다",
	render: editor([historyPlugin], ENTRY_ID),
	play: async () => {
		const title = await titleBox();
		await press("발행 및 글 작업");
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행 이력" }));
		// ADM-EDT-50.1
		expect(await screen.findByRole("region", { name: "이력 화면" })).toBeVisible();
		// ADM-EDT-50.1
		expect(title).not.toBeVisible();
		await press("초안으로 돌아가기");
		// ADM-EDT-50.2
		expect(screen.queryByRole("region", { name: "이력 화면" })).toBeNull();
		// ADM-EDT-50.2
		expect(title).toBeVisible();
	},
};

const statusHistory = defineAdminPlugin({
	name: "status-history",
	editorViews: [
		{
			id: "main",
			icon: History,
			label: "이력",
			menuLabel: "발행 이력",
			Component: ({ onClose }) => (
				<section aria-label="이력 화면">
					<Button onClick={onClose}>초안으로 돌아가기</Button>
				</section>
			),
		},
	],
});

/** 메뉴의 자리. 판은 열리고 닫히며 크기가 바뀌므로 판을 놓는 바깥 상자를 잰다. */
function placeOf(menu: HTMLElement): string {
	const { left, top } = (menu.parentElement ?? menu).getBoundingClientRect();
	return `${Math.round(left)},${Math.round(top)}`;
}

/** 메뉴가 화면에서 사라질 때까지 프레임마다 잰 자리들. 전체 화면 모드가 그 전에 나타났는지도 함께 적는다. */
async function watchClosing(menu: HTMLElement) {
	const places = new Set<string>();
	let isViewEarly = false;
	while (menu.isConnected) {
		places.add(placeOf(menu));
		isViewEarly ||= screen.queryByRole("region", { name: "이력 화면" }) !== null;
		await new Promise(requestAnimationFrame);
	}
	return { places: [...places], isViewEarly };
}

export const EditorViewFocus: Story = {
	name: "플러그인 전체 화면 모드는 메뉴가 제자리에서 다 닫힌 뒤 열리고, 초점은 안으로 옮겼다가 연 단추로 돌아온다",
	globals: { viewport: { value: "desktop" } },
	parameters: {
		viewport: { options: { desktop: { name: "1440×900", styles: { width: "1440px", height: "900px" } } } },
	},
	beforeEach: withMotion,
	render: editor([statusHistory], ENTRY_ID),
	play: async () => {
		await titleBox();
		const trigger = await screen.findByRole("button", { name: "발행 및 글 작업" });
		await userEvent.click(trigger);
		const item = await screen.findByRole("menuitem", { name: "발행 이력" });
		await waitFor(() => expect(item).toBeVisible());
		const menu = screen.getByRole("menu");
		const opened = placeOf(menu);
		await userEvent.click(item);
		const { places, isViewEarly } = await watchClosing(menu);
		// 움직임 줄이기에서는 메뉴가 곧바로 사라져 잰 자리가 없을 수 있다.
		const expected = prefersReducedMotion() && places.length === 0 ? [] : [opened];
		expect({ places, isViewEarly }).toEqual({ places: expected, isViewEarly: false });
		const back = await screen.findByRole("button", { name: "초안으로 돌아가기" });
		expect(back).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(trigger).toHaveFocus());
		const tool = screen.getByRole("button", { name: "이력" });
		await userEvent.click(tool);
		expect(await screen.findByRole("button", { name: "초안으로 돌아가기" })).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(tool).toHaveFocus());
		await userEvent.keyboard("{Enter}");
		await screen.findByRole("region", { name: "이력 화면" });
		await userEvent.click(tool);
		expect(screen.queryByRole("region", { name: "이력 화면" })).toBeNull();
		expect(tool).toHaveFocus();
	},
};

const topbarView = defineAdminPlugin({
	name: "mdx",
	editorViews: [
		{
			id: "source",
			icon: FileCode2,
			label: "MDX",
			menuLabel: "MDX로 보기",
			placement: "topbar",
			Component: ({ onClose }) => (
				<section aria-label="MDX 화면">
					<Button onClick={onClose}>초안으로 돌아가기</Button>
				</section>
			),
		},
	],
});

const revisionsView = defineAdminPlugin({
	name: "revisions",
	editorViews: [{ id: "history", icon: History, label: "이력", menuLabel: "발행 이력", Component: () => null }],
});

export const OpensEditorViewFromTopbar: Story = {
	name: 'ADM-EDT-51 `placement: "topbar"`인 플러그인 전체 화면 모드는 편집기 우상단 막대에서 열고 닫을 수 있으며 하단 상태 줄과 발행 메뉴에는 중복 표시되지 않는다',
	render: editor([topbarView, revisionsView], ENTRY_ID),
	play: async ({ canvasElement }) => {
		const title = await titleBox();
		const slot = (name: string) =>
			within(canvasElement.querySelector<HTMLElement>(`[data-slot="${name}"]`) as HTMLElement);
		const opener = await slot("editor-topbar-actions").findByRole("button", { name: "MDX로 보기" });
		// ADM-EDT-51.1
		expect(opener).toBeVisible();
		// ADM-EDT-51.1
		expect(slot("status-bar-host").getByRole("button", { name: "이력" })).toBeVisible();
		// ADM-EDT-51.1
		expect(slot("status-bar-host").queryByRole("button", { name: /MDX/ })).toBeNull();
		await press("발행 및 글 작업");
		const historyItem = await screen.findByRole("menuitem", { name: "발행 이력" });
		// ADM-EDT-51.1
		await waitFor(() => expect(historyItem).toBeVisible());
		// ADM-EDT-51.1
		expect(screen.queryByRole("menuitem", { name: /MDX/ })).toBeNull();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => {
			if (screen.queryByRole("menu")) throw new Error("메뉴가 아직 닫히지 않았다");
		});
		await userEvent.click(opener);
		// ADM-EDT-51.2
		expect(await screen.findByRole("region", { name: "MDX 화면" })).toBeVisible();
		// 초점이 화면 안의 닫기 단추로 옮겨 와 있어야 Enter로 닫힌다.
		await userEvent.keyboard("{Enter}");
		// ADM-EDT-51.2
		await waitFor(() => expect(title).toBeVisible());
		// ADM-EDT-51.2
		expect(screen.queryByRole("region", { name: "MDX 화면" })).toBeNull();
		// ADM-EDT-51.2
		expect(opener).toHaveFocus();
	},
};

let created: AdminEntryCreatedEvent[] = [];
const createdPlugin = defineAdminPlugin({
	name: "created",
	onEntryCreated: (_api, event) => void created.push(event),
	statusBar: [
		{
			id: "main",
			label: "새 글",
			Popup: ({ context: { entryId, editorSessionId } }) => (
				<ul>
					<li>글: {entryId}</li>
					<li>이름: {editorSessionId}</li>
				</ul>
			),
		},
	],
});

export const FirstSaveReachesPlugin: Story = {
	name: "ADM-EDT-56 새 글을 처음 저장하면 플러그인이 생긴 글을 알게 되고, 편집 화면의 이름은 첫 저장을 지나도 그대로다",
	beforeEach: () => {
		created = [];
	},
	render: editor([createdPlugin], "new"),
	play: async ({ canvasElement }) => {
		const title = await titleBox();
		const popup = await openPopup("새 글");
		const before = popup.getByText(/^이름: ./).textContent;
		await userEvent.type(title, "처음 쓴 글");
		await pressSave(canvasElement);
		await waitFor(() => {
			if (popup.queryByText("글: new")) throw new Error("아직 글이 생기지 않았다");
		});
		await userEvent.type(title, " 고침");
		await pressSave(canvasElement);
		await waitFor(() => {
			if (!isSaved(canvasElement)) throw new Error("아직 저장되지 않았다");
		});
		const entryId = created[0]?.entryId;
		// ADM-EDT-56.1
		expect(created).toEqual([{ collection: "posts", entryId, editorSessionId: before?.slice("이름: ".length) }]);
		// ADM-EDT-56.2
		expect(popup.getByText(`글: ${entryId}`)).toBeVisible();
		// ADM-EDT-56.2
		expect(popup.getByText(/^이름: ./).textContent).toBe(before);

		await press("발행 및 글 작업");
		await userEvent.click(await screen.findByRole("menuitem", { name: "글 복제" }));
		await waitFor(() => {
			if (popup.queryByText(`글: ${entryId}`)) throw new Error("아직 복제한 글을 열지 않았다");
		});
		// ADM-EDT-56.3
		expect(popup.getByText(/^이름: ./).textContent).not.toBe(before);
		// ADM-EDT-56.3
		expect(created).toHaveLength(1);
	},
};

/** 누를 때의 편집 화면을 기억했다가 `release`를 부른 뒤에 글을 넣는 플러그인. */
const late = (() => {
	const seen: { results: boolean[]; release: () => void } = { results: [], release: () => undefined };
	const plugin = defineAdminPlugin({
		name: "late",
		statusBar: [
			{
				id: "main",
				label: "늦게 넣기",
				Popup: ({ api, context: { editorSessionId } }) => (
					<Button
						onClick={() => {
							seen.release = () =>
								void seen.results.push(api.insertBodyBlocks([line("late", "늦게 온 문장")], { editorSessionId }));
						}}
					>
						넣기 시작
					</Button>
				),
			},
		],
	});
	return { seen, plugin };
})();

export const LateInsertStaysInItsEntry: Story = {
	name: "ADM-EDT-57 플러그인이 기다렸다 넣는 본문은 넣으려던 글에만 들어간다",
	beforeEach: () => {
		late.seen.results = [];
	},
	render: editor([late.plugin, createdPlugin], "new"),
	play: async ({ canvasElement }) => {
		created = [];
		await userEvent.type(await titleBox(), "늦게 넣는 글");
		await openPopup("늦게 넣기");
		await press("넣기 시작");
		await pressSave(canvasElement);
		await waitFor(() => {
			if (created.length === 0 || !isSaved(canvasElement)) throw new Error("아직 글이 생기지 않았다");
		});
		late.seen.release();
		// ADM-EDT-57.1
		expect(late.seen.results).toEqual([true]);
		// ADM-EDT-57.1
		await waitFor(async () => expect((await findBody(canvasElement)).textContent).toBe("늦게 온 문장"));

		await press("넣기 시작");
		const first = await findBody(canvasElement);
		await press("발행 및 글 작업");
		await userEvent.click(await screen.findByRole("menuitem", { name: "글 복제" }));
		await waitFor(() => {
			if (first.isConnected || !isSaved(canvasElement)) throw new Error("아직 복제한 글을 열지 않았다");
		});
		const second = await findBody(canvasElement);
		late.seen.release();
		// ADM-EDT-57.2
		expect(late.seen.results).toEqual([true, false]);
		// ADM-EDT-57.2
		expect([second.textContent, isSaved(canvasElement)]).toEqual(["늦게 온 문장", true]);
	},
};

const ADDRESS = "https://example.com/post/";
const addressPlugin = defineAdminPlugin({
	name: "address",
	statusBar: [
		{
			id: "main",
			label: "주소",
			Popup: ({ api }) => <Button onClick={() => api.insertBodyBlocks([line("link", ADDRESS)])}>주소 넣기</Button>,
		},
	],
});

export const InsertedSlashOpensNoMenu: Story = {
	name: "ADM-EDT-58 플러그인이 넣은 글이 /로 끝나도 슬래시 메뉴가 열리지 않는다",
	render: editor([addressPlugin], ENTRY_ID),
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.lastElementChild);
		await openPopup("주소");
		const lines = () => [...body.querySelectorAll("p")].map((each) => each.textContent);
		const menu = () => screen.queryByRole("listbox");
		const painted = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 50)));
		await press("주소 넣기");
		await painted();
		await userEvent.keyboard("{Enter}");
		// ADM-EDT-58.1
		expect([menu(), lines().filter((each) => each === ADDRESS)]).toEqual([null, [ADDRESS]]);

		await press("주소 넣기");
		await userEvent.keyboard("a");
		await painted();
		// ADM-EDT-58.2
		expect([menu(), lines().includes(`${ADDRESS}a`)]).toEqual([null, true]);

		await press("주소 넣기");
		await userEvent.keyboard("/");
		// ADM-EDT-58.3
		expect(await screen.findByRole("listbox", { name: "블록 넣기" })).toBeVisible();
	},
};

const leaving = (() => {
	const seen: { told: [string, string][]; release: () => void } = { told: [], release: () => undefined };
	const plugin = defineAdminPlugin({
		name: "leaving",
		onEntryCreated: (_api, { editorSessionId }) => void seen.told.push(["created", editorSessionId]),
		onEditorSessionEnd: (_api, { editorSessionId }) => void seen.told.push(["ended", editorSessionId]),
	});
	const makeClient = (): AdminClient => {
		const base = seedFixtures();
		const held = new Promise<void>((resolve) => {
			seen.release = resolve;
		});
		return {
			...base,
			entries: {
				...base.entries,
				create: async (input) => {
					await held;
					return base.entries.create(input);
				},
			},
		};
	};
	const Editor = editor([plugin], "new", makeClient);
	function Scene() {
		const [open, setOpen] = useState(true);
		const [screenOf] = useState(() => <Editor />);
		return open ? (
			<>
				<Button onClick={() => setOpen(false)}>떠나기</Button>
				{screenOf}
			</>
		) : null;
	}
	return { seen, render: () => <Scene /> };
})();

export const LeavingIsToldAfterFirstSave: Story = {
	name: "ADM-EDT-59 편집 화면을 떠나면 보내던 첫 저장까지 끝난 뒤 플러그인에 한 번 알린다",
	beforeEach: () => {
		leaving.seen.told = [];
	},
	render: leaving.render,
	play: async ({ canvasElement }) => {
		await userEvent.type(await titleBox(), "떠나며 저장한 글");
		await pressSave(canvasElement);
		await press("떠나기");
		await new Promise((resolve) => setTimeout(resolve, 50));
		// ADM-EDT-59.1
		expect(leaving.seen.told).toEqual([]);
		leaving.seen.release();
		await waitFor(() => {
			if (leaving.seen.told.length < 2) throw new Error("아직 알리지 않았다");
		});
		const name = leaving.seen.told[0]?.[1];
		// ADM-EDT-59.2
		expect(leaving.seen.told).toEqual([
			["created", name],
			["ended", name],
		]);
	},
};

const placementBody: Block[] = [
	line("code", "const value = 42;", "codeBlock", { language: "javascript" }),
	{ id: "image", type: "image", attrs: { mediaId: COVER_ID, alt: "원래 이미지" } },
	{ id: "text", type: "paragraph", content: [text("abcdef"), { type: "footnoteRef", id: "note" }] },
	{ id: "blank", type: "paragraph", content: [] },
	line("note", "원래 각주", "footnote"),
];
const placementInsert: Block[] = [
	{ id: "code", type: "paragraph", content: [text("추가 문장"), { type: "footnoteRef", id: "note" }] },
	line("image", ADDRESS),
	line("note", "추가 각주", "footnote"),
];
const placementPlugin = defineAdminPlugin({
	name: "placement",
	statusBar: [
		{
			id: "main",
			label: "본문 삽입",
			Popup: ({ api }) => <Button onClick={() => api.insertBodyBlocks(placementInsert)}>본문 넣기</Button>,
		},
	],
});

const blockText = (block: Block) =>
	block.content?.flatMap((inline) => (inline.type === "text" ? [inline.text] : [])).join("");

export const PluginInsertionKeepsBlocks: Story = {
	name: "ADM-EDT-75 플러그인 본문 삽입은 기존 블록을 쪼개거나 지우지 않고 공용 삽입 위치를 따른다",
	render: editor([placementPlugin], DRAFT_ID, () =>
		seedFixtures((fixtures) => {
			const entry = fixtures.entries.find(({ id }) => id === DRAFT_ID);
			if (entry) entry.body = { blocks: placementBody };
		}),
	),
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const instance = editorOf(body);
		const original = instance.state.doc;
		const source = tiptapToDoc(instance.state.doc.toJSON() as TiptapDoc).blocks;
		const originalIds = new Set(source.map(({ id }) => id));
		const snapshot = () => {
			const blocks = tiptapToDoc(instance.state.doc.toJSON() as TiptapDoc).blocks;
			const added = blocks.filter(({ id }) => !originalIds.has(id));
			const first = added.find((block) => blockText(block) === "추가 문장");
			const address = added.find((block) => blockText(block)?.startsWith(ADDRESS));
			const note = added.find((block) => block.type === "footnote" && blockText(block) === "추가 각주");
			const rawIds: string[] = [];
			instance.state.doc.descendants((node) => {
				if (typeof node.attrs.blockId === "string") rawIds.push(node.attrs.blockId);
			});
			return {
				kept: blocks.filter(({ id }) => originalIds.has(id)),
				order: blocks
					.filter(({ type }) => type !== "footnote")
					.map(({ id }) => (id === first?.id ? "added-first" : id === address?.id ? "added-address" : id)),
				fresh:
					added.length === 3 &&
					rawIds.length === new Set(rawIds).size &&
					first?.content?.some((inline) => inline.type === "footnoteRef" && inline.id === note?.id) === true,
				address: address && blockText(address),
			};
		};
		const at = (id: string) => {
			let pos = -1;
			instance.state.doc.descendants((node, offset) => {
				if (node.attrs.blockId === id) pos = offset;
			});
			if (pos < 0) throw new Error("블록을 찾지 못했다");
			return pos;
		};
		const insert = async () => {
			if (!screen.queryByRole("button", { name: "본문 넣기" })) await openPopup("본문 삽입");
			await press("본문 넣기");
			await focusReturns(body);
			return snapshot();
		};
		const restored: boolean[] = [];
		const undo = () => {
			instance.commands.undo();
			restored.push(instance.state.doc.eq(original));
		};
		const code = [];
		for (const offset of [0, 6, "const value = 42;".length]) {
			instance.commands.setTextSelection(at("code") + 1 + offset);
			code.push(await insert());
			undo();
		}
		instance.commands.setNodeSelection(at("image"));
		const image = await insert();
		undo();
		const paragraph = at("text") + 1;
		instance.commands.setTextSelection({ from: paragraph + 2, to: paragraph + 4 });
		const range = await insert();
		undo();
		instance.commands.setTextSelection(at("blank") + 1);
		await insert();
		await userEvent.keyboard("a");
		const blank = snapshot();

		// ADM-EDT-75.1
		expect(code.map(({ kept, order }) => ({ kept, order }))).toEqual(
			Array.from({ length: 3 }, () => ({
				kept: source,
				order: ["code", "added-first", "added-address", "image", "text", "blank"],
			})),
		);
		// ADM-EDT-75.2
		expect([image, range].map(({ kept, order }) => ({ kept, order }))).toEqual([
			{ kept: source, order: ["code", "added-first", "added-address", "image", "text", "blank"] },
			{ kept: source, order: ["code", "image", "text", "added-first", "added-address", "blank"] },
		]);
		// ADM-EDT-75.3
		expect({ fresh: [...code, image, range, blank].map(({ fresh }) => fresh), restored }).toEqual({
			fresh: Array(6).fill(true),
			restored: Array(5).fill(true),
		});
		// ADM-EDT-75.4
		expect({ kept: blank.kept, order: blank.order, address: blank.address }).toEqual({
			kept: source.filter(({ id }) => id !== "blank"),
			order: ["code", "image", "text", "added-first", "added-address"],
			address: `${ADDRESS}a`,
		});
	},
};
