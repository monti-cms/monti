import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { configure, expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Schema } from "../../../data/types.ts";
import { createPendingGate } from "../../../fixtures/story-helpers.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { createMemoryClient } from "../../../shared/api/memory-client.ts";
import { SettingsStoryHost } from "./settings-story-host.tsx";

// 개발 서버 컬렉션 · 필드 · 조건부 하위 필드 편집 스토리 (`ADM-SET-45..56`, `58..61`, `70..77`, `79..82`).

configure({ asyncUtilTimeout: 5000 });

const meta = {
	title: "Tests/Pages/SettingsCollections",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;
type SchemaUpdateCall = Parameters<AdminClient["schema"]["update"]>[0];

function baseCollectionsSchema(): Schema {
	return {
		locales: ["ko", "en"],
		collections: {
			posts: {
				label: "글",
				description: "초기 설명",
				body: true,
				fields: {
					title: { type: "text", label: "제목", required: true, max: 80 },
					summary: { type: "text", label: "요약" },
					tags: { type: "relation", label: "태그", to: "tags", many: true },
				},
			},
			tags: {
				label: "태그",
				body: false,
				fields: { name: { type: "text", label: "이름", required: true } },
			},
		},
	};
}

function conditionalHeroSchema(withCaption = false): Schema {
	const base = baseCollectionsSchema();
	base.collections.posts.fields.hero = {
		type: "conditional",
		label: "히어로",
		options: {
			image: {
				fields: withCaption
					? {
							cover: { type: "media", label: "대표 이미지" },
							caption: { type: "text", label: "설명" },
						}
					: { cover: { type: "media", label: "대표 이미지" } },
			},
			quote: { fields: { quoteText: { type: "text", label: "인용문" } } },
		},
	};
	return base;
}

function createDevSchemaClient(
	schema: Schema,
	onUpdate?: (input: SchemaUpdateCall) => Promise<void> | void,
	onGet?: () => void,
) {
	const client = createMemoryClient({ dev: true });
	client.updateSnapshot((prev) => ({ ...prev, schema: structuredClone(schema) }));
	const origUpdate = client.schema.update;
	client.schema.update = async (input) => {
		if (onUpdate) await onUpdate(structuredClone(input));
		return origUpdate(input);
	};
	if (onGet) {
		const origGet = client.schema.get;
		client.schema.get = async (input) => {
			const res = await origGet(input);
			onGet();
			return res;
		};
	}
	return client;
}

function CollectionsSpyHost({
	schema,
	onUpdate,
	onGet,
	onClient,
	initialTab = "collections",
}: {
	schema: () => Schema;
	onUpdate?: (input: SchemaUpdateCall) => Promise<void> | void;
	onGet?: () => void;
	onClient?: (client: ReturnType<typeof createMemoryClient>) => void;
	initialTab?: "collections" | "languages";
}) {
	const [client] = useState(() => {
		const next = createDevSchemaClient(schema(), onUpdate, onGet);
		onClient?.(next);
		return next;
	});
	return <SettingsStoryHost initialTab={{ kind: "builtin", tab: initialTab }} client={client} />;
}

async function selectOption(dialog: HTMLElement, triggerName: string, optionName: string) {
	await userEvent.click(within(dialog).getByRole("combobox", { name: triggerName }));
	await userEvent.click(await screen.findByRole("option", { name: optionName }));
}

async function openRowMenu(canvas: ReturnType<typeof within>, fieldName: string, itemName: string) {
	await userEvent.click(await canvas.findByRole("button", { name: `${fieldName} 더 보기` }));
	await userEvent.click(await screen.findByRole("menuitem", { name: itemName }));
}

function notesSchema(): Schema {
	const schema = baseCollectionsSchema();
	schema.collections.notes = { label: "메모", body: false, fields: {} };
	return schema;
}

async function openBodyOffConfirm(canvas: ReturnType<typeof within>) {
	await userEvent.click(await canvas.findByRole("button", { name: "수정" }));
	const dialog = await screen.findByRole("dialog");
	await userEvent.click(within(dialog).getByRole("switch", { name: "본문 사용" }));
	await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
	return { dialog, confirm: await screen.findByRole("alertdialog") };
}

async function openBranchRemoveConfirm(canvas: ReturnType<typeof within>) {
	await openRowMenu(canvas, "hero", "수정");
	const dialog = await screen.findByRole("dialog");
	const branchesInput = within(dialog).getByRole("textbox", { name: /분기 목록/ });
	await userEvent.clear(branchesInput);
	await userEvent.type(branchesInput, "image");
	await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
	return { dialog, confirm: await screen.findByRole("alertdialog") };
}

async function fillBasicField(canvas: ReturnType<typeof within>, typeLabel: string, key: string, label: string) {
	await userEvent.click(await canvas.findByRole("button", { name: "필드 추가" }));
	const dialog = await screen.findByRole("dialog");
	await selectOption(dialog, "종류", typeLabel);
	await userEvent.type(within(dialog).getByRole("textbox", { name: "필드 키" }), key);
	await userEvent.type(within(dialog).getByRole("textbox", { name: "이름" }), label);
	return dialog;
}

function rowKeysOf(table: HTMLElement): string[] {
	return [...table.querySelectorAll("tbody tr td:nth-child(2)")].map((cell) => cell.textContent?.trim() ?? "");
}

function rowTextForKey(table: HTMLElement, key: string): string {
	const row = [...table.querySelectorAll("tbody tr")].find(
		(tr) => tr.querySelector("td:nth-child(2)")?.textContent?.trim() === key,
	);
	return row?.textContent ?? "";
}

let set45Calls: SchemaUpdateCall[] = [];
export const AdmSet45: Story = {
	name: "ADM-SET-45 개발 서버의 컬렉션 탭에서 새 컬렉션을 추가하면 서버에 저장되고 새 컬렉션이 선택된다",
	render: () => {
		const [client] = useState(() => {
			set45Calls = [];
			return createDevSchemaClient(baseCollectionsSchema(), (input) => {
				set45Calls.push(input);
			});
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "collections" }} client={client} />;
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "컬렉션 추가" }));
		const dialog = await screen.findByRole("dialog");
		await userEvent.type(within(dialog).getByRole("textbox", { name: "컬렉션 키" }), "notes");
		await userEvent.type(within(dialog).getByRole("textbox", { name: "이름" }), "메모");
		await userEvent.type(within(dialog).getByRole("textbox", { name: "설명" }), "짧은 기록");
		await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));
		// ADM-SET-45.1
		await waitFor(() =>
			expect([
				set45Calls.length,
				set45Calls[0]?.locales,
				set45Calls[0]?.collections?.notes?.label,
				Object.keys(set45Calls[0]?.expected?.collections ?? {}),
			]).toEqual([1, undefined, "메모", ["posts", "tags"]]),
		);
		// ADM-SET-45.2
		await waitFor(() =>
			expect([
				canvas.getByText("짧은 기록").textContent,
				canvas.getByText("본문").textContent,
				canvas.getByText("필드 0개").textContent,
			]).toEqual(["짧은 기록", "본문", "필드 0개"]),
		);
		// ADM-SET-45.3
		expect(await canvas.findByText("설정을 저장했어요")).toBeVisible();
	},
};

