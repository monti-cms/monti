import type { Meta, StoryObj } from "@storybook/react-vite";
import { createMemoryHistory } from "@tanstack/react-router";
import { useState } from "react";
import { configure, expect, fireEvent, screen, userEvent, waitFor, within } from "storybook/test";
import type { Entry } from "../data/types.ts";
import { entryQueries } from "../entities/entry/api/queries.ts";
import { entry, idOf } from "../fixtures/builders.ts";
import type { Canvas } from "../fixtures/story-actions.ts";
import { type AdminClient, AdminClientError } from "../shared/api/client.ts";
import { createMemoryClient, memoryTransport } from "../shared/api/memory-client.ts";
import { createAdminQueryClient } from "../shared/api/provider.tsx";
import { type PublicationReview, publicationReview } from "../shared/api/publication-review.ts";
import { MontiAdminApp } from "./monti-admin.tsx";

configure({ asyncUtilTimeout: 5000 });

const meta = {
	title: "Tests/App/Reviewed Selection",
	parameters: { layout: "fullscreen" },
	beforeEach: () => localStorage.clear(),
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const A = { id: idOf(1, 1), name: "수정할 항목", saved: "내가 수정한 항목" };
const B = { id: idOf(1, 2), name: "그대로 둘 항목", saved: "다시 고른 항목" };
const C = { id: idOf(1, 3), name: "범위 바꿀 항목", saved: "범위 바꾼 항목" };

function createRig() {
	const base = createMemoryClient({ scenario: "empty" });
	base.updateSnapshot((prev) => ({
		...prev,
		entries: [A, B, C].map(({ name }, index) =>
			entry({ n: index + 1, collection: "tags", age: index + 1, locales: { ko: "draft" }, fields: { name } }),
		),
	}));
	const queryClient = createAdminQueryClient();
	const history = createMemoryHistory({ initialEntries: ["/c/tags"] });
	const saves: Entry[] = [];
	const publishes: PublicationReview[] = [];
	let pending: { started: PromiseWithResolvers<void>; release: PromiseWithResolvers<boolean> } | undefined;
	const client: AdminClient = {
		...base,
		entries: {
			...base.entries,
			update: async (input) => {
				const gate = pending;
				pending = undefined;
				if (gate) {
					gate.started.resolve();
					if (!(await gate.release.promise)) throw new AdminClientError("INTERNAL_ERROR", "저장 실패");
				}
				const result = await base.entries.update(input);
				if (!Array.isArray(result)) saves.push(result);
				return result;
			},
			publish: (input) => {
				publishes.push(input);
				return base.entries.publish(input);
			},
		},
	};
	const read = (id: string) => base.entries.get({ id, locale: "ko", draft: true });
	return {
		client,
		queryClient,
		history,
		saves,
		publishes,
		read,
		hold: () => {
			const gate = { started: Promise.withResolvers<void>(), release: Promise.withResolvers<boolean>() };
			pending = gate;
			return gate;
		},
		remoteSave: async (id: string, name: string) => {
			const { version } = await read(id);
			await base.entries.update({ id, locale: "ko", fields: { name }, expected_version: version });
			await queryClient.invalidateQueries({ queryKey: entryQueries.all });
		},
	};
}
type Rig = ReturnType<typeof createRig>;

function scene() {
	let rig: Rig;
	function Scene() {
		const [own] = useState(createRig);
		rig = own;
		return (
			<MontiAdminApp
				client={own.client}
				queryClient={own.queryClient}
				history={own.history}
				transport={memoryTransport}
			/>
		);
	}
	return { render: () => <Scene />, rig: () => rig };
}

async function select(canvas: Canvas, ...names: string[]) {
	for (const name of names) await userEvent.click(await canvas.findByRole("checkbox", { name: `${name} 고르기` }));
}
async function startSave(canvas: Canvas, name: string, next: string) {
	await userEvent.click(await canvas.findByRole("link", { name }));
	await queueSave(canvas, next);
}
async function queueSave(canvas: Canvas, next: string) {
	const textbox = await canvas.findByRole("textbox", { name: "이름" });
	// 한 번의 필드 입력으로 직접 저장과 자동 저장 타이머의 경합을 피한다.
	fireEvent.change(textbox, { target: { value: next } });
	const save = (await canvas.findByRole("button", { name: "저장" })) as HTMLButtonElement;
	if (!save.disabled) await userEvent.click(save);
}
async function closeSaved(canvas: Canvas, name: string) {
	await canvas.findByText("저장됨");
	await userEvent.click(canvas.getByRole("button", { name: "상세 닫기" }));
	await canvas.findByRole("link", { name });
}
async function closeUnsaved(canvas: Canvas) {
	await userEvent.click(canvas.getByRole("button", { name: "상세 닫기" }));
	await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "나가기" }));
	await waitFor(() => {
		if (canvas.queryByRole("button", { name: "상세 닫기" })) throw new Error("상세 패널이 아직 열려 있다");
	});
}
async function publish(canvas: Canvas, status?: string) {
	const bar = canvas.getByRole("toolbar", { name: "일괄 작업" });
	await userEvent.click(within(bar).getByRole("button", { name: "공개" }));
	if (status) await canvas.findByText(status, { exact: true });
	await waitFor(() => {
		if (canvas.queryByRole("toolbar", { name: "일괄 작업" })) throw new Error("일괄 작업이 끝나지 않았다");
	});
}
const checkedNames = (canvas: Canvas) =>
	canvas
		.getAllByRole("checkbox", { checked: true })
		.map((checkbox: HTMLElement) => checkbox.getAttribute("aria-label"));

