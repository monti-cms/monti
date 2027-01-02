import type { AdminPluginApi, AdminPluginContext } from "@monti-cms/admin";
import type { Doc } from "@monti-cms/core";
import { TooltipProvider } from "@monti-cms/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { beforeEach, onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";
import type { RestoreWarning, Revision, RevisionsListInput } from "../../../types.ts";
import revisionsAdmin from "../../index.ts";
import "../../../../dev/styles.css";

// 이력 화면을 진짜 브라우저에 띄우는 도구. 서버 대신 이력 배열 하나를 읽고 고치는 가짜 `api`를 건넨다.

type Entry = NonNullable<AdminPluginContext["entry"]>;
type Schema = NonNullable<AdminPluginContext["collectionSchema"]>;

const UPDATED_AT = "2026-12-27T08:00:00.000Z";
export const ENTRY_VERSION = "v1:1:1";

export const doc = (...texts: string[]): Doc => ({
	blocks: texts.map((text, index) => ({
		id: `block-${index}`,
		type: "paragraph",
		content: [{ type: "text", text }],
	})),
});

export const revision = (version: number, change: Partial<Revision> = {}): Revision => ({
	id: `r${version}`,
	entry_id: "e1",
	collection: "posts",
	locale: "ko",
	version,
	slug: `slug-${version}`,
	published_at: new Date(Date.UTC(2026, 10, version)),
	created_at: new Date(Date.UTC(2026, 10, version)),
	fields: { title: `제목 ${version}` },
	body: doc(`본문 ${version}`),
	...change,
});

export const entry = (change: Partial<Entry> = {}): Entry =>
	({
		id: "e1",
		collection: "posts",
		locale: "ko",
		locales: { ko: "published" },
		published_at: "2026-12-01T00:00:00.000Z",
		published_updated_at: UPDATED_AT,
		updated_at: UPDATED_AT,
		version: ENTRY_VERSION,
		published_version: "v1:1:2",
		...change,
	}) as Entry;

const schema = {
	fields: { title: { type: "text", label: "제목" }, summary: { type: "text", label: "요약" } },
} as unknown as Schema;

export const editorContext = (change: Partial<AdminPluginContext> = {}): AdminPluginContext => ({
	screen: "editor",
	collection: "posts",
	entryId: "e1",
	locale: "ko",
	collectionSchema: schema,
	entry: entry(),
	isDirty: false,
	draft: { slug: "now", fields: { title: "지금 제목" }, body: doc("지금 본문") },
	...change,
});

export const failure = (code: string) => Object.assign(new Error(code), { code });

/** 이력 배열로 답하는 `revisions` 작업들. 시험마다 필요한 작업만 갈아 끼운다. */
export function fakeRevisions(rows: Revision[], warnings: RestoreWarning[] = []) {
	const restored = entry({ slug: "restored", updated_at: "2026-12-27T08:30:00.000Z", version: "v1:1:3" });
	const find = (id: string) => {
		const row = rows.find((item) => item.id === id);
		if (!row) throw failure("NOT_FOUND");
		return row;
	};
	return {
		restored,
		list: vi.fn(async ({ entry_id, locale, limit = 20, offset = 0 }: RevisionsListInput) => {
			const own = rows
				.filter((row) => row.entry_id === entry_id && row.locale === locale)
				.sort((a, b) => b.version - a.version);
			return { items: own.slice(offset, offset + limit), total: own.length };
		}),
		get: vi.fn(async ({ id }: { id: string }) => find(id)),
		delete: vi.fn(async ({ id }: { id: string }) => {
			rows.splice(rows.indexOf(find(id)), 1);
		}),
		/** 시험 실행. */
		check: vi.fn(async (_input: object, _options: object) => ({ entry: restored, warnings })),
		/** 진짜 복원. */
		restore: vi.fn(async (_input: object) => ({ entry: restored, warnings })),
	};
}

export type FakeRevisions = ReturnType<typeof fakeRevisions>;

const view = revisionsAdmin.editorViews?.[0];
if (!view?.useBadge) throw new Error("이력 모드가 등록되어 있지 않다");
const { Component: HistoryView, useBadge } = view;

// 관리자는 데스크톱 화면이다.
beforeEach(() => page.viewport(1440, 900));

/** 이력 화면과 배지를 함께 띄운다. `move`는 편집기가 새 맥락을 건넨 것과 같다. */
export function openHistory(
	revisions: FakeRevisions,
	context: AdminPluginContext = editorContext(),
	language: AdminPluginApi["language"] = "ko",
) {
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	const onClose = vi.fn();
	const badge: { value: ReturnType<typeof useBadge> } = { value: undefined };
	const replaceEntry = vi.fn<AdminPluginApi["replaceEntry"]>((write) => write(ENTRY_VERSION));
	const operations = {
		...revisions,
		restore: (input: object, options: { dryRun?: boolean } = {}) =>
			options.dryRun ? revisions.check(input, options) : revisions.restore(input),
	};
	const api: AdminPluginApi = {
		language,
		replaceEntry,
		href: (to) => to,
		navigate: () => {},
		uploadMedia: vi.fn<AdminPluginApi["uploadMedia"]>(),
		insertBodyBlocks: () => false,
		openStatusBar: () => {},
		resource: (() => operations) as unknown as AdminPluginApi["resource"],
		invalidate: async (...scopes) => {
			await Promise.all(scopes.map((scope) => queryClient.invalidateQueries({ queryKey: [scope].flat() })));
		},
	};
	function Badge({ context }: { context: AdminPluginContext }) {
		badge.value = useBadge?.(api, context);
		return null;
	}
	const container = document.body.appendChild(document.createElement("div"));
	container.style.height = "100dvh";
	const root = createRoot(container);
	const move = (next: AdminPluginContext) =>
		root.render(
			<QueryClientProvider client={queryClient}>
				<TooltipProvider>
					<Badge context={next} />
					<HistoryView context={next} api={api} onClose={onClose} />
				</TooltipProvider>
			</QueryClientProvider>,
		);
	const close = () => {
		root.unmount();
		container.remove();
	};
	onTestFinished(close);
	move(context);
	return { badge, close, move, onClose, queryClient, replaceEntry };
}

/** 오른쪽 목록의 줄. */
export const row = (version: number) => page.getByRole("button", { name: new RegExp(`v${version} ·`) });

/** 이름이 같은 단추. 확인 창 뒤에 가려진 위쪽 단추도 찾는다. */
export const button = (name: string) => page.getByRole("button", { name, exact: true, includeHidden: true });

/** 열린 확인 창. */
export const dialog = () => page.getByRole("alertdialog");
