import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import type { AdminClient } from "../../../shared/api/client.ts";
import { AdminClientError, transportFailure } from "../../../shared/api/client.ts";
import { DRAFT_ID, seedFixtures, TAG_ID } from "./story-fixtures.ts";
import { EditorHarness, SideEditorHarness } from "./story-harness.tsx";

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Save recovery",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;
type Mode = "offline" | "equal" | "foreign" | "undo" | "malformed" | "partial";
type Case = { mode: Mode; side?: boolean; extra?: boolean };

function gate() {
	let release: () => void = () => undefined;
	const promise = new Promise<void>((resolve) => {
		release = resolve;
	});
	return { promise, release };
}

/** 첫 응답과 복구 조회를 시험이 풀어 준다. 서버 값은 같은 메모리 어댑터에 실제로 쓰고 읽는다. */
function recoveryClient({ mode, side }: Case) {
	const base = seedFixtures();
	const id = side ? TAG_ID : DRAFT_ID;
	const key = side ? "name" : "title";
	const first = gate();
	const read = gate();
	const seen: string[] = [];
	const patches: { token: unknown; value: unknown }[] = [];
	const initial = base.entries.get({ id, locale: "ko", draft: true });
	let failed = false;
	let firstApplied = false;
	let firstStored: unknown;
	const client: AdminClient = {
		...base,
		entries: {
			...base.entries,
			get: async (input) => {
				if (failed && input.id === id && input.draft) {
					seen.push("get");
					await read.promise;
				}
				return base.entries.get(input);
			},
			update: async (input) => {
				if (!("id" in input)) return base.entries.update(input);
				seen.push("update");
				patches.push({ token: input.expected_version, value: input.fields?.[key] });
				if (patches.length > 1) return base.entries.update(input);
				if (mode !== "offline") {
					const updated = await base.entries.update(
						mode === "foreign" ? { ...input, fields: { ...input.fields, [key]: "다른 곳의 제목" } } : input,
					);
					firstStored = Array.isArray(updated) ? undefined : updated.fields[key];
				}
				firstApplied = true;
				await first.promise;
				failed = true;
				if (mode === "partial") {
					const current = await base.entries.get({ id, locale: "ko", draft: true });
					return {
						id,
						collection: current.collection,
						locale: current.locale,
						version: current.version,
					} as typeof current;
				}
				throw mode === "malformed" ? new AdminClientError("INTERNAL_ERROR", "응답 불명") : transportFailure();
			},
		},
	};
	return {
		client,
		initial,
		seen,
		patches,
		first,
		read,
		key,
		id,
		firstApplied: () => firstApplied,
		firstStored: () => firstStored,
		onBack: fn(),
	};
}

function scene(cases: Case[]) {
	const bag: { current: ReturnType<typeof recoveryClient> | null; next: (index: number) => void } = {
		current: null,
		next: () => undefined,
	};
	function Surface({ scenario }: { scenario: Case }) {
		const [data] = useState(() => recoveryClient(scenario));
		bag.current = data;
		const props = { client: data.client, id: data.id, autosaveDelayMs: 250 };
		return scenario.side ? (
			<SideEditorHarness {...props} collection="tags" onClose={data.onBack} />
		) : (
			<EditorHarness {...props} collection="posts" onBack={data.onBack} />
		);
	}
	function Scenes() {
		const [index, select] = useState(0);
		bag.next = select;
		return <Surface key={index} scenario={cases[index]} />;
	}
	return { bag, render: () => <Scenes /> };
}

async function openCase({ bag }: ReturnType<typeof scene>, index: number) {
	const previous = bag.current;
	if (index > 0) {
		bag.next(index);
		await waitFor(() => {
			if (bag.current === previous) throw new Error("다음 장면 대기");
		});
	}
	const data = bag.current;
	if (!data) throw new Error("편집 화면이 준비되지 않았다");
	return data;
}

async function firstApplied(data: ReturnType<typeof recoveryClient>) {
	await waitFor(() => {
		if (!data.firstApplied()) throw new Error("첫 저장 대기");
	});
}

