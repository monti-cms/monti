import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, it } from "vitest";
import type { Entry } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import { type PublicationReview, publicationReview } from "../../../shared/api/publication-review.ts";
import { createEditorSession, type EditorSession } from "./editor-session.ts";
import { makeBaseSchema, makeDoc, PUBLISHED_ID, seedFixtures } from "./story-fixtures.ts";

async function scene(holdFirst = false) {
	const base = seedFixtures();
	const read = (draft: boolean) => base.entries.get({ id: PUBLISHED_ID, locale: "ko", draft });
	const original = await read(true);
	const publishes: PublicationReview[] = [],
		unpublishes: PublicationReview[] = [],
		notices: string[] = [];
	const started = Promise.withResolvers<void>(),
		release = Promise.withResolvers<void>();
	const saves: Entry[] = [];
	const client: AdminClient = {
		...base,
		entries: {
			...base.entries,
			update: async (input) => {
				const result = await base.entries.update(input);
				if (!Array.isArray(result)) {
					saves.push(result);
					if (saves.length === 1 && holdFirst) {
						started.resolve();
						await release.promise;
					}
				}
				return result;
			},
			publish: (input) => {
				publishes.push(input);
				return base.entries.publish(input);
			},
			unpublish: (input) => {
				unpublishes.push(input);
				return base.entries.unpublish(input);
			},
		},
	};
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
	const session = createEditorSession({
		entry: original,
		client,
		queryClient,
		collectionKey: "posts",
		collection: makeBaseSchema().collections.posts,
		hasBody: true,
		autosaveDelayMs: 60_000,
		handlers: {
			current: {
				created: () => undefined,
				openSettings: () => undefined,
				notice: (notice) => {
					notices.push(notice.kind);
				},
			},
		},
	});
	session.attach();
	const detail = entryQueries.detail(client, PUBLISHED_ID, "ko");
	const observer = new QueryObserver(queryClient, detail);
	const unsubscribe = observer.subscribe((result) => {
		if (result.data) session.receive(result.data, detail.queryKey);
	});
	const refresh = async () => {
		await observer.refetch();
	};
	await refresh();
	const otherEdit = async () => {
		const latest = await read(true);
		const result = await base.entries.update({
			id: PUBLISHED_ID,
			locale: "ko",
			expected_version: latest.version,
			fields: { ...latest.fields, title: "다른 편집기 제목", summary: "다른 편집기 요약" },
			body: makeDoc("다른 편집기 본문"),
		});
		if (Array.isArray(result)) throw new Error("편집 중인 글의 작업본을 기다린다");
		return result;
	};
	const otherPublish = async () =>
		base.entries.publish({ ...publicationReview(await read(true)), published_at: "2027-01-01T11:12:00.000Z" });
	return {
		session,
		read,
		refresh,
		otherEdit,
		otherPublish,
		changeSchema: async () => {
			const schema = await base.schema.get();
			delete schema.collections.posts.fields.cover;
			await base.schema.update({ collections: schema.collections });
		},
		saves,
		publishes,
		unpublishes,
		notices,
		started: started.promise,
		release: release.resolve,
		close: () => {
			release.resolve();
			unsubscribe();
			session.detach();
			queryClient.clear();
		},
	};
}

/** 공개본 조회의 locales는 지금 작업본 상태를 함께 나타낸다. 공개본 자체의 스냅샷은 그 정보만 빼고 비교한다. */
function liveSnapshot({ locales: _locales, ...entry }: Entry) {
	return entry;
}

const title = (session: EditorSession, text: string) =>
	session.edit((draft) => ({ ...draft, fields: { ...draft.fields, title: text } }));

it("ADM-EDT-67 다른 편집의 변경 뒤에 내 저장을 이어도 이전 발행 검토를 새 작업본으로 바꾸지 않는다", async () => {
	const sc = await scene();
	try {
		const publicEntry = await sc.read(false);
		const review = sc.session.reviewPublication();
		title(sc.session, "이전 자기 저장");
		if (!(await sc.session.save())) throw new Error("첫째 자기 저장이 실패했다");
		await sc.otherEdit();
		await sc.refresh();
		title(sc.session, "마지막 자기 저장");
		const last = await sc.session.save();
		if (!last) throw new Error("마지막 자기 저장이 실패했다");
		await sc.session.publish(undefined, undefined, review);
		// ADM-EDT-67.1
		expect(sc.publishes).toEqual([review]);
		// ADM-EDT-67.2
		expect(sc.notices).toEqual(["publishStale"]);
		// ADM-EDT-67.3
		expect(sc.session.getState().draft).toMatchObject({ fields: last.fields, body: last.body });
		// ADM-EDT-67.4
		expect(liveSnapshot(await sc.read(false))).toEqual(liveSnapshot(publicEntry));
	} finally {
		sc.close();
	}
});