const own = scene();
export const OwnPanelSave: Story = {
	name: "ADM-APP-74 상세 패널에서 내 저장 뒤에도 선택한 두 항목을 공개한다",
	render: own.render,
	play: async ({ canvas }) => {
		const rig = own.rig();
		const a = publicationReview(await rig.read(A.id));
		const b = publicationReview(await rig.read(B.id));
		await select(canvas, A.name, B.name);
		const first = rig.hold();
		let second: ReturnType<Rig["hold"]> | undefined;
		let third: ReturnType<Rig["hold"]> | undefined;
		try {
			await startSave(canvas, A.name, "첫 번째 수정");
			await first.started.promise;
			second = rig.hold();
			await queueSave(canvas, "두 번째 수정");
			first.release.resolve(true);
			await second.started.promise;
			third = rig.hold();
			await queueSave(canvas, A.saved);
			second.release.resolve(true);
			await third.started.promise;
		} finally {
			first.release.resolve(true);
			second?.release.resolve(true);
			third?.release.resolve(true);
		}
		await closeSaved(canvas, A.saved);
		// ADM-APP-74.1
		expect(checkedNames(canvas).sort()).toEqual([`${A.saved} 고르기`, `${B.name} 고르기`].sort());
		await publish(canvas);
		// ADM-APP-74.2
		expect({
			requests: rig.publishes,
			savedNames: rig.saves.map((saved) => saved.fields.name),
			states: [(await rig.read(A.id)).locales.ko, (await rig.read(B.id)).locales.ko],
		}).toEqual({
			requests: [{ ...a, expected_version: rig.saves[2]?.version }, b],
			savedNames: ["첫 번째 수정", "두 번째 수정", A.saved],
			states: ["published", "published"],
		});
	},
};

const foreign = scene();
export const ForeignThenOwnPanelSave: Story = {
	name: "ADM-APP-75 다른 편집기에서 바뀐 항목은 내 저장 뒤에도 옛 선택 검토본으로 공개한다",
	render: foreign.render,
	play: async ({ canvas }) => {
		const rig = foreign.rig();
		const a = publicationReview(await rig.read(A.id));
		const b = publicationReview(await rig.read(B.id));
		await select(canvas, A.name, B.name);
		await rig.remoteSave(A.id, "다른 편집기에서 바꾼 항목");
		await startSave(canvas, "다른 편집기에서 바꾼 항목", A.saved);
		await closeSaved(canvas, A.saved);
		await publish(canvas, "1건 완료, 1건 실패");
		// ADM-APP-75.1
		expect(rig.publishes).toEqual([a, b]);
		// ADM-APP-75.2
		expect([(await rig.read(A.id)).locales.ko, (await rig.read(B.id)).locales.ko]).toEqual(["draft", "published"]);
	},
};

const delayed = scene();
export const FailedOrChangedSelection: Story = {
	name: "ADM-APP-76 실패한 저장이나 도중에 바뀐 선택은 검토값을 갱신하지 않는다",
	render: delayed.render,
	play: async ({ canvas }) => {
		const rig = delayed.rig();
		const a = publicationReview(await rig.read(A.id));
		await select(canvas, A.name);
		let gate = rig.hold();
		try {
			await startSave(canvas, A.name, A.saved);
			await gate.started.promise;
		} finally {
			gate.release.resolve(false);
		}
		await waitFor(() => {
			if ((canvas.getByRole("button", { name: "저장" }) as HTMLButtonElement).disabled)
				throw new Error("저장 실패 응답을 기다린다");
		});
		await closeUnsaved(canvas);
		await publish(canvas, "공개했어요");
		// ADM-APP-76.1
		expect(rig.publishes).toEqual([a]);

		// 응답이 늦는 동안 다시 같은 항목을 고르는 경우, 또는 검색으로 범위를 바꾸고 고르는 경우.
		const results: PublicationReview[][] = [];
		const expected: PublicationReview[][] = [];
		for (const [tag, scopeChange] of [
			[B, false],
			[C, true],
		] as const) {
			rig.publishes.length = 0;
			expected.push([publicationReview(await rig.read(tag.id))]);
			await select(canvas, tag.name);
			gate = rig.hold();
			try {
				await startSave(canvas, tag.name, tag.saved);
				await gate.started.promise;
				await closeUnsaved(canvas);
				if (scopeChange) {
					const search = canvas.getByPlaceholderText("검색");
					await userEvent.type(search, "범위");
					await userEvent.keyboard("{Enter}");
					await waitFor(() => {
						if (canvas.queryByRole("link", { name: B.saved })) throw new Error("검색 범위가 아직 바뀌지 않았다");
					});
				} else {
					await select(canvas, tag.name);
				}
				await select(canvas, tag.name);
			} finally {
				gate.release.resolve(true);
			}
			await canvas.findByRole("link", { name: tag.saved });
			await publish(canvas, "0건 완료, 1건 실패");
			results.push([...rig.publishes]);
		}
		// ADM-APP-76.2
		expect(results).toEqual(expected);
	},
};
