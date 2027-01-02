import { QueryClient } from "@tanstack/react-query";
import { expect, it } from "vitest";
import type { Entry } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import { saveStep } from "../model/editor-session.ts";
import { createEditorSession, type EditorSession } from "./editor-session.ts";
import { DRAFT_ID, makeBaseSchema, makeDoc, PUBLISHED_ID, seedFixtures } from "./story-fixtures.ts";

type Publication = "publish" | "unpublish";
const collection = makeBaseSchema().collections.posts;
const remoteBody = makeDoc("다른 편집기의 본문");
const remoteFields = { title: "다른 제목", summary: "다른 요약" };

function begin(client: AdminClient, entry: Entry) {
	const queryClient = new QueryClient();
	const detail = entryQueries.detail(client, entry.id, entry.locale);
	const session = createEditorSession({
		client,
		queryClient,
		collectionKey: "posts",
		collection,
		hasBody: true,
		entry,
		autosaveDelayMs: 60_000,
		handlers: { current: { created: () => undefined, openSettings: () => undefined, notice: () => undefined } },
	});
	session.attach();
	return {
		session,
		key: detail.queryKey,
		refresh: async () => {
			await queryClient.fetchQuery(detail);
			const current = queryClient.getQueryData<Entry>(detail.queryKey);
			if (!current) throw new Error("현재 작업본 조회 결과가 필요하다");
			session.receive(current, detail.queryKey);
		},
	};
}

const editTitle = (session: EditorSession, title: string) =>
	session.edit((draft) => ({ ...draft, fields: { ...draft.fields, title } }));

async function scenes(operation: Publication, hold?: (client: AdminClient) => AdminClient) {
	const client = seedFixtures();
	const id = operation === "publish" ? DRAFT_ID : PUBLISHED_ID;
	const read = () => client.entries.get({ id, locale: "ko", draft: true });
	const initial = await read();
	const aView = begin(hold ? hold(client) : client, initial);
	const bView = begin(client, initial);
	const a = aView.session;
	const b = bView.session;
	const remoteEdit = async () => {
		b.edit((draft) => ({ ...draft, fields: { ...draft.fields, ...remoteFields }, body: remoteBody }));
		const saved = await b.save();
		if (!saved) throw new Error("다른 세션이 저장되지 않았다");
		return saved;
	};
	return { a, b, initial, read, remoteEdit, refreshA: aView.refresh, detailKey: aView.key };
}

it("회귀: 발행과 발행 취소 후 다른 세션의 내용을 받아 다음 입력으로 변경을 덮지 않는다", async () => {
	for (const operation of ["publish", "unpublish"] as const) {
		const { a, b, read, remoteEdit } = await scenes(operation);
		try {
			await remoteEdit();
			await a[operation]();
			expect(a.getState().draft).toMatchObject({ fields: remoteFields, body: remoteBody });
			expect(a.getState().conflict).toBeNull();
			editTitle(a, "내가 이어서 쓴 제목");
			await a.save();
			const final = await read();
			expect(final.fields).toMatchObject({ title: "내가 이어서 쓴 제목", summary: remoteFields.summary });
			expect(final.body).toEqual(remoteBody);
		} finally {
			a.detach();
			b.detach();
		}
	}
});

it("회귀: 발행과 발행 취소 중 내 입력과 다른 세션 변경이 겹치면 기존 충돌 선택을 기다린다", async () => {
	for (const operation of ["publish", "unpublish"] as const) {
		let release: () => void = () => undefined;
		let started: () => void = () => undefined;
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const began = new Promise<void>((resolve) => {
			started = resolve;
		});
		const { a, b, read, remoteEdit } = await scenes(operation, (client) => ({
			...client,
			entries: {
				...client.entries,
				[operation]: async (input: Parameters<AdminClient["entries"][Publication]>[0]) => {
					started();
					await gate;
					return client.entries[operation](input);
				},
			},
		}));
		try {
			const remote = await remoteEdit();
			const task = a[operation]();
			await began;
			editTitle(a, "내 미저장 제목");
			release();
			await task;
			const state = a.getState();
			expect(state.draft.fields.title).toBe("내 미저장 제목");
			expect(state.conflict?.latestEntry).toMatchObject({ fields: remote.fields, body: remoteBody });
			expect(saveStep(state, "auto")).toBe("blocked");
			expect((await read()).fields).toEqual(remote.fields);
			a.loadLatest();
			expect(a.getState().draft).toMatchObject({ fields: remoteFields, body: remoteBody });
			expect(a.getState().conflict).toBeNull();
		} finally {
			release();
			a.detach();
			b.detach();
		}
	}
});

it("회귀: 다시 읽은 작업본은 깨끗한 편집기에 반영하고 미저장 변경이 있으면 충돌로 지킨다", async () => {
	const { a, b, initial, remoteEdit, read, refreshA, detailKey } = await scenes("publish");
	try {
		const remote = await remoteEdit();
		await refreshA();
		expect(a.getState().draft).toMatchObject({ fields: remoteFields, body: remoteBody });
		const clean = a.getState();
		a.receive(initial, detailKey);
		a.receive({ ...remote, id: "다른 글" }, detailKey);
		expect(a.getState()).toBe(clean);
		editTitle(a, "내 미저장 제목");
		b.edit((draft) => ({ ...draft, fields: { ...draft.fields, summary: "또 다른 요약" } }));
		await b.save();
		const latest = await read();
		await refreshA();
		expect(a.getState().draft.fields.title).toBe("내 미저장 제목");
		expect(a.getState().conflict?.latestEntry).toEqual(latest);
		expect(saveStep(a.getState(), "auto")).toBe("blocked");
	} finally {
		a.detach();
		b.detach();
	}
});

it("회귀: 발행 응답을 기다리던 같은 시각의 옛 조회는 방금 받은 발행 상태를 덮지 않는다", async () => {
	let release: () => void = () => undefined;
	let started: () => void = () => undefined;
	const gate = new Promise<void>((resolve) => {
		release = resolve;
	});
	const began = new Promise<void>((resolve) => {
		started = resolve;
	});
	const { a, b, initial, refreshA } = await scenes("publish", (client) => ({
		...client,
		entries: {
			...client.entries,
			publish: async (input) => {
				started();
				await gate;
				return client.entries.publish(input);
			},
		},
	}));
	try {
		const task = a.publish();
		await began;
		await refreshA();
		release();
		await task;
		await Promise.resolve();
		expect(a.getState().entry.locales.ko).toBe("published");
		expect(a.getState().draft.fields).toEqual(initial.fields);
		expect(a.getState().docVersion).toBe(0);
	} finally {
		release();
		a.detach();
		b.detach();
	}
});