const errorText = "서버에 닿지 못했어요. 다시 시도해 주세요.";
const title = (surface: Case) =>
	screen.findByRole<HTMLInputElement | HTMLTextAreaElement>("textbox", { name: surface.side ? "이름" : "제목" });
async function input(value: string, surface: Case) {
	const box = await title(surface);
	await userEvent.click(box);
	box.setSelectionRange(0, box.value.length);
	await userEvent.paste(value);
	await waitFor(() => {
		if (box.value !== value) throw new Error("입력 반영 대기");
	});
	return box;
}

const offlineCases: Case[] = [{ mode: "offline" }, { mode: "offline", side: true, extra: true }];
const offline = scene(offlineCases);
export const RecoverExistingAutosave: Story = {
	name: "ADM-EDT-69 기존 글의 자동 저장 연결 오류 뒤 원래 저장 기준으로 저장한다",
	render: offline.render,
	play: async ({ canvas }) => {
		const results = [];
		for (const [index, scenario] of offlineCases.entries()) {
			const data = await openCase(offline, index);
			const initial = await data.initial;
			const value = "복구할 입력";
			await input(value, scenario);
			await firstApplied(data);
			data.first.release();
			await canvas.findByText(errorText);
			const failed = { notice: Boolean(canvas.getByText(errorText)), input: (await title(scenario)).value };
			await waitFor(() => {
				if (!data.seen.includes("get")) throw new Error("복구 조회 대기");
			});
			const before = [...data.seen];
			const finalValue = scenario.extra ? "복구 중 추가한 입력" : value;
			if (scenario.extra) await input(finalValue, scenario);
			data.read.release();
			await canvas.findByText("저장됨");
			results.push({
				failed,
				before,
				patches: data.patches.slice(1),
				token: initial.version,
				finalValue,
				saved: Boolean(canvas.getByText("저장됨")),
			});
		}
		// ADM-EDT-69.1
		expect(results.map((r) => r.failed)).toEqual(offlineCases.map(() => ({ notice: true, input: "복구할 입력" })));
		// ADM-EDT-69.2
		expect(results.map((r) => r.before)).toEqual(offlineCases.map(() => ["update", "get"]));
		// ADM-EDT-69.3
		expect(results.map((r) => r.patches)).toEqual(results.map((r) => [{ token: r.token, value: r.finalValue }]));
		// ADM-EDT-69.4
		expect(results.map((r) => r.saved)).toEqual([true, true]);
	},
};

const compareCases: Case[] = [{ mode: "equal" }, { mode: "foreign", side: true }];
const compare = scene(compareCases);
export const UnconfirmedVersionConflict: Story = {
	name: "ADM-EDT-70 응답 불명 뒤 작업본 버전이 바뀌었으면 자동 저장하지 않는다",
	render: compare.render,
	play: async ({ canvas }) => {
		const results = [];
		for (const [index, scenario] of compareCases.entries()) {
			const data = await openCase(compare, index);
			const box = await input("내 입력", scenario);
			await firstApplied(data);
			const expectedStored = scenario.mode === "equal" ? "내 입력" : "다른 곳의 제목";
			if (data.patches[0]?.value !== "내 입력" || data.firstStored() !== expectedStored)
				throw new Error(`첫 저장 장면 불일치: ${String(data.patches[0]?.value)} / ${String(data.firstStored())}`);
			data.first.release();
			await canvas.findByText(errorText);
			data.read.release();
			const dialog = await screen.findByRole("dialog", { name: "동시 수정 충돌 비교" });
			const compareView = within(dialog);
			results.push({
				comparison: {
					mine: Boolean(compareView.getByText("내 수정본")),
					latest: Boolean(compareView.getByText("최신본")),
					local: box.value,
					firstSent: data.patches[0]?.value,
					firstStored: data.firstStored(),
					mineRow: Boolean(compareView.queryByText("내 입력", { exact: true })),
					different: Boolean(compareView.queryByText("다른 곳의 제목")),
				},
				writes: data.patches.length,
				saved: Boolean(canvas.queryByText("저장됨")),
			});
		}
		// ADM-EDT-70.1
		expect(results.map((r) => r.comparison)).toEqual([
			{
				mine: true,
				latest: true,
				local: "내 입력",
				firstSent: "내 입력",
				firstStored: "내 입력",
				mineRow: false,
				different: false,
			},
			{
				mine: true,
				latest: true,
				local: "내 입력",
				firstSent: "내 입력",
				firstStored: "다른 곳의 제목",
				mineRow: true,
				different: true,
			},
		]);
		// ADM-EDT-70.2
		expect(results.map((r) => r.writes)).toEqual([1, 1]);
		// ADM-EDT-70.3
		expect(results.map((r) => r.saved)).toEqual([false, false]);
	},
};