let set46Calls: SchemaUpdateCall[] = [];
export const AdmSet46: Story = {
	name: "ADM-SET-46 개발 서버의 컬렉션 탭에서 현재 컬렉션의 이름과 설명을 수정해 저장한다",
	render: () => {
		set46Calls = [];
		return (
			<CollectionsSpyHost
				schema={baseCollectionsSchema}
				onUpdate={(input) => {
					set46Calls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "수정" }));
		const dialog = await screen.findByRole("dialog");
		const keyInput = within(dialog).getByRole("textbox", { name: "컬렉션 키" });
		// ADM-SET-46.1
		expect([keyInput.hasAttribute("readonly") || keyInput.hasAttribute("disabled"), keyInput]).toEqual([
			true,
			expect.objectContaining({ value: "posts" }),
		]);
		const nameInput = within(dialog).getByRole("textbox", { name: "이름" });
		const descInput = within(dialog).getByRole("textbox", { name: "설명" });
		await userEvent.clear(nameInput);
		await userEvent.type(nameInput, "아티클");
		await userEvent.clear(descInput);
		await userEvent.type(descInput, "긴 글 모음");
		await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
		// ADM-SET-46.2
		await waitFor(() =>
			expect([
				set46Calls.length,
				set46Calls[0]?.locales,
				set46Calls[0]?.collections?.posts?.label,
				set46Calls[0]?.collections?.posts?.description,
				set46Calls[0]?.expected?.collections?.posts?.label,
			]).toEqual([1, undefined, "아티클", "긴 글 모음", "글"]),
		);
		// ADM-SET-46.3
		await waitFor(() =>
			expect([
				canvas.getByRole("heading", { name: "아티클" }).textContent,
				canvas.getByText("긴 글 모음").textContent,
			]).toEqual(["아티클", "긴 글 모음"]),
		);
	},
};

let set70Calls: SchemaUpdateCall[] = [];
export const AdmSet70: Story = {
	name: "ADM-SET-70 개발 서버의 컬렉션 수정에서 본문 사용을 끄면 본문 삭제 확인 대화창을 거쳐 저장한다",
	render: () => {
		set70Calls = [];
		return (
			<CollectionsSpyHost
				schema={baseCollectionsSchema}
				onUpdate={(input) => {
					set70Calls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		const { confirm } = await openBodyOffConfirm(canvas);
		// ADM-SET-70.1
		expect([within(confirm).getByText(/본문 데이터가 모두 삭제돼요/).textContent !== "", set70Calls.length]).toEqual([
			true,
			0,
		]);
		await userEvent.click(within(confirm).getByRole("button", { name: "본문 끄기" }));
		// ADM-SET-70.2
		await waitFor(() =>
			expect([set70Calls[0]?.collections?.posts?.body, set70Calls[0]?.expected?.collections?.posts?.body]).toEqual([
				false,
				true,
			]),
		);
		// ADM-SET-70.3
		expect(await canvas.findByText("필드 전용")).toBeVisible();
	},
};

let set80Calls = 0;
export const AdmSet80: Story = {
	name: "ADM-SET-80 개발 서버의 컬렉션 수정에서 본문 삭제 확인 대화창에서 취소하면 본문 사용이 그대로 남는다",
	render: () => {
		set80Calls = 0;
		return (
			<CollectionsSpyHost
				schema={baseCollectionsSchema}
				onUpdate={() => {
					set80Calls += 1;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		const { dialog, confirm } = await openBodyOffConfirm(canvas);
		await userEvent.click(within(confirm).getByRole("button", { name: "취소" }));
		await userEvent.click(within(dialog).getByRole("button", { name: "취소" }));
		// ADM-SET-80.1
		expect(set80Calls).toBe(0);
		// ADM-SET-80.2
		expect(await canvas.findByText("본문")).toBeVisible();
	},
};

let set77Calls = 0;
export const AdmSet77: Story = {
	name: "ADM-SET-77 컬렉션 대화창에서 취소를 누르면 초안을 버리고 다시 열었을 때 비어 있다",
	render: () => {
		const [client] = useState(() => {
			set77Calls = 0;
			return createDevSchemaClient(baseCollectionsSchema(), () => {
				set77Calls += 1;
			});
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "collections" }} client={client} />;
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "컬렉션 추가" }));
		const firstDialog = await screen.findByRole("dialog");
		await userEvent.type(within(firstDialog).getByRole("textbox", { name: "컬렉션 키" }), "drafts");
		await userEvent.type(within(firstDialog).getByRole("textbox", { name: "이름" }), "임시");
		await userEvent.click(within(firstDialog).getByRole("button", { name: "취소" }));
		// ADM-SET-77.1
		expect(set77Calls).toBe(0);
		// ADM-SET-77.2
		expect(canvas.queryByRole("button", { name: /임시/ })).toBeNull();
		await userEvent.click(canvas.getByRole("button", { name: "컬렉션 추가" }));
		const reopened = await screen.findByRole("dialog");
		// ADM-SET-77.3
		expect([
			(within(reopened).getByRole("textbox", { name: "컬렉션 키" }) as HTMLInputElement).value,
			(within(reopened).getByRole("textbox", { name: "이름" }) as HTMLInputElement).value,
		]).toEqual(["", ""]);
	},
};

let set47Calls = 0;
export const AdmSet47: Story = {
	name: "ADM-SET-47 개발 서버의 컬렉션 탭에서 컬렉션 삭제 확인 대화창에서 취소하면 컬렉션이 그대로 남는다",
	render: () => {
		set47Calls = 0;
		return (
			<CollectionsSpyHost
				schema={notesSchema}
				onUpdate={() => {
					set47Calls += 1;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: /^메모/ }));
		await userEvent.click(canvas.getByRole("button", { name: "삭제" }));
		await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "취소" }));
		// ADM-SET-47.1
		expect(set47Calls).toBe(0);
		// ADM-SET-47.2
		expect(canvas.getByRole("heading", { name: "메모" })).toBeVisible();
	},
};

let set48Calls: SchemaUpdateCall[] = [];
export const AdmSet48: Story = {
	name: "ADM-SET-48 개발 서버의 컬렉션 탭에서 참조되지 않는 컬렉션 삭제를 승인하면 컬렉션이 제거된다",
	render: () => {
		set48Calls = [];
		return (
			<CollectionsSpyHost
				schema={notesSchema}
				onUpdate={(input) => {
					set48Calls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: /^메모/ }));
		await userEvent.click(canvas.getByRole("button", { name: "삭제" }));
		const confirm = await screen.findByRole("alertdialog");
		// ADM-SET-48.1
		expect([within(confirm).getByText(/모든 글이 영구적으로 삭제/).textContent !== "", set48Calls.length]).toEqual([
			true,
			0,
		]);
		await userEvent.click(within(confirm).getByRole("button", { name: "삭제" }));
		// ADM-SET-48.2
		await waitFor(() =>
			expect([
				Object.keys(set48Calls[0]?.collections ?? {}),
				Object.keys(set48Calls[0]?.expected?.collections ?? {}),
			]).toEqual([
				["posts", "tags"],
				["posts", "tags", "notes"],
			]),
		);
		// ADM-SET-48.3
		await waitFor(() =>
			expect([
				canvas.queryByRole("button", { name: /^메모/ }),
				canvas.getByRole("heading", { name: "글" }).textContent,
			]).toEqual([null, "글"]),
		);
	},
};

