// 편집기 저장 구조(글마다 편집 세션 하나, 서버 쓰기는 한 줄로)의 회귀 스토리.

import type { Meta, StoryObj } from "@storybook/react-vite";
import { StrictMode, useEffect, useState } from "react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import type { Entry } from "../../../data/types.ts";
import { type AdminClient, AdminClientError } from "../../../shared/api/client.ts";
import { EditorPage } from "./editor-page.tsx";
import {
	BASE_TIME,
	DRAFT_ID,
	makeBaseSchema,
	PUBLISHED_ID,
	recordCalls,
	seedFixtures,
	TAG_ID,
} from "./story-fixtures.ts";
import { EditorHarness, EditorProviders, isSaved, press, pressSave, SideEditorHarness } from "./story-harness.tsx";
import { useRelationCreate } from "./use-relation-create.ts";

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Session",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof EditorHarness>;

const TAG2_ID = "00000001-0000-4000-8000-000000000102";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Calls = ReturnType<typeof recordCalls>["calls"];
type Opened = { id: string; locale?: string; replace?: boolean };

/** 부모가 `id`를 바꿔 다른 글을 여는 전체 화면 편집기. `bag.routeTo`로 바꾼다. */
function routedScene(makeClient: () => AdminClient, autosaveDelayMs: number) {
	const bag: { calls: Calls; opened: Opened[]; routeTo: (id: string) => void } = {
		calls: {},
		opened: [],
		routeTo: () => undefined,
	};
	function RoutedEditor() {
		const [client] = useState(() => {
			const recorder = recordCalls(makeClient());
			bag.calls = recorder.calls;
			return recorder.client;
		});
		const [id, setId] = useState(DRAFT_ID);
		bag.routeTo = setId;
		return (
			<EditorProviders client={client}>
				<EditorPage
					collection="posts"
					id={id}
					autosaveDelayMs={autosaveDelayMs}
					onBack={fn()}
					onOpenEntry={(next) => {
						bag.opened.push(next);
						setId(next.id);
					}}
				/>
			</EditorProviders>
		);
	}
	return { bag, render: () => <RoutedEditor /> };
}

const titleBox = () => screen.findByRole<HTMLTextAreaElement>("textbox", { name: "제목" });

const r1 = (() => {
	const bag: { calls: Calls; routeTo: (id: string) => void } = { calls: {}, routeTo: () => undefined };
	function RoutedSide() {
		const [client] = useState(() => {
			const recorder = recordCalls(seedFixtures(undefined, { delayMs: { "entries.publish": 500 } }));
			bag.calls = recorder.calls;
			return recorder.client;
		});
		const [id, setId] = useState(TAG_ID);
		bag.routeTo = setId;
		return <SideEditorHarness client={client} collection="tags" id={id} autosaveDelayMs={60_000} />;
	}
	return { bag, render: () => <RoutedSide /> };
})();

export const SidePanelPublishDoesNotRetarget: Story = {
	name: "회귀: 옆 패널에서 앞 태그를 공개하는 동안 다른 태그를 열어도, 뒤 태그의 저장은 뒤 태그로 간다",
	render: r1.render,
	play: async ({ canvas, canvasElement }) => {
		const name = () => canvas.findByRole<HTMLInputElement>("textbox", { name: "이름" });
		await waitFor(async () => expect((await name()).value).toBe("리뷰"));
		await userEvent.click(canvas.getByRole("button", { name: "공개하기" }));
		r1.bag.routeTo(TAG2_ID);
		await waitFor(async () => expect((await name()).value).toBe("디자인"));
		await wait(600);
		await userEvent.type(await name(), " 고침");
		await pressSave(canvasElement);
		const updates = () => (r1.bag.calls["entries.update"] ?? []) as { id?: string }[];
		await waitFor(() => expect(updates().length).toBeGreaterThan(0));
		expect(updates().map((input) => input.id)).toEqual([TAG2_ID]);
	},
};

const r2 = routedScene(() => {
	const base = seedFixtures();
	return {
		...base,
		entries: {
			...base.entries,
			get: async (input) => {
				if ("id" in input && input.id === PUBLISHED_ID) await wait(1500);
				return base.entries.get(input);
			},
		},
	};
}, 100);

export const LeavingStopsAutosave: Story = {
	name: "회귀: 고친 글에서 다른 글로 가면, 앞 글의 자동 저장이 나가지 않는다",
	render: r2.render,
	play: async () => {
		const title = await titleBox();
		await waitFor(() => expect(title.value).toBe("초안 글"));
		await userEvent.type(title, "!");
		r2.bag.routeTo(PUBLISHED_ID);
		await wait(1200);
		expect(r2.bag.calls["entries.update"] ?? []).toHaveLength(0);
		await waitFor(async () => expect((await titleBox()).value).toBe("발행된 글"), { timeout: 3000 });
	},
};

const r3 = routedScene(() => seedFixtures(undefined, { delayMs: { "entries.duplicate": 500 } }), 60_000);

