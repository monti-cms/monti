import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { expect, waitFor, within } from "storybook/test";
import type { Block } from "../data/types.ts";
import { idOf } from "../fixtures/builders.ts";
import { EditorPage } from "../pages/editor/index.ts";
import { createMemoryClient, memoryTransport } from "../shared/api/memory-client.ts";
import { AdminClientProvider, createAdminQueryClient } from "../shared/api/provider.tsx";
import { type AdminAt, catalogDefaults } from "./admin-story-host.tsx";

const POST_FIRST = idOf(1, 1);
const POST_RICH = idOf(1, 13);
const TAG_TRANSLATED = idOf(1, 2001);
const TAG_UNTRANSLATED = idOf(1, 2002);

const text = (value: string) => ({ type: "text" as const, text: value });
const para = (id: string, value: string): Block => ({ id, type: "paragraph", content: [text(value)] });
const heading = (id: string, level: 2 | 3, value: string): Block => ({
	id,
	type: "heading",
	attrs: { level },
	content: [text(value)],
});
const codeBlock = (id: string, language: string, value: string): Block => ({
	id,
	type: "codeBlock",
	attrs: { language },
	content: [text(value)],
});

/** 보통 길이의 한·영 번역 글에 5종 블록 상태와 필드 원문 상태를 모두 담은 카탈로그 전용 화면. */
function NormalAllStatesTranslation() {
	const [locale, setLocale] = useState("en");
	const [session] = useState(() => {
		const client = createMemoryClient({ scenario: "default" });
		const sourceBlocks: Block[] = [
			heading("ko-h2", 2, "구조를 다시 설계한 이유"),
			para("ko-p-changed", "새 편집기는 원문과 번역을 나란히 두고, 원문이 바뀐 곳만 왼쪽 표시로 알려 줍니다."),
			{
				id: "ko-quote",
				type: "quote",
				children: [para("ko-quote-p", "인용 문단은 왼쪽 세로선과 흐린 톤을 에디터와 똑같이 유지합니다.")],
			},
			codeBlock("ko-code", "ts", 'export const locales = ["ko", "en", "ja"] as const;'),
			para("ko-p-seen", "번역이 끝난 문단은 조용한 확인 표시만 남아 글 읽기를 방해하지 않습니다."),
			para(
				"ko-p-unseen",
				"새로 덧붙인 마지막 문단입니다. 왼쪽 연결 단추를 눌러 오른쪽 블록을 클릭해 연결할 수 있습니다.",
			),
		];
		const enBlocks: Block[] = [
			heading("en-h2", 2, "Why we redesigned the structure"),
			para(
				"en-p-changed",
				"The editor places the source and translation side by side and highlights changed blocks on the left.",
			),
			para("en-orphan", "Launch discount event runs through the end of August."),
			para(
				"en-p-seen",
				"Finished paragraphs stay quiet with a subtle check mark so reading the draft feels calm and uninterrupted.",
			),
		];
		client.updateSnapshot((prev) => ({
			...prev,
			entries: prev.entries.map((item) =>
				item.id !== POST_FIRST
					? item
					: {
							...item,
							locales: { ko: "changed", en: "draft", ja: "published" },
							fields: {
								...item.fields,
								title: "블로그를 다시 만든 이유",
								summary: "원문과 번역을 나란히 두고 바뀐 블록만 차분히 확인하는 편집기 설계 기록입니다.",
								cover: idOf(3, 1),
								tags: [TAG_TRANSLATED, TAG_UNTRANSLATED],
							},
							body: { blocks: sourceBlocks },
						},
			),
			translations: {
				...prev.translations,
				[POST_FIRST]: {
					en: {
						slug: "why-i-rebuilt",
						fields: {
							title: "Why I rebuilt the blog",
							summary: "Design notes on a calm side-by-side translation editor.",
							cover: idOf(3, 1),
							tags: [TAG_TRANSLATED],
						},
						body: { blocks: enBlocks },
					},
					ja: {
						slug: "why-i-rebuilt-ja",
						fields: {
							title: "ブログを作り直した理由",
							summary: "原文と翻訳を並べて確認するエディタの設計記録です。",
							cover: idOf(3, 1),
							tags: [TAG_TRANSLATED],
						},
						body: { blocks: [para("ja-1", "新しいエディタは原文と翻訳を並べて表示します。")] },
					},
				},
			},
			translationSeen: {
				...prev.translationSeen,
				[POST_FIRST]: {
					en: {
						fields: {
							title: "블로그를 새로 만든 이유",
							summary: "편집기 설계 기록입니다.",
							cover: idOf(3, 2),
							tags: [TAG_TRANSLATED],
						},
						blocks: {
							"ko-h2": { link: "en-h2", seen_value: structuredClone(sourceBlocks[0]) },
							"ko-p-changed": {
								link: "en-p-changed",
								seen_value: para("ko-p-changed", "편집기는 원문과 번역을 나란히 두고 바뀐 곳을 알려 줍니다."),
							},
							"ko-deleted-event": {
								link: "en-orphan",
								seen_value: para("ko-deleted-event", "8월 말까지 진행되는 오픈 기념 할인 이벤트 안내입니다."),
							},
							"ko-code": { exclude: true, seen_value: structuredClone(sourceBlocks[3]) },
							"ko-p-seen": { link: "en-p-seen", seen_value: structuredClone(sourceBlocks[4]) },
						},
					},
				},
			},
		}));
		return { client, queryClient: createAdminQueryClient() };
	});

	return (
		<QueryClientProvider client={session.queryClient}>
			<AdminClientProvider client={session.client} transport={memoryTransport}>
				<div className="flex h-screen bg-frame font-sans text-ink">
					<div className="flex min-w-0 flex-1 flex-col overflow-hidden">
						<EditorPage
							collection="posts"
							id={POST_FIRST}
							locale={locale}
							onBack={() => undefined}
							onOpenEntry={(next) => {
								if (next.locale) setLocale(next.locale);
							}}
						/>
					</div>
				</div>
			</AdminClientProvider>
		</QueryClientProvider>
	);
}