it("회귀: 저장 응답보다 먼저 자기 작업본이 다시 조회되어도 줄에 선 다음 저장까지 이어서 발행한다", async () => {
	const sc = await scene(true);
	try {
		const review = sc.session.reviewPublication();
		title(sc.session, "첫 번째 자기 저장");
		const first = sc.session.save();
		await sc.started;
		await sc.refresh();
		title(sc.session, "두 번째 자기 저장");
		const second = sc.session.save();
		const publishing = sc.session.publish(undefined, undefined, review);
		sc.release();
		await Promise.all([first, second, publishing]);
		expect({ requests: sc.publishes, title: (await sc.read(false)).fields.title, notices: sc.notices }).toEqual({
			requests: [{ ...review, expected_version: sc.saves[1]?.version }],
			title: "두 번째 자기 저장",
			notices: ["published"],
		});
	} finally {
		sc.close();
	}
});

it("회귀: 자기 저장 응답보다 먼저 다른 편집기의 최신 작업본을 다시 조회하면 이전 검토로 발행하지 못한다", async () => {
	const sc = await scene(true);
	try {
		const review = sc.session.reviewPublication();
		const oldLive = await sc.read(false);
		title(sc.session, "내 저장 제목");
		const saving = sc.session.save();
		await sc.started;
		const remote = await sc.otherEdit();
		await sc.refresh();
		sc.release();
		await saving;
		await sc.refresh();
		await sc.session.publish(undefined, undefined, review);
		expect({
			requests: sc.publishes,
			draft: sc.session.getState().draft.fields,
			publicEntry: liveSnapshot(await sc.read(false)),
			notices: sc.notices,
		}).toEqual({
			requests: [review],
			draft: remote.fields,
			publicEntry: liveSnapshot(oldLive),
			notices: ["publishStale"],
		});
		title(sc.session, "내 다음 제목");
		await sc.session.save();
		const next = await sc.read(true);
		expect({ fields: next.fields, body: next.body }).toEqual({
			fields: { ...remote.fields, title: "내 다음 제목" },
			body: remote.body,
		});
	} finally {
		sc.close();
	}
});

it("회귀: 내 저장 뒤 다른 편집기가 공개본을 재발행하면 처음 검토한 공개본 버전으로만 취소를 요청한다", async () => {
	const sc = await scene();
	try {
		const review = sc.session.reviewPublication();
		title(sc.session, "내 저장 제목");
		await sc.session.save();
		const latestLive = await sc.otherPublish();
		await sc.refresh();
		const done = await sc.session.unpublish(review);
		expect({
			done,
			request: sc.unpublishes[0]?.expected_published_version,
			publicEntry: await sc.read(false),
			notices: sc.notices,
		}).toEqual({
			done: false,
			request: review.expected_published_version,
			publicEntry: latestLive,
			notices: ["unpublishStale"],
		});
	} finally {
		sc.close();
	}
});

it("회귀: 내용과 날짜가 같아도 스키마 세대가 다른 작업본 위의 자기 저장은 옛 검토를 이어가지 않는다", async () => {
	const sc = await scene();
	try {
		const review = sc.session.reviewPublication();
		const before = await sc.read(true);
		await sc.changeSchema();
		const changed = await sc.read(true);
		await sc.refresh();
		title(sc.session, "새 세대의 내 저장");
		const saved = await sc.session.save();
		if (!saved) throw new Error("새 세대의 저장이 실패했다");
		await sc.session.publish(undefined, undefined, review);
		expect({
			oldDate: changed.updated_at,
			changed: changed.version !== before.version,
			request: sc.publishes,
			notices: sc.notices,
			title: sc.session.getState().draft.fields.title,
		}).toEqual({
			oldDate: before.updated_at,
			changed: true,
			request: [review],
			notices: ["publishStale"],
			title: "새 세대의 내 저장",
		});
	} finally {
		sc.close();
	}
});