export const LeavingDropsDuplicateNavigation: Story = {
	name: "회귀: 복제가 끝나기 전에 다른 글로 가면, 복제본으로 끌고 가지 않는다",
	render: r3.render,
	play: async ({ canvas }) => {
		const title = await titleBox();
		await waitFor(() => expect(title.value).toBe("초안 글"));
		await userEvent.click(canvas.getByRole("button", { name: "발행 및 글 작업" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "글 복제" }));
		r3.bag.routeTo(PUBLISHED_ID);
		await wait(800);
		expect({ opened: r3.bag.opened, title: (await titleBox()).value }).toEqual({ opened: [], title: "발행된 글" });
	},
};

const r4 = routedScene(() => {
	const base = seedFixtures();
	let first = true;
	return {
		...base,
		entries: {
			...base.entries,
			update: async (input) => {
				if (first) {
					first = false;
					await wait(500);
				}
				return base.entries.update(input);
			},
		},
	};
}, 60_000);

export const PublishSavesRevertedDraft: Story = {
	name: "회귀: 저장 중 제목을 원래대로 되돌리고 발행하면, 되돌린 제목으로 발행된다",
	render: r4.render,
	play: async ({ canvas, canvasElement }) => {
		const title = await titleBox();
		await waitFor(() => expect(title.value).toBe("초안 글"));
		await userEvent.type(title, "X");
		await pressSave(canvasElement);
		await userEvent.type(title, "{Backspace}");
		await userEvent.click(canvas.getByRole("button", { name: "발행하기" }));
		const publishes = () => r4.bag.calls["entries.publish"] ?? [];
		await waitFor(() => expect(publishes()).toHaveLength(1), { timeout: 3000 });
		const updates = (r4.bag.calls["entries.update"] ?? []) as { fields?: Record<string, unknown> }[];
		expect(updates.map((input) => input.fields?.title)).toEqual(["초안 글X", "초안 글"]);
	},
};

const r5 = routedScene(() => {
	const base = seedFixtures();
	return {
		...base,
		entries: {
			...base.entries,
			update: async () => {
				await wait(400);
				base.updateSnapshot((prev) => ({
					...prev,
					entries: prev.entries.map((entry) =>
						entry.id === DRAFT_ID
							? {
									...entry,
									fields: { ...entry.fields, title: "다른 곳의 제목" },
									updated_at: new Date(BASE_TIME + 5_000),
								}
							: entry,
					),
				}));
				throw new AdminClientError("CONFLICT", "충돌");
			},
		},
	};
}, 60_000);

export const PublishStopsAfterConflict: Story = {
	name: "회귀: 저장 중 발행을 눌렀는데 그 저장이 동시 수정 충돌로 끝나면, 발행하지 않는다",
	render: r5.render,
	play: async ({ canvas, canvasElement }) => {
		const title = await titleBox();
		await waitFor(() => expect(title.value).toBe("초안 글"));
		await userEvent.type(title, " 고침");
		await pressSave(canvasElement);
		await userEvent.click(canvas.getByRole("button", { name: "발행하기" }));
		await screen.findByText("동시 수정 충돌 비교", undefined, { timeout: 3000 });
		await wait(600);
		expect(r5.bag.calls["entries.publish"] ?? []).toHaveLength(0);
	},
};

const SEOUL_DATE = "2026-12-14T10:30:00+09:00";

const r6 = routedScene(() => {
	const base = seedFixtures((fixtures) => {
		fixtures.schema = makeBaseSchema({ eventAt: { type: "date", label: "행사 일시" } });
		const draft = fixtures.entries.find((entry) => entry.id === DRAFT_ID);
		if (draft) draft.fields = { ...draft.fields, eventAt: SEOUL_DATE };
	});
	return {
		...base,
		entries: {
			...base.entries,
			// core처럼 날짜를 UTC로 바꿔 돌려준다.
			update: async (input) => {
				const result = await base.entries.update(input);
				if (Array.isArray(result)) return result;
				const eventAt = result.fields.eventAt;
				const utc = typeof eventAt === "string" ? new Date(eventAt).toISOString() : eventAt;
				return { ...result, fields: { ...result.fields, eventAt: utc } } satisfies Entry;
			},
		},
	};
}, 60_000);

export const SavedEvenWhenServerReshapesDate: Story = {
	name: "회귀: 서버가 날짜를 다른 모양으로 돌려줘도 저장되면 저장됨이 된다",
	render: r6.render,
	play: async ({ canvasElement }) => {
		const title = await titleBox();
		await waitFor(() =>
			expect({ title: title.value, saved: isSaved(canvasElement) }).toEqual({ title: "초안 글", saved: true }),
		);
		await userEvent.type(title, " 고침");
		await pressSave(canvasElement);
		await waitFor(() => expect(r6.bag.calls["entries.update"] ?? []).toHaveLength(1));
		await wait(500);
		expect(isSaved(canvasElement)).toBe(true);
	},
};