const meta = {
	title: "Catalog/Translation",
	...catalogDefaults,
} satisfies Meta<typeof AdminAt>;
export default meta;

type Story = StoryObj<typeof meta>;

async function findTranslationPanes(canvas: {
	findByRole: (role: string, options: { name: string }, wait?: { timeout: number }) => Promise<HTMLElement>;
}) {
	return [
		await canvas.findByRole("textbox", { name: "본문" }, { timeout: 5000 }),
		await canvas.findByRole("complementary", { name: "원문" }),
	] as const;
}

export const NormalAllStates: Story = {
	name: "일반 데이터 · 5종 상태 한눈에 보기 (확인함 · 바뀜 · 원문 삭제 · 번역 안 함 · 미확인)",
	args: { hash: `#/c/posts/${POST_FIRST}?locale=en` },
	render: () => <NormalAllStatesTranslation />,
	play: async ({ canvas }) => {
		await canvas.findByRole("textbox", { name: "본문" }, { timeout: 5000 });
		const source = await canvas.findByRole("complementary", { name: "원문" });
		await waitFor(() => expect(within(source).getAllByRole("button", { name: "바뀜" }).length).toBeGreaterThan(0));
	},
};

export const ExtremeAllStates: Story = {
	name: "극단 데이터 · 모든 블록과 5종 상태 · 18개 언어",
	args: { hash: `#/c/posts/${POST_FIRST}?locale=en`, scenario: "extreme" },
	parameters: { layoutLint: { maxFontSizes: 8 } },
	play: async ({ canvas }) => {
		const [body, source] = await findTranslationPanes(canvas);
		await expect(body).toBeVisible();
		await expect(source).toBeVisible();
	},
};

export const UntranslatedEntry: Story = {
	name: "번역 없는 글 · 번역 시작하기",
	args: { hash: `#/c/posts/${POST_FIRST}?locale=en` },
	play: async ({ canvas }) => {
		await expect(await canvas.findByRole("button", { name: "번역 시작하기" }, { timeout: 5000 })).toBeVisible();
	},
};

export const PublishedTranslation: Story = {
	name: "발행된 번역 · 리치 본문",
	args: { hash: `#/c/posts/${POST_RICH}?locale=en` },
	parameters: { layoutLint: { maxFontSizes: 8 } },
	play: async ({ canvas }) => {
		const [body] = await findTranslationPanes(canvas);
		await expect(body).toBeVisible();
	},
};

export const SidePanelTranslated: Story = {
	name: "사이드 패널 번역 · 태그 (본문 없음)",
	args: { hash: `#/c/tags?locale=en&entry=${TAG_TRANSLATED}` },
	play: async ({ canvas }) => {
		await expect(await canvas.findByRole("textbox", { name: "이름" }, { timeout: 5000 })).toBeVisible();
	},
};

export const SidePanelUntranslated: Story = {
	name: "사이드 패널 · 번역 없는 태그",
	args: { hash: `#/c/tags?locale=en&entry=${TAG_UNTRANSLATED}` },
	play: async ({ canvas }) => {
		await expect(await canvas.findByRole("button", { name: "번역 시작하기" }, { timeout: 5000 })).toBeVisible();
	},
};