const undoCases: Case[] = [{ mode: "undo", side: true }, { mode: "malformed" }];
const undo = scene(undoCases);
export const UndoDuringUnknownSave: Story = {
	name: "ADM-EDT-71 저장 응답을 잃고 예전 값으로 되돌려도 저장됐다고 표시하지 않는다",
	render: undo.render,
	play: async ({ canvas }) => {
		const results = [];
		for (const [index, scenario] of undoCases.entries()) {
			const data = await openCase(undo, index);
			const initial = await data.initial;
			const original = String(initial.fields[data.key]);
			await input("저장할 중간값", scenario);
			await firstApplied(data);
			await input(original, scenario);
			data.first.release();
			await canvas.findByText(errorText);
			const notSaved = Boolean(canvas.getByText("저장 안 됨"));
			const save = canvas.getByRole<HTMLButtonElement>("button", { name: /^저장$/ });
			const enabled = !save.disabled;
			await userEvent.click(canvas.getByRole("button", { name: scenario.side ? "상세 닫기" : "글 목록" }));
			const leave = await screen.findByRole("alertdialog", { name: "저장하지 않고 나갈까요?" });
			await userEvent.click(within(leave).getByRole("button", { name: "취소" }));
			const retained = { value: (await title(scenario)).value, left: data.onBack.mock.calls.length };
			await userEvent.click(save);
			data.read.release();
			const dialog = await screen.findByRole("dialog", { name: "동시 수정 충돌 비교" });
			results.push({
				notSaved,
				enabled,
				asked: Boolean(leave),
				retained,
				original,
				conflict: { opened: Boolean(dialog), writes: data.patches.length },
			});
		}
		// ADM-EDT-71.1
		expect(results.map((r) => r.notSaved)).toEqual([true, true]);
		// ADM-EDT-71.2
		expect(results.map((r) => r.enabled)).toEqual([true, true]);
		// ADM-EDT-71.3
		expect(results.map((r) => r.asked)).toEqual([true, true]);
		// ADM-EDT-71.4
		expect(results.map((r) => r.retained)).toEqual(results.map((r) => ({ value: r.original, left: 0 })));
		// ADM-EDT-71.5
		expect(results.map((r) => r.conflict)).toEqual(undoCases.map(() => ({ opened: true, writes: 1 })));
	},
};

const partialCase: Case = { mode: "partial", side: true };
const partial = scene([partialCase]);
export const PartialSaveResponseIsUnconfirmed: Story = {
	name: "회귀: 저장 성공 응답의 JSON에 필요한 글 값이 빠지면 예전 입력과 저장 기준을 지킨다",
	render: partial.render,
	play: async ({ canvas }) => {
		const data = await openCase(partial, 0);
		const initial = await data.initial;
		const original = String(initial.fields.name);
		await input("서버에 저장된 중간값", partialCase);
		await firstApplied(data);
		await input(original, partialCase);
		data.first.release();
		await canvas.findByText(errorText);
		const save = canvas.getByRole<HTMLButtonElement>("button", { name: /^저장$/ });
		expect({
			status: Boolean(canvas.getByText("저장 안 됨")),
			enabled: !save.disabled,
			input: (await title(partialCase)).value,
			writes: data.patches.length,
		}).toEqual({ status: true, enabled: true, input: original, writes: 1 });
		await userEvent.click(save);
		data.read.release();
		const dialog = await screen.findByRole("dialog", { name: "동시 수정 충돌 비교" });
		expect({
			latest: Boolean(within(dialog).queryByText("서버에 저장된 중간값")),
			writes: data.patches.length,
		}).toEqual({ latest: true, writes: 1 });
	},
};