let set49Calls: SchemaUpdateCall[] = [];
export const AdmSet49: Story = {
	name: "ADM-SET-49 개발 서버의 컬렉션 탭에서 새 최상위 필드를 추가하면 서버에 저장되고 표에 표시된다",
	render: () => {
		set49Calls = [];
		return (
			<CollectionsSpyHost
				schema={baseCollectionsSchema}
				onUpdate={(input) => {
					set49Calls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		const dialog = await fillBasicField(canvas, "선택", "category", "분류");
		await userEvent.click(within(dialog).getByRole("switch", { name: "필수 입력" }));
		await userEvent.type(within(dialog).getByRole("textbox", { name: /선택지/ }), "소식, 안내");
		await userEvent.click(within(dialog).getByRole("switch", { name: "여러 개 허용" }));
		await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));
		// ADM-SET-49.1
		await waitFor(() =>
			expect([
				set49Calls[0]?.collections?.posts?.fields.category,
				Object.keys(set49Calls[0]?.expected?.collections?.posts?.fields ?? {}),
			]).toEqual([
				{
					type: "select",
					label: "분류",
					description: undefined,
					required: true,
					options: ["소식", "안내"],
					many: true,
				},
				["title", "summary", "tags"],
			]),
		);
		await waitFor(() => {
			const rowText = rowTextForKey(canvas.getByRole("table"), "category");
			// ADM-SET-49.2
			expect(
				rowText.includes("분류") &&
					rowText.includes("선택") &&
					rowText.includes("필수") &&
					rowText.includes("소식, 안내 (여러 개)"),
			).toBe(true);
		});
		// ADM-SET-49.3
		expect(await canvas.findByText("설정을 저장했어요")).toBeVisible();
	},
};

let set50Calls: SchemaUpdateCall[] = [];
export const AdmSet50: Story = {
	name: "ADM-SET-50 개발 서버의 컬렉션 탭에서 기존 최상위 텍스트 필드의 속성을 수정하면 서버에 저장되고 표에 반영된다",
	render: () => {
		set50Calls = [];
		return (
			<CollectionsSpyHost
				schema={baseCollectionsSchema}
				onUpdate={(input) => {
					set50Calls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await openRowMenu(canvas, "title", "수정");
		const dialog = await screen.findByRole("dialog");
		const keyInput = within(dialog).getByRole("textbox", { name: "필드 키" });
		const typeTrigger = within(dialog).getByRole("combobox", { name: "종류" });
		// ADM-SET-50.1
		expect([
			keyInput.hasAttribute("disabled") || keyInput.hasAttribute("readonly"),
			typeTrigger.hasAttribute("disabled") || typeTrigger.getAttribute("aria-disabled") === "true",
		]).toEqual([true, true]);
		const nameInput = within(dialog).getByRole("textbox", { name: "이름" });
		const maxInput = within(dialog).getByRole("textbox", { name: "최대 글자 수" });
		await userEvent.clear(nameInput);
		await userEvent.type(nameInput, "글 제목");
		await userEvent.clear(maxInput);
		await userEvent.type(maxInput, "120");
		await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
		// ADM-SET-50.2
		await waitFor(() =>
			expect([
				set50Calls[0]?.collections?.posts?.fields.title,
				set50Calls[0]?.expected?.collections?.posts?.fields.title,
			]).toEqual([
				{ type: "text", label: "글 제목", description: undefined, required: true, max: 120 },
				{ type: "text", label: "제목", required: true, max: 80 },
			]),
		);
		await waitFor(() => {
			const text = canvas.getByRole("table").textContent ?? "";
			// ADM-SET-50.3
			expect(text.includes("글 제목") && text.includes("최대 120자")).toBe(true);
		});
	},
};

let set82Calls: SchemaUpdateCall[] = [];
export const AdmSet82: Story = {
	name: "ADM-SET-82 개발 서버의 컬렉션 탭에서 기존 관계 필드를 수정할 때 대상 컬렉션과 복수 허용은 고정되고 이름 변경만 저장된다",
	render: () => {
		set82Calls = [];
		return (
			<CollectionsSpyHost
				schema={baseCollectionsSchema}
				onUpdate={(input) => {
					set82Calls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await openRowMenu(canvas, "tags", "수정");
		const dialog = await screen.findByRole("dialog");
		const keyInput = within(dialog).getByRole("textbox", { name: "필드 키" });
		const typeTrigger = within(dialog).getByRole("combobox", { name: "종류" });
		const relationTrigger = within(dialog).getByRole("combobox", { name: "대상 컬렉션" });
		const manySwitch = within(dialog).getByRole("switch", { name: "여러 개 허용" });
		// ADM-SET-82.1
		expect([
			keyInput.hasAttribute("disabled"),
			typeTrigger.getAttribute("aria-disabled") === "true" || typeTrigger.hasAttribute("disabled"),
			relationTrigger.getAttribute("aria-disabled") === "true" || relationTrigger.hasAttribute("disabled"),
			manySwitch.getAttribute("aria-disabled") === "true" || manySwitch.hasAttribute("disabled"),
		]).toEqual([true, true, true, true]);
		const nameInput = within(dialog).getByRole("textbox", { name: "이름" });
		await userEvent.clear(nameInput);
		await userEvent.type(nameInput, "연결 태그");
		await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
		// ADM-SET-82.2
		await waitFor(() =>
			expect(set82Calls[0]?.collections?.posts?.fields.tags).toEqual({
				type: "relation",
				label: "연결 태그",
				description: undefined,
				required: undefined,
				to: "tags",
				many: true,
			}),
		);
		// ADM-SET-82.3
		await waitFor(() => expect(canvas.getByRole("table").textContent).toContain("연결 태그"));
	},
};

let set51Calls: SchemaUpdateCall[] = [];
let set51Gets = 0;
export const AdmSet51: Story = {
	name: "ADM-SET-51 개발 서버의 컬렉션 탭에서 최상위 필드 순서를 옮기면 즉시 저장되고 재조회 뒤에도 표 순서가 유지된다",
	render: () => {
		const [client] = useState(() => {
			set51Calls = [];
			set51Gets = 0;
			return createDevSchemaClient(
				baseCollectionsSchema(),
				(input) => {
					set51Calls.push(input);
				},
				() => {
					set51Gets += 1;
				},
			);
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "collections" }} client={client} />;
	},
	play: async ({ canvas }) => {
		await openRowMenu(canvas, "summary", "위로");
		// ADM-SET-51.1
		await waitFor(() =>
			expect([
				Object.keys(set51Calls[0]?.collections?.posts?.fields ?? {}),
				Object.keys(set51Calls[0]?.expected?.collections?.posts?.fields ?? {}),
			]).toEqual([
				["summary", "title", "tags"],
				["title", "summary", "tags"],
			]),
		);
		await waitFor(() => {
			if (set51Gets < 2) throw new Error("재조회 대기 중");
		});
		// ADM-SET-51.2
		expect(rowKeysOf(canvas.getByRole("table"))).toEqual(["summary", "title", "tags"]);
	},
};

let set52Calls = 0;
export const AdmSet52: Story = {
	name: "ADM-SET-52 개발 서버의 컬렉션 탭에서 필드 삭제 확인 대화창에서 취소하면 필드가 그대로 남는다",
	render: () => {
		set52Calls = 0;
		return (
			<CollectionsSpyHost
				schema={baseCollectionsSchema}
				onUpdate={() => {
					set52Calls += 1;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await openRowMenu(canvas, "summary", "삭제");
		const confirm = await screen.findByRole("alertdialog");
		await userEvent.click(within(confirm).getByRole("button", { name: "취소" }));
		// ADM-SET-52.1
		expect(set52Calls).toBe(0);
		// ADM-SET-52.2
		expect(rowKeysOf(canvas.getByRole("table"))).toContain("summary");
	},
};

let set53Calls: SchemaUpdateCall[] = [];
export const AdmSet53: Story = {
	name: "ADM-SET-53 개발 서버의 컬렉션 탭에서 필드 삭제 확인 대화창에서 승인하면 필드가 제거된다",
	render: () => {
		set53Calls = [];
		return (
			<CollectionsSpyHost
				schema={baseCollectionsSchema}
				onUpdate={(input) => {
					set53Calls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await openRowMenu(canvas, "summary", "삭제");
		const confirm = await screen.findByRole("alertdialog");
		// ADM-SET-53.1
		expect([within(confirm).getByText(/데이터가 모두 삭제/).textContent !== "", set53Calls.length]).toEqual([true, 0]);
		await userEvent.click(within(confirm).getByRole("button", { name: "삭제" }));
		// ADM-SET-53.2
		await waitFor(() =>
			expect([
				Object.keys(set53Calls[0]?.collections?.posts?.fields ?? {}),
				Object.keys(set53Calls[0]?.expected?.collections?.posts?.fields ?? {}),
			]).toEqual([
				["title", "tags"],
				["title", "summary", "tags"],
			]),
		);
		// ADM-SET-53.3
		await waitFor(() => expect(rowKeysOf(canvas.getByRole("table"))).not.toContain("summary"));
	},
};

let set54Calls: SchemaUpdateCall[] = [];
export const AdmSet54: Story = {
	name: "ADM-SET-54 개발 서버의 컬렉션 탭에서 조건부 필드를 추가하면 분기들이 표에 표시된다",
	render: () => {
		set54Calls = [];
		return (
			<CollectionsSpyHost
				schema={baseCollectionsSchema}
				onUpdate={(input) => {
					set54Calls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		const dialog = await fillBasicField(canvas, "조건부", "hero", "히어로");
		await userEvent.type(within(dialog).getByRole("textbox", { name: /분기 목록/ }), "image, quote");
		await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));
		// ADM-SET-54.1
		await waitFor(() =>
			expect([
				set54Calls[0]?.collections?.posts?.fields.hero,
				Object.keys(set54Calls[0]?.expected?.collections?.posts?.fields ?? {}),
			]).toEqual([
				{
					type: "conditional",
					label: "히어로",
					description: undefined,
					required: undefined,
					options: { image: { fields: {} }, quote: { fields: {} } },
				},
				["title", "summary", "tags"],
			]),
		);
		await waitFor(() => {
			const text = canvas.getByRole("table").textContent ?? "";
			// ADM-SET-54.2
			expect(
				text.includes("히어로") && text.includes("image") && text.includes("quote") && text.includes("하위 필드 없음"),
			).toBe(true);
		});
	},
};

let set71Calls: SchemaUpdateCall[] = [];
export const AdmSet71: Story = {
	name: "ADM-SET-71 개발 서버의 조건부 필드 수정에서 기존 분기를 제거하면 데이터 손실 확인 대화창을 거쳐 저장한다",
	render: () => {
		set71Calls = [];
		return (
			<CollectionsSpyHost
				schema={() => conditionalHeroSchema()}
				onUpdate={(input) => {
					set71Calls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		const { confirm } = await openBranchRemoveConfirm(canvas);
		// ADM-SET-71.1
		expect([within(confirm).getByText(/발행이 거절될 수 있어요/).textContent !== "", set71Calls.length]).toEqual([
			true,
			0,
		]);
		await userEvent.click(within(confirm).getByRole("button", { name: "분기 삭제" }));
		await waitFor(() => {
			const hero = set71Calls[0]?.collections?.posts?.fields.hero;
			const expectedHero = set71Calls[0]?.expected?.collections?.posts?.fields.hero;
			// ADM-SET-71.2
			expect([
				hero?.type === "conditional" ? Object.keys(hero.options) : [],
				expectedHero?.type === "conditional" ? Object.keys(expectedHero.options) : [],
			]).toEqual([["image"], ["image", "quote"]]);
		});
		await waitFor(() => {
			const text = canvas.getByRole("table").textContent ?? "";
			// ADM-SET-71.3
			expect([text.includes("image"), text.includes("quote")]).toEqual([true, false]);
		});
	},
};

let set81Calls = 0;
export const AdmSet81: Story = {
	name: "ADM-SET-81 개발 서버의 조건부 필드 수정에서 분기 삭제 확인 대화창에서 취소하면 분기가 그대로 남는다",
	render: () => {
		set81Calls = 0;
		return (
			<CollectionsSpyHost
				schema={() => conditionalHeroSchema()}
				onUpdate={() => {
					set81Calls += 1;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		const { dialog, confirm } = await openBranchRemoveConfirm(canvas);
		await userEvent.click(within(confirm).getByRole("button", { name: "취소" }));
		await userEvent.click(within(dialog).getByRole("button", { name: "취소" }));
		// ADM-SET-81.1
		expect(set81Calls).toBe(0);
		const text = canvas.getByRole("table").textContent ?? "";
		// ADM-SET-81.2
		expect([text.includes("image"), text.includes("quote")]).toEqual([true, true]);
	},
};

let set55Calls: SchemaUpdateCall[] = [];
export const AdmSet55: Story = {
	name: "ADM-SET-55 개발 서버의 컬렉션 탭에서 조건부 분기에 하위 필드를 추가하면 7종 값 필드만 선택할 수 있고 분기 아래에 표시된다",
	render: () => {
		const [client] = useState(() => {
			set55Calls = [];
			const schema = baseCollectionsSchema();
			schema.collections.posts.fields.hero = {
				type: "conditional",
				label: "히어로",
				options: { image: { fields: {} }, quote: { fields: {} } },
			};
			return createDevSchemaClient(schema, (input) => {
				set55Calls.push(input);
			});
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "collections" }} client={client} />;
	},
	play: async ({ canvas }) => {
		await openRowMenu(canvas, "hero", "하위 필드 추가");
		const dialog = await screen.findByRole("dialog");
		await userEvent.click(within(dialog).getByRole("combobox", { name: "종류" }));
		// ADM-SET-55.1
		expect(screen.queryByRole("option", { name: "조건부" })).toBeNull();
		await userEvent.click(await screen.findByRole("option", { name: "미디어" }));
		await userEvent.type(within(dialog).getByRole("textbox", { name: "필드 키" }), "cover");
		await userEvent.type(within(dialog).getByRole("textbox", { name: "이름" }), "대표 이미지");
		await userEvent.click(within(dialog).getByRole("switch", { name: "필수 입력" }));
		await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));
		await waitFor(() => {
			const hero = set55Calls[0]?.collections?.posts?.fields.hero;
			const expectedHero = set55Calls[0]?.expected?.collections?.posts?.fields.hero;
			// ADM-SET-55.2
			expect([
				hero?.type === "conditional" ? hero.options.image?.fields.cover : null,
				expectedHero?.type === "conditional" ? Object.keys(expectedHero.options.image?.fields ?? {}) : null,
			]).toEqual([
				{
					type: "media",
					label: "대표 이미지",
					description: undefined,
					required: true,
					many: undefined,
				},
				[],
			]);
		});
		await waitFor(() => {
			const rowText = rowTextForKey(canvas.getByRole("table"), "cover");
			// ADM-SET-55.3
			expect(rowText.includes("대표 이미지") && rowText.includes("미디어") && rowText.includes("필수")).toBe(true);
		});
	},
};

let set75Calls: SchemaUpdateCall[] = [];
export const AdmSet75: Story = {
	name: "ADM-SET-75 개발 서버의 컬렉션 탭에서 조건부 분기의 하위 필드를 수정하면 서버에 저장되고 표에 반영된다",
	render: () => {
		set75Calls = [];
		return (
			<CollectionsSpyHost
				schema={() => conditionalHeroSchema()}
				onUpdate={(input) => {
					set75Calls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await openRowMenu(canvas, "cover", "수정");
		const dialog = await screen.findByRole("dialog");
		const keyInput = within(dialog).getByRole("textbox", { name: "필드 키" });
		const typeTrigger = within(dialog).getByRole("combobox", { name: "종류" });
		const manySwitch = within(dialog).getByRole("switch", { name: "여러 개 허용" });
		// ADM-SET-75.1
		expect([
			keyInput.hasAttribute("disabled"),
			typeTrigger.getAttribute("aria-disabled") === "true" || typeTrigger.hasAttribute("disabled"),
			manySwitch.getAttribute("aria-disabled") === "true" || manySwitch.hasAttribute("disabled"),
		]).toEqual([true, true, true]);
		const nameInput = within(dialog).getByRole("textbox", { name: "이름" });
		await userEvent.clear(nameInput);
		await userEvent.type(nameInput, "커버 사진");
		await userEvent.click(within(dialog).getByRole("switch", { name: "필수 입력" }));
		await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
		await waitFor(() => {
			const hero = set75Calls[0]?.collections?.posts?.fields.hero;
			const expectedHero = set75Calls[0]?.expected?.collections?.posts?.fields.hero;
			// ADM-SET-75.2
			expect([
				hero?.type === "conditional" ? hero.options.image?.fields.cover : null,
				expectedHero?.type === "conditional" ? expectedHero.options.image?.fields.cover : null,
			]).toEqual([
				{
					type: "media",
					label: "커버 사진",
					description: undefined,
					required: true,
					many: undefined,
				},
				{ type: "media", label: "대표 이미지" },
			]);
		});
		await waitFor(() => {
			const rowText = rowTextForKey(canvas.getByRole("table"), "cover");
			// ADM-SET-75.3
			expect(rowText.includes("커버 사진") && rowText.includes("필수")).toBe(true);
		});
	},
};

let set76Calls: SchemaUpdateCall[] = [];
let set76Gets = 0;
export const AdmSet76: Story = {
	name: "ADM-SET-76 개발 서버의 컬렉션 탭에서 조건부 분기의 하위 필드 순서를 옮기면 즉시 저장되고 재조회 뒤에도 표 순서가 유지된다",
	render: () => {
		const [client] = useState(() => {
			set76Calls = [];
			set76Gets = 0;
			return createDevSchemaClient(
				conditionalHeroSchema(true),
				(input) => {
					set76Calls.push(input);
				},
				() => {
					set76Gets += 1;
				},
			);
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "collections" }} client={client} />;
	},
	play: async ({ canvas }) => {
		await openRowMenu(canvas, "caption", "위로");
		await waitFor(() => {
			const hero = set76Calls[0]?.collections?.posts?.fields.hero;
			const expectedHero = set76Calls[0]?.expected?.collections?.posts?.fields.hero;
			// ADM-SET-76.1
			expect([
				hero?.type === "conditional" ? Object.keys(hero.options.image?.fields ?? {}) : [],
				expectedHero?.type === "conditional" ? Object.keys(expectedHero.options.image?.fields ?? {}) : [],
			]).toEqual([
				["caption", "cover"],
				["cover", "caption"],
			]);
		});
		await waitFor(() => {
			if (set76Gets < 2) throw new Error("재조회 대기 중");
		});
		const keys = rowKeysOf(canvas.getByRole("table"));
		// ADM-SET-76.2
		expect(keys.indexOf("caption")).toBeLessThan(keys.indexOf("cover"));
	},
};

let set56Calls: SchemaUpdateCall[] = [];
export const AdmSet56: Story = {
	name: "ADM-SET-56 개발 서버의 컬렉션 탭에서 조건부 분기의 하위 필드 삭제를 승인하면 해당 분기에서 제거된다",
	render: () => {
		set56Calls = [];
		return (
			<CollectionsSpyHost
				schema={() => conditionalHeroSchema()}
				onUpdate={(input) => {
					set56Calls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await openRowMenu(canvas, "cover", "삭제");
		const confirm = await screen.findByRole("alertdialog");
		// ADM-SET-56.1
		expect([within(confirm).getByText(/데이터가 모두 삭제/).textContent !== "", set56Calls.length]).toEqual([true, 0]);
		await userEvent.click(within(confirm).getByRole("button", { name: "삭제" }));
		await waitFor(() => {
			const hero = set56Calls[0]?.collections?.posts?.fields.hero;
			const expectedHero = set56Calls[0]?.expected?.collections?.posts?.fields.hero;
			// ADM-SET-56.2
			expect([
				hero?.type === "conditional" ? Object.keys(hero.options.image?.fields ?? {}) : ["x"],
				expectedHero?.type === "conditional" ? Object.keys(expectedHero.options.image?.fields ?? {}) : [],
			]).toEqual([[], ["cover"]]);
		});
		await waitFor(() => {
			const text = canvas.getByRole("table").textContent ?? "";
			// ADM-SET-56.3
			expect([text.includes("cover"), text.includes("하위 필드 없음")]).toEqual([false, true]);
		});
	},
};

let set58Calls: SchemaUpdateCall[] = [];
let set58Client: ReturnType<typeof createMemoryClient> | null = null;
export const AdmSet58: Story = {
	name: "ADM-SET-58 컬렉션 수정이 다른 수정과 충돌하면 대화창과 입력값을 유지한 채 최신 스키마를 불러오고 다시 저장할 때 다른 변경을 보존한다",
	render: () => {
		const [client] = useState(() => {
			set58Calls = [];
			const base = createDevSchemaClient(baseCollectionsSchema(), (input) => {
				set58Calls.push(input);
			});
			set58Client = base;
			return base;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "collections" }} client={client} />;
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "수정" }));
		const dialog = await screen.findByRole("dialog");
		set58Client?.updateSnapshot((prev) => ({
			...prev,
			schema: {
				...prev.schema,
				collections: {
					...prev.schema.collections,
					posts: { ...prev.schema.collections.posts, description: "최신 설명" },
					notes: { label: "메모", body: false, fields: {} },
				},
			},
		}));
		const nameInput = within(dialog).getByRole("textbox", { name: "이름" });
		await userEvent.clear(nameInput);
		await userEvent.type(nameInput, "아티클");
		await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
		// ADM-SET-58.2
		await waitFor(() => expect(within(dialog).getByText(/그사이 다른 곳에서 먼저 저장했어요/)).toBeVisible());
		// ADM-SET-58.1
		expect([set58Calls.length, set58Calls[0]?.expected?.collections?.posts?.description]).toEqual([1, "초기 설명"]);
		// ADM-SET-58.3
		expect(nameInput).toHaveValue("아티클");
		// ADM-SET-58.4
		expect(await canvas.findByRole("button", { name: /^메모/, hidden: true })).toBeVisible();
		await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
		// ADM-SET-58.5
		await waitFor(() =>
			expect([
				set58Calls[1]?.collections?.posts?.label,
				set58Calls[1]?.collections?.posts?.description,
				set58Calls[1]?.collections?.notes?.label,
				set58Calls[1]?.expected?.collections?.posts?.description,
			]).toEqual(["아티클", "최신 설명", "메모", "최신 설명"]),
		);
	},
};

let set79Calls: SchemaUpdateCall[] = [];
let set79Client: ReturnType<typeof createMemoryClient> | null = null;
export const AdmSet79: Story = {
	name: "ADM-SET-79 컬렉션 삭제 확인 대화창을 연 뒤 서버에 참조가 추가되어 충돌이 나면 삭제를 거절하고 최신 스키마로 갱신한다",
	render: () => {
		const [client] = useState(() => {
			set79Calls = [];
			const schema = baseCollectionsSchema();
			schema.collections.notes = { label: "메모", body: false, fields: {} };
			const base = createDevSchemaClient(schema, (input) => {
				set79Calls.push(input);
			});
			set79Client = base;
			return base;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "collections" }} client={client} />;
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: /^메모/ }));
		await userEvent.click(canvas.getByRole("button", { name: "삭제" }));
		const confirm = await screen.findByRole("alertdialog");
		set79Client?.updateSnapshot((prev) => ({
			...prev,
			schema: {
				...prev.schema,
				collections: {
					...prev.schema.collections,
					posts: {
						...prev.schema.collections.posts,
						fields: {
							...prev.schema.collections.posts.fields,
							noteRef: { type: "relation", label: "관련 메모", to: "notes" },
						},
					},
				},
			},
		}));
		await userEvent.click(within(confirm).getByRole("button", { name: "삭제" }));
		const conflictMsg = await canvas.findByText(/그사이 다른 곳에서 먼저 저장했어요/);
		// ADM-SET-79.1
		expect([
			conflictMsg.textContent !== "",
			set79Calls.length,
			set79Calls[0]?.expected?.collections?.posts?.fields.noteRef,
			canvas.getByRole("heading", { name: "메모" }).textContent,
		]).toEqual([true, 1, undefined, "메모"]);
		await userEvent.click(canvas.getByRole("button", { name: "삭제" }));
		const refMsg = await canvas.findByText(/다른 컬렉션\(글\)의 관계 필드가 참조하고 있어 삭제할 수 없어요/);
		// ADM-SET-79.2
		expect([refMsg.textContent !== "", set79Calls.length]).toEqual([true, 1]);
	},
};

let set59Calls = 0;
export const AdmSet59: Story = {
	name: "ADM-SET-59 다른 컬렉션의 관계 필드가 참조 중인 컬렉션은 조건부 하위 관계까지 검사해 삭제를 거절하고 참조 컬렉션 이름을 안내한다",
	render: () => {
		const [client] = useState(() => {
			set59Calls = 0;
			const schema: Schema = {
				locales: ["ko"],
				collections: {
					posts: {
						label: "글",
						body: true,
						fields: {
							hero: {
								type: "conditional",
								label: "히어로",
								options: { tagBox: { fields: { picked: { type: "relation", label: "선택 태그", to: "tags" } } } },
							},
						},
					},
					tags: { label: "태그", body: false, fields: { name: { type: "text", label: "이름" } } },
				},
			};
			return createDevSchemaClient(schema, () => {
				set59Calls += 1;
			});
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "collections" }} client={client} />;
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: /^태그/ }));
		await userEvent.click(canvas.getByRole("button", { name: "삭제" }));
		// ADM-SET-59.1
		expect(set59Calls).toBe(0);
		// ADM-SET-59.2
		expect(await canvas.findByText(/다른 컬렉션\(글\)의 관계 필드가 참조하고 있어 삭제할 수 없어요/)).toBeVisible();
	},
};

let set60Calls = 0;
export const AdmSet60: Story = {
	name: "ADM-SET-60 컬렉션 추가 대화창에서 예약어나 금지 기호가 든 잘못된 키는 저장을 거절하고 입력 안내를 보여 준다",
	render: () => {
		set60Calls = 0;
		return (
			<CollectionsSpyHost
				schema={baseCollectionsSchema}
				onUpdate={() => {
					set60Calls += 1;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "컬렉션 추가" }));
		const dialog = await screen.findByRole("dialog");
		await userEvent.type(within(dialog).getByRole("textbox", { name: "컬렉션 키" }), "admin");
		await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));
		// ADM-SET-60.1
		expect(set60Calls).toBe(0);
		// ADM-SET-60.2
		expect(await within(dialog).findByText(/시스템 예약어는 키로 쓸 수 없어요/)).toBeVisible();
	},
};

let set74Calls = 0;
export const AdmSet74: Story = {
	name: "ADM-SET-74 필드 추가 대화창에서 예약어나 금지 기호가 든 잘못된 키는 저장을 거절하고 입력 안내를 보여 준다",
	render: () => {
		set74Calls = 0;
		return (
			<CollectionsSpyHost
				schema={baseCollectionsSchema}
				onUpdate={() => {
					set74Calls += 1;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "필드 추가" }));
		const dialog = await screen.findByRole("dialog");
		await userEvent.type(within(dialog).getByRole("textbox", { name: "필드 키" }), "slug");
		await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));
		// ADM-SET-74.1
		expect(set74Calls).toBe(0);
		// ADM-SET-74.2
		expect(await within(dialog).findByText(/시스템 예약어는 키로 쓸 수 없어요/)).toBeVisible();
	},
};

let set61Calls = 0;
let set61Release: (() => void) | null = null;
export const AdmSet61: Story = {
	name: "ADM-SET-61 컬렉션 변경이 진행 중일 때 중복 제출을 막고 서버 거절 시 대화창과 입력값을 유지한 채 오류 안내를 표시한다",
	render: () => {
		const [client] = useState(() => {
			set61Calls = 0;
			const gate = createPendingGate();
			set61Release = gate.release;
			return createDevSchemaClient(baseCollectionsSchema(), async () => {
				set61Calls += 1;
				await gate.wait();
				throw new AdminClientError("FORBIDDEN", "권한 없음");
			});
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "collections" }} client={client} />;
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "컬렉션 추가" }));
		const dialog = await screen.findByRole("dialog");
		const keyInput = within(dialog).getByRole("textbox", { name: "컬렉션 키" });
		const nameInput = within(dialog).getByRole("textbox", { name: "이름" });
		const submitButton = within(dialog).getByRole("button", { name: "추가" });
		await userEvent.type(keyInput, "notes");
		await userEvent.type(nameInput, "메모");
		await userEvent.click(submitButton);
		// ADM-SET-61.2
		await waitFor(() => expect(submitButton).toBeDisabled());
		await userEvent.click(submitButton, { pointerEventsCheck: 0 });
		// ADM-SET-61.1
		expect(set61Calls).toBe(1);
		set61Release?.();
		// ADM-SET-61.3
		expect(await within(dialog).findByText("이 일을 할 권한이 없어요.")).toBeVisible();
		// ADM-SET-61.4
		expect([(keyInput as HTMLInputElement).value, (nameInput as HTMLInputElement).value]).toEqual(["notes", "메모"]);
	},
};

export const AdmSet72: Story = {
	name: "ADM-SET-72 컬렉션 탭에서 설정 초기 조회가 실패하면 읽기 전용 표를 유지한 채 오류 배너와 다시 시도 버튼으로 복구한다",
	render: () => {
		const [client] = useState(() => {
			let attempts = 0;
			const base = createDevSchemaClient(baseCollectionsSchema());
			const origConfig = base.config.get;
			base.config.get = async (input) => {
				attempts += 1;
				if (attempts === 1) throw new AdminClientError("INTERNAL_ERROR", "일시 오류");
				return origConfig(input);
			};
			return base;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "collections" }} client={client} />;
	},
	play: async ({ canvas }) => {
		const retry = await canvas.findByRole("button", { name: "다시 시도" });
		// ADM-SET-72.1
		expect([
			canvas.getByRole("table").textContent?.includes("title"),
			canvas.queryByRole("button", { name: "컬렉션 추가" }),
			canvas.queryByRole("button", { name: "필드 추가" }),
		]).toEqual([true, null, null]);
		await userEvent.click(retry);
		// ADM-SET-72.2
		expect([
			await canvas.findByRole("button", { name: "컬렉션 추가" }),
			await canvas.findByRole("button", { name: "필드 추가" }),
		]).toHaveLength(2);
	},
};

let set73Calls = 0;
let set73Release: (() => void) | null = null;
export const AdmSet73: Story = {
	name: "ADM-SET-73 언어 저장이 진행 중일 때 컬렉션 탭으로 이동해도 공유 쓰기 잠금으로 스키마 중복 쓰기를 막는다",
	render: () => {
		const [client] = useState(() => {
			set73Calls = 0;
			const gate = createPendingGate();
			set73Release = gate.release;
			return createDevSchemaClient(baseCollectionsSchema(), async () => {
				set73Calls += 1;
				await gate.wait();
			});
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} client={client} />;
	},
	play: async ({ canvas }) => {
		await userEvent.type(await canvas.findByRole("textbox", { name: "새 언어 코드" }), "ja");
		await userEvent.click(canvas.getByRole("button", { name: "언어 추가" }));
		await userEvent.click(canvas.getByRole("tab", { name: "컬렉션" }));
		const addColBtn = await canvas.findByRole("button", { name: "컬렉션 추가" });
		const addFieldBtn = canvas.getByRole("button", { name: "필드 추가" });
		// ADM-SET-73.1
		expect([addColBtn.hasAttribute("disabled"), addFieldBtn.hasAttribute("disabled")]).toEqual([true, true]);
		// ADM-SET-73.2
		expect(set73Calls).toBe(1);
		set73Release?.();
	},
};

async function findVisibleDialog(): Promise<HTMLElement> {
	const dialog = await screen.findByRole("dialog");
	await waitFor(() => {
		if (getComputedStyle(dialog).opacity === "0") throw new Error("대화창 열림 대기 중");
	});
	return dialog;
}

async function waitForDialogClosed() {
	await waitFor(() => {
		if (screen.queryByRole("dialog") !== null) throw new Error("대화창이 아직 열려 있음");
	});
}

async function closeDialogAndWait(dialog: HTMLElement) {
	await userEvent.click(within(dialog).getByRole("button", { name: "취소" }));
	await waitForDialogClosed();
}

function patchServerPostField(
	client: ReturnType<typeof createMemoryClient> | null,
	fieldKey: string,
	update: (
		field: Schema["collections"][string]["fields"][string] | undefined,
	) => Schema["collections"][string]["fields"][string],
) {
	client?.updateSnapshot((prev) => ({
		...prev,
		schema: {
			...prev.schema,
			collections: {
				...prev.schema.collections,
				posts: {
					...prev.schema.collections.posts,
					fields: {
						...prev.schema.collections.posts.fields,
						[fieldKey]: update(prev.schema.collections.posts.fields[fieldKey]),
					},
				},
			},
		},
	}));
}

let regFieldConflictCalls: SchemaUpdateCall[] = [];
let regFieldConflictClient: ReturnType<typeof createMemoryClient> | null = null;
export const RegressionFieldConflictRetryPreservesServerOptionsAndBranches: Story = {
	name: "회귀: 필드 수정 충돌 후 재시도 시 다른 관리자가 바꾼 max와 새로 추가한 조건부 분기를 보존한다",
	render: () => {
		regFieldConflictCalls = [];
		return (
			<CollectionsSpyHost
				schema={() => conditionalHeroSchema()}
				onClient={(next) => {
					regFieldConflictClient = next;
				}}
				onUpdate={(input) => {
					regFieldConflictCalls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await openRowMenu(canvas, "title", "수정");
		const dialog = await screen.findByRole("dialog");
		regFieldConflictClient?.updateSnapshot((prev) => ({
			...prev,
			schema: {
				...prev.schema,
				collections: {
					...prev.schema.collections,
					posts: {
						...prev.schema.collections.posts,
						fields: {
							...prev.schema.collections.posts.fields,
							title: { type: "text", label: "제목", required: true, max: 200 },
						},
					},
				},
			},
		}));
		const nameInput = within(dialog).getByRole("textbox", { name: "이름" });
		await userEvent.clear(nameInput);
		await userEvent.type(nameInput, "새 제목");
		await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
		await within(dialog).findByText(/그사이 다른 곳에서 먼저 저장했어요/);
		await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
		await waitFor(() =>
			expect(regFieldConflictCalls[1]?.collections?.posts?.fields.title).toEqual({
				type: "text",
				label: "새 제목",
				description: undefined,
				required: true,
				max: 200,
			}),
		);
		await waitForDialogClosed();

		await openRowMenu(canvas, "hero", "수정");
		const heroDialog = await screen.findByRole("dialog");
		patchServerPostField(regFieldConflictClient, "hero", (hero) =>
			hero?.type === "conditional"
				? { ...hero, options: { ...hero.options, video: { fields: { url: { type: "text", label: "영상" } } } } }
				: { type: "text" },
		);
		const heroName = within(heroDialog).getByRole("textbox", { name: "이름" });
		await userEvent.clear(heroName);
		await userEvent.type(heroName, "메인 히어로");
		await userEvent.click(within(heroDialog).getByRole("button", { name: "저장" }));
		await within(heroDialog).findByText(/그사이 다른 곳에서 먼저 저장했어요/);
		await userEvent.click(within(heroDialog).getByRole("button", { name: "저장" }));
		await waitFor(() => {
			const updatedHero = regFieldConflictCalls[3]?.collections?.posts?.fields.hero;
			expect(updatedHero?.type === "conditional" ? Object.keys(updatedHero.options) : []).toEqual([
				"image",
				"quote",
				"video",
			]);
		});
	},
};

let regDeletedCalls = 0;
let regDeletedClient: ReturnType<typeof createMemoryClient> | null = null;
export const RegressionDeletedTargetBlockedOnRetry: Story = {
	name: "회귀: 충돌 후 이미 삭제된 컬렉션이나 필드를 다시 저장하면 재생성하지 않고 오류 안내로 차단한다",
	render: () => {
		regDeletedCalls = 0;
		return (
			<CollectionsSpyHost
				schema={notesSchema}
				onClient={(next) => {
					regDeletedClient = next;
				}}
				onUpdate={() => {
					regDeletedCalls += 1;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: /^메모/ }));
		await userEvent.click(canvas.getByRole("button", { name: "수정" }));
		const dialog = await screen.findByRole("dialog");
		regDeletedClient?.updateSnapshot((prev) => {
			const { notes: _removed, ...rest } = prev.schema.collections;
			return { ...prev, schema: { ...prev.schema, collections: rest } };
		});
		const nameInput = within(dialog).getByRole("textbox", { name: "이름" });
		await userEvent.clear(nameInput);
		await userEvent.type(nameInput, "부활 금지");
		await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
		await within(dialog).findByText(/그사이 다른 곳에서 먼저 저장했어요/);
		await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
		expect(await within(dialog).findByText(/편집하던 대상이 삭제되었거나 구조가 바뀌었어요/)).toBeVisible();
		expect(regDeletedCalls).toBe(1);
	},
};

let regUntouchedCalls: SchemaUpdateCall[] = [];
export const RegressionUntouchedKeyAndCommaOptionsPreserved: Story = {
	name: "회귀: 공백이 든 기존 필드 키와 쉼표 포함 선택지는 이름만 수정할 때 원본 그대로 보존된다",
	render: () => {
		regUntouchedCalls = [];
		return (
			<CollectionsSpyHost
				schema={() => ({
					locales: ["ko"],
					collections: {
						posts: {
							label: "글",
							fields: {
								" title ": { type: "text", label: "공백 제목" },
								publisher: { type: "select", label: "출판사", options: ["Editorial, Inc.", "Other"] },
							},
						},
					},
				})}
				onUpdate={(input) => {
					regUntouchedCalls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await openRowMenu(canvas, "title", "수정");
		const titleDialog = await screen.findByRole("dialog");
		const titleName = within(titleDialog).getByRole("textbox", { name: "이름" });
		await userEvent.clear(titleName);
		await userEvent.type(titleName, "수정 제목");
		await userEvent.click(within(titleDialog).getByRole("button", { name: "저장" }));
		await waitFor(() =>
			expect(Object.keys(regUntouchedCalls[0]?.collections?.posts?.fields ?? {})).toEqual([" title ", "publisher"]),
		);
		await waitForDialogClosed();

		await openRowMenu(canvas, "publisher", "수정");
		const pubDialog = await screen.findByRole("dialog");
		const pubName = within(pubDialog).getByRole("textbox", { name: "이름" });
		await userEvent.clear(pubName);
		await userEvent.type(pubName, "발행처");
		await userEvent.click(within(pubDialog).getByRole("button", { name: "저장" }));
		await waitFor(() => {
			const field = regUntouchedCalls[1]?.collections?.posts?.fields.publisher;
			expect(field?.type === "select" ? field.options : []).toEqual(["Editorial, Inc.", "Other"]);
		});
	},
};

let regV2Calls: SchemaUpdateCall[] = [];
let regV2Client: ReturnType<typeof createMemoryClient> | null = null;
export const RegressionBranchDeltaManyChangeAndEmptyOptions: Story = {
	name: "회귀: 분기 추가 충돌 시 서버 분기를 보존하고 many 생략→true 변경과 빈 선택지·빈 분기를 거절한다",
	render: () => {
		regV2Calls = [];
		return (
			<CollectionsSpyHost
				schema={() => ({
					locales: ["ko"],
					collections: {
						posts: {
							label: "글",
							fields: {
								hero: { type: "conditional", label: "히어로", options: { image: { fields: {} } } },
								kind: { type: "select", label: "분류", options: ["a", "b"] },
								emptySel: { type: "select", label: "빈 선택", options: [] },
								emptyCond: { type: "conditional", label: "빈 조건", options: {} },
							},
						},
					},
				})}
				onClient={(next) => {
					regV2Client = next;
				}}
				onUpdate={(input) => {
					regV2Calls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		// 1) 분기 추가 충돌 시 서버에서 추가된 video 분기를 삭제 확인 없이 보존
		await openRowMenu(canvas, "hero", "수정");
		const heroDialog = await screen.findByRole("dialog");
		patchServerPostField(regV2Client, "hero", (hero) =>
			hero?.type === "conditional"
				? { ...hero, options: { ...hero.options, video: { fields: {} } } }
				: { type: "text" },
		);
		const branchesInput = within(heroDialog).getByRole("textbox", { name: /분기 목록/ });
		await userEvent.clear(branchesInput);
		await userEvent.type(branchesInput, "image, quote");
		await userEvent.click(within(heroDialog).getByRole("button", { name: "저장" }));
		await within(heroDialog).findByText(/그사이 다른 곳에서 먼저 저장했어요/);
		await userEvent.click(within(heroDialog).getByRole("button", { name: "저장" }));
		expect(screen.queryByRole("alertdialog")).toBeNull();
		await waitFor(() => {
			const updated = regV2Calls[1]?.collections?.posts?.fields.hero;
			expect(updated?.type === "conditional" ? Object.keys(updated.options) : []).toEqual(["image", "video", "quote"]);
		});
		await waitForDialogClosed();

		// 2) many 생략 -> many: true 구조 변경 시 재시도 차단
		await openRowMenu(canvas, "kind", "수정");
		const kindDialog = await screen.findByRole("dialog");
		regV2Client?.updateSnapshot((prev) => ({
			...prev,
			schema: {
				...prev.schema,
				collections: {
					...prev.schema.collections,
					posts: {
						...prev.schema.collections.posts,
						fields: {
							...prev.schema.collections.posts.fields,
							kind: { type: "select", label: "분류", options: ["a", "b"], many: true },
						},
					},
				},
			},
		}));
		const kindName = within(kindDialog).getByRole("textbox", { name: "이름" });
		await userEvent.clear(kindName);
		await userEvent.type(kindName, "새 분류");
		await userEvent.click(within(kindDialog).getByRole("button", { name: "저장" }));
		await within(kindDialog).findByText(/그사이 다른 곳에서 먼저 저장했어요/);
		await userEvent.click(within(kindDialog).getByRole("button", { name: "저장" }));
		expect(await within(kindDialog).findByText(/편집하던 대상이 삭제되었거나 구조가 바뀌었어요/)).toBeVisible();
		await closeDialogAndWait(kindDialog);

		// 3) 기존 빈 선택지 / 빈 분기에서 이름만 고쳐도 정책 위반으로 거절
		await openRowMenu(canvas, "emptySel", "수정");
		const emptySelDialog = await findVisibleDialog();
		await userEvent.click(within(emptySelDialog).getByRole("button", { name: "저장" }));
		await waitFor(() => expect(within(emptySelDialog).getByText(/선택지를 하나 이상 입력해 주세요/)).toBeVisible());
		await closeDialogAndWait(emptySelDialog);

		await openRowMenu(canvas, "emptyCond", "수정");
		const emptyCondDialog = await findVisibleDialog();
		await userEvent.click(within(emptyCondDialog).getByRole("button", { name: "저장" }));
		await waitFor(() => expect(within(emptyCondDialog).getByText(/분기를 하나 이상 입력해 주세요/)).toBeVisible());
		await closeDialogAndWait(emptyCondDialog);

		// 4) 다른 세션이 삭제한 분기는 추가 재시도에서 되살아나지 않음
		await openRowMenu(canvas, "hero", "수정");
		const heroDialog2 = await screen.findByRole("dialog");
		patchServerPostField(regV2Client, "hero", (hero) => {
			if (hero?.type !== "conditional") return { type: "text" };
			const { video: _gone, ...rest } = hero.options;
			return { ...hero, options: rest };
		});
		const branchesInput2 = within(heroDialog2).getByRole("textbox", { name: /분기 목록/ });
		await userEvent.clear(branchesInput2);
		await userEvent.type(branchesInput2, "image, video, quote, audio");
		await userEvent.click(within(heroDialog2).getByRole("button", { name: "저장" }));
		await within(heroDialog2).findByText(/그사이 다른 곳에서 먼저 저장했어요/);
		await userEvent.click(within(heroDialog2).getByRole("button", { name: "저장" }));
		await waitFor(() => {
			const updated = regV2Calls.at(-1)?.collections?.posts?.fields.hero;
			expect(updated?.type === "conditional" ? Object.keys(updated.options) : []).toEqual(["image", "quote", "audio"]);
		});
		await waitForDialogClosed();

		// 5) 마지막 컬렉션이 동시에 삭제되어 빈 상태가 되어도 편집 대화창의 초안과 충돌 안내가 유지됨
		await userEvent.click(canvas.getByRole("button", { name: "수정" }));
		const lastColDialog = await screen.findByRole("dialog");
		regV2Client?.updateSnapshot((prev) => ({ ...prev, schema: { ...prev.schema, collections: {} } }));
		const lastName = within(lastColDialog).getByRole("textbox", { name: "이름" });
		await userEvent.clear(lastName);
		await userEvent.type(lastName, "삭제된 마지막 컬렉션");
		await userEvent.click(within(lastColDialog).getByRole("button", { name: "저장" }));
		expect(await within(lastColDialog).findByText(/그사이 다른 곳에서 먼저 저장했어요/)).toBeVisible();
		expect(lastName).toHaveValue("삭제된 마지막 컬렉션");
	},
};