const r7 = (() => {
	const bag = { calls: {} as Calls };
	function RerenderingEditor() {
		const [client] = useState(() => {
			const recorder = recordCalls(seedFixtures());
			bag.calls = recorder.calls;
			return recorder.client;
		});
		const [tick, setTick] = useState(0);
		useEffect(() => {
			const timer = setInterval(() => setTick((was) => was + 1), 100);
			return () => clearInterval(timer);
		}, []);
		return (
			<EditorProviders client={client}>
				<EditorPage
					collection="posts"
					id={DRAFT_ID}
					autosaveDelayMs={300}
					onBack={() => tick}
					onOpenEntry={() => tick}
				/>
			</EditorProviders>
		);
	}
	return { bag, render: () => <RerenderingEditor /> };
})();

export const AutosaveSurvivesRerenders: Story = {
	name: "회귀: 화면이 계속 다시 그려져도 자동 저장이 밀리지 않는다",
	render: r7.render,
	play: async () => {
		const title = await titleBox();
		await waitFor(() => expect(title.value).toBe("초안 글"));
		await userEvent.type(title, "!");
		await wait(700);
		expect(r7.bag.calls["entries.update"] ?? []).toHaveLength(1);
	},
};

const r8 = (() => {
	const bag = { calls: {} as Calls };
	return {
		bag,
		// StrictMode는 `useState`의 시작 함수를 두 번 부르므로, 클라이언트는 그리기 전에 하나만 만든다.
		render: () => {
			const recorder = recordCalls(seedFixtures());
			bag.calls = recorder.calls;
			return (
				<StrictMode>
					<EditorHarness client={recorder.client} collection="posts" id={DRAFT_ID} autosaveDelayMs={100} />
				</StrictMode>
			);
		},
	};
})();

export const SessionLivesUnderStrictMode: Story = {
	name: "회귀: StrictMode에서도 편집 세션이 살아 있어 자동 저장된다",
	render: r8.render,
	play: async ({ canvasElement }) => {
		const title = await titleBox();
		await waitFor(() => expect(title.value).toBe("초안 글"));
		await userEvent.type(title, "!");
		await waitFor(() => {
			expect({ updates: (r8.bag.calls["entries.update"] ?? []).length, saved: isSaved(canvasElement) }).toEqual({
				updates: 1,
				saved: true,
			});
		});
	},
};

const r9Server: { answer: () => void } = { answer: () => undefined };
const r9 = routedScene(() => {
	const base = seedFixtures();
	const answered = new Promise<void>((resolve) => {
		r9Server.answer = resolve;
	});
	return {
		...base,
		entries: {
			...base.entries,
			update: async (input) => {
				await answered;
				return base.entries.update(input);
			},
		},
	};
}, 100);

export const LeaveReasonStaysWhileOpen: Story = {
	name: "회귀: 나가기 확인 창을 연 채 자동 저장이 끝나도, 창을 연 순간의 이유가 그대로 남는다",
	render: r9.render,
	play: async ({ canvas }) => {
		const title = await titleBox();
		await waitFor(() => expect(title.value).toBe("초안 글"));
		await userEvent.type(title, "!");
		await press("글 목록");
		const dialog = within(await screen.findByRole("alertdialog"));
		expect(dialog.getByText("방금 고친 내용이 사라져요.")).toBeInTheDocument();

		// 창을 연 뒤에 서버가 답하게 해, 창이 떠 있는 동안 저장이 끝난다.
		await waitFor(() => expect(r9.bag.calls["entries.update"] ?? []).toHaveLength(1));
		r9Server.answer();
		await canvas.findByText("저장됨");
		expect([
			dialog.queryByText("방금 고친 내용이 사라져요.") !== null,
			dialog.queryByText("올리는 중인 파일이 글에 들어가지 않아요.") !== null,
		]).toEqual([true, false]);
	},
};

const relations = (() => {
	const bag: { names: unknown[]; release: () => void; create: ReturnType<typeof useRelationCreate>["create"] } = {
		names: [],
		release: () => undefined,
		create: async () => null,
	};
	const schema = makeBaseSchema();
	const locale = () => "ko";
	const pushToast = fn();
	function RelationCreator() {
		bag.create = useRelationCreate({ schema, locale, pushToast }).create;
		return null;
	}
	return {
		bag,
		render: () => {
			const client = seedFixtures();
			const held = new Promise<void>((resolve) => {
				bag.release = resolve;
			});
			const create = client.entries.create.bind(client.entries);
			bag.names = [];
			client.entries.create = async (input) => {
				bag.names.push(input.fields?.name);
				await held;
				return create(input);
			};
			return (
				<EditorProviders client={client}>
					<RelationCreator />
				</EditorProviders>
			);
		},
	};
})();

export const SameRelationNameIsCreatedOnce: Story = {
	name: "회귀: 관계 글을 만드는 동안 대소문자나 앞뒤 공백만 다른 같은 이름은 다시 만들지 않고, 다른 이름은 만든다",
	render: relations.render,
	play: async () => {
		const { bag } = relations;
		const results = ["News", "News", " news ", "NEWS", "Other"].map((name) => bag.create("tags", name));
		await waitFor(() => expect(bag.names).toEqual(["News", "Other"]));
		bag.release();
		const made = (await Promise.all(results)).map((id) => id !== null);
		expect(made).toEqual([true, false, false, false, true]);
	},
};
