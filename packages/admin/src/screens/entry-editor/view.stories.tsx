import { MontiLauncher, Tooltip } from "@monti-cms/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn } from "storybook/test";
import { blockText, editorBlocks, latestOf, titleOf, withText } from "../../app/demo.tsx";
import type { Block } from "../../data/types.ts";
import { fixturesOf } from "../../fixtures/scenarios.ts";
import { EntryEditorView, type EntrySettings } from "./view.tsx";

const fixtures = fixturesOf("default");
const entry = fixtures.entries[0];
if (entry === undefined) throw new Error("첫 글이 있어야 한다");
const original = entry.body?.blocks ?? [];
const firstParagraph = original.find((block) => block.type === "paragraph");

const SETTINGS: EntrySettings = {
	slug: "post-1",
	cover: { url: fixtures.media[0]?.url ?? "", name: "cover-spring.jpg" },
	summary: "Monti를 시작하며에 대한 짧은 요약",
	summaryAi: true,
	folder: "root",
	author: "p1",
	tags: [
		{ id: "t1", name: "안내" },
		{ id: "t2", name: "기술", ai: true },
	],
	seoTitle: "Monti를 시작하며",
	seoDescription: "Monti를 시작하며에 대한 짧은 요약",
	hidden: false,
};

const launcher = (
	<Tooltip label="Monti AI · ⌘J">
		<MontiLauncher size="lg" badgeCount={1} />
	</Tooltip>
);

/** 편집 화면 하나: 제목 · 본문 · 모드 · 패널 · 제안을 스스로 쥔다. */
function EditorStory({
	startMode,
	settingsOpen: startOpen,
	conflict: startConflict,
}: {
	startMode: "edit" | "preview";
	settingsOpen: boolean;
	conflict: boolean;
}) {
	const [title, setTitle] = useState(titleOf(entry));
	const [blocks, setBlocks] = useState<Block[]>(original);
	const [mode, setMode] = useState(startMode);
	const [open, setOpen] = useState(startOpen);
	const [settings, setSettings] = useState(SETTINGS);
	const [pending, setPending] = useState(firstParagraph !== undefined);
	const [conflict, setConflict] = useState(startConflict);
	const [toast, setToast] = useState<string | undefined>(undefined);
	const after = `${firstParagraph ? blockText(firstParagraph) : ""} 처음 읽는 사람도 따라올 수 있게 차근차근 적었습니다.`;
	return (
		<div className="flex h-screen bg-surface-0 font-sans text-ink">
			<div className="flex min-w-0 flex-1 flex-col overflow-hidden">
				<EntryEditorView
					title={title}
					onTitleChange={setTitle}
					status="changed"
					savedHint="저장됨"
					locales={[
						{ code: "ko", label: "한국어", status: "changed" },
						{ code: "en", label: "English", status: "published" },
						{ code: "ja", label: "日本語", status: "draft" },
						{ code: "de", label: "Deutsch", status: "changed" },
					]}
					locale="ko"
					onLocaleChange={fn()}
					onAddLocale={fn()}
					blocks={editorBlocks(blocks)}
					onBlockChange={(id, text) =>
						setBlocks((prev) => prev.map((block) => (block.id === id ? withText(block, text) : block)))
					}
					preview={{ blocks }}
					media={fixtures.media}
					mode={mode}
					onModeChange={setMode}
					settingsOpen={open}
					onSettingsOpenChange={setOpen}
					settings={settings}
					onSettingsChange={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
					folderOptions={[
						{ value: "root", label: "폴더 밖" },
						{ value: "f1", label: "안내" },
					]}
					authorOptions={[
						{ value: "p1", label: "김하늘" },
						{ value: "p2", label: "이도윤" },
					]}
					onCoverChange={fn()}
					suggestion={
						pending && firstParagraph
							? { blockId: firstParagraph.id, label: "본문 문단", before: blockText(firstParagraph), after }
							: undefined
					}
					onSuggestionApply={() => {
						setBlocks((prev) =>
							prev.map((block) => (block.id === firstParagraph?.id ? withText(block, after) : block)),
						);
						setPending(false);
						setToast("AI 제안을 적용했어요");
					}}
					onSuggestionReject={() => setPending(false)}
					conflict={conflict ? { mine: { blocks }, latest: latestOf({ blocks: original }) } : undefined}
					onConflictOpen={() => setConflict(true)}
					onConflictResolve={() => setConflict(false)}
					onPublish={fn()}
					onRevert={fn()}
					onBack={fn()}
					toast={toast}
					headerEnd={launcher}
				/>
			</div>
		</div>
	);
}

/** 글 편집 화면: 가운데 본문 칸과 따로 여닫는 `글 설정` 패널, 여백의 AI 제안, 미리보기, 동시 수정 충돌 비교. */
const meta = {
	title: "Screens/Entry editor",
	component: EditorStory,
	args: { startMode: "edit", settingsOpen: true, conflict: false },
	argTypes: { startMode: { control: "inline-radio", options: ["edit", "preview"] } },
} satisfies Meta<typeof EditorStory>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const ApplySuggestion: Story = {
	name: "AI 제안 적용",
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "적용" }));
		await expect(canvas.getByRole("status")).toHaveTextContent("AI 제안을 적용했어요");
	},
};

export const SettingsClosed: Story = {
	name: "글 설정 닫힘",
	args: { settingsOpen: false },
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: "글 설정" })).toHaveAttribute("aria-pressed", "false");
	},
};

export const Preview: Story = { name: "미리보기", args: { startMode: "preview" } };
export const Conflict: Story = { name: "충돌 비교", args: { conflict: true } };
