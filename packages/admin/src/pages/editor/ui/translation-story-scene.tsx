// 번역 화면 스토리가 함께 쓰는 글 · 기록 · 조작. 화면 코드는 이 파일을 가져오지 않는다.

import { useState } from "react";
import { screen, userEvent, waitFor, within } from "storybook/test";
import type { Block, Entry, Schema } from "../../../data/types.ts";
import type { AdminPlugin } from "../../../entities/plugin/plugin.ts";
import { PluginsProvider } from "../../../entities/plugin/ui/plugins-provider.tsx";
import type { EntryCopy, TranslationSeen } from "../../../fixtures/builders.ts";
import { fixtureVersions } from "../../../fixtures/builders.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import type { MemoryClientOptions } from "../../../shared/api/memory-client.ts";
import type { UploadTransport } from "../../../shared/api/upload-transport.ts";
import { type SiteBlocks, SiteBlocksContext } from "../../../shared/lib/site-blocks.ts";
import { SETTINGS_PREFIX } from "../../../shared/settings/keys.ts";
import { BASE_TIME, makeBaseSchema, seedFixtures } from "./story-fixtures.ts";
import { EditorHarness, SideEditorHarness } from "./story-harness.tsx";

export const POST_ID = "00000001-0000-4000-8000-000000000901";
export const OTHER_ID = "00000001-0000-4000-8000-000000000902";
/** 원문 칸의 몫을 적는 저장소 자리. */
export const SPLIT_KEY = `${SETTINGS_PREFIX}sourceSplit`;

type Copy = Pick<EntryCopy, "fields"> & { slug?: string | null; blocks?: Block[] };

interface PostSeed {
	id?: string;
	collection?: "posts" | "tags";
	ko: Copy;
	en?: Copy;
	/** `en`의 발행 상태. 기본은 초안이고, `changed`면 지금 작업본과 같은 발행본을 함께 둔다. */
	enState?: "draft" | "changed";
	/** `en`에서 확인한 원문. */
	seen?: TranslationSeen;
}

const copyOf = ({ slug = null, fields, blocks }: Copy, published = false) => ({
	slug,
	fields,
	...(blocks ? { body: { blocks } } : {}),
	published_at: null,
	published_updated_at: null,
	created_at: new Date(BASE_TIME),
	updated_at: new Date(BASE_TIME),
	...fixtureVersions(published),
});

/** `ko` 원문에 `en` 번역이 있을 수도 있는 글을 더한다. */
export function addPost(
	fixtures: Fixtures,
	{ id = POST_ID, collection = "posts", enState = "draft", ...seed }: PostSeed,
) {
	const { ko, en, seen } = seed;
	const locales: Entry["locales"] = { ko: "draft", ...(en ? { en: enState } : {}) };
	fixtures.entries.push({
		...copyOf(ko),
		id,
		collection,
		locale: "ko",
		source_locale: "ko",
		folder_id: null,
		locales,
	});
	if (!en) return;
	const copy = copyOf(en, enState !== "draft");
	fixtures.translations[id] = { en: copy };
	if (seen) fixtures.translationSeen[id] = { en: seen };
	if (enState === "draft") return;
	fixtures.publishedSnapshots[`${id}:en`] = {
		slug: copy.slug,
		fields: copy.fields,
		body: copy.body ?? null,
		published_at: new Date(BASE_TIME),
		updated_at: new Date(BASE_TIME),
	};
}

/** 확인한 기록을 적은 원문 블록: `link`나 `exclude`에, 확인한 뒤 원문이 바뀌었으면 그때의 글(`was`). */
interface SeenRecord {
	link?: string;
	exclude?: true;
	was?: Block;
}

/** 원문의 모든 필드와 `blocks`에 적은 블록을 확인한 기록. `fieldsWas`는 확인한 뒤 바뀐 필드의 그때 값, `unseen`은 확인하지 않은 필드다. */
export function seenOf(
	{ fields, blocks = [] }: Copy,
	records: Record<string, SeenRecord> = {},
	{ fieldsWas = {}, unseen = [] }: { fieldsWas?: Record<string, unknown>; unseen?: string[] } = {},
): TranslationSeen {
	const keys = ["title", "summary", "cover", "tags", "name"].filter((key) => !unseen.includes(key));
	const all = blocks.flatMap((block) => [block, ...(block.children ?? [])]);
	return {
		fields: Object.fromEntries(keys.map((key) => [key, fieldsWas[key] ?? fields[key] ?? null])),
		blocks: Object.fromEntries(
			Object.entries(records).map(([id, { was, ...record }]) => {
				const value = was ?? all.find((block) => block.id === id);
				if (!value) throw new Error(`원문에 ${id} 블록이 없다`);
				return [id, { ...record, seen_value: value }];
			}),
		),
	};
}

interface Setup extends Omit<MemoryClientOptions, "failOn"> {
	/** 일부러 낼 오류. 부른 횟수를 세는 것은 함수로 주어, 장면을 열 때마다 새로 센다. */
	failOn?: MemoryClientOptions["failOn"] | (() => MemoryClientOptions["failOn"]);
	seed?: (fixtures: Fixtures) => void;
	/** 사이트 언어. 기본은 `ko` · `en`이다. */
	site?: Schema["locales"];
	/** 본문 없는 컬렉션의 상세 패널로 연다. */
	side?: boolean;
	id?: string;
	locale?: string;
	autosaveDelayMs?: number;
	uploadTransport?: UploadTransport;
	/** 사이트가 넘긴 플러그인들. */
	plugins?: readonly AdminPlugin[];
	/** 사이트가 관리자에 준 맞춤 블록. 서버도 같은 정의로 상태를 가른다. */
	siteBlocks?: SiteBlocks;
	/** 작업 하나를 바꿔 끼운다. 기록에는 바꿔 끼운 뒤의 부름이 남는다. */
	override?: (client: AdminClient) => AdminClient;
}

interface Call {
	op: string;
	input: unknown;
	/** 성공한 응답이 온 뒤에 참이 된다. */
	done: boolean;
	/** 부를 때 이미 성공한 작업들. */
	after: string[];
}

/** 모든 작업을 부른 차례대로 적는 클라이언트. */
function recordAll(client: AdminClient, log: Call[]): AdminClient {
	const groups = Object.entries(client).filter(([, group]) => typeof group === "object" && group !== null);
	const recorded = groups.map(([name, group]) => {
		const actions = Object.entries(group as Record<string, (input: unknown) => Promise<unknown>>).map(
			([action, run]) => {
				const spied = async (input: unknown) => {
					const after = log.filter(({ done }) => done).map(({ op }) => op);
					const call: Call = { op: `${name}.${action}`, input, done: false, after };
					log.push(call);
					const result = await run(input);
					call.done = true;
					return result;
				};
				return [action, spied];
			},
		);
		return [name, Object.fromEntries(actions)];
	});
	return Object.fromEntries(recorded);
}

const NO_SITE: SiteBlocks = {};

/** 편집 화면 하나 또는 여럿. 여럿이면 한 번에 하나만 열고 `show(차례)`로 바꿔 연다. 자동 저장은 따로 정하지 않으면 돌지 않는다. */
export function translationScene(...setups: Setup[]) {
	const bag = { log: [] as Call[], opened: [] as unknown[], show: (_: number) => {}, base: null as AdminClient | null };

	function Scene({ setup }: { setup: Setup }) {
		const { seed, site = ["ko", "en"], side, id = POST_ID, override, delayMs, failOn, plugins = [], ...rest } = setup;
		const { siteBlocks = NO_SITE, ...editor } = rest;
		const [client] = useState(() => {
			bag.log = [];
			bag.opened = [];
			const memory = seedFixtures(
				(fixtures) => {
					fixtures.schema = { ...makeBaseSchema(), locales: site };
					seed?.(fixtures);
				},
				{ delayMs, failOn: typeof failOn === "function" ? failOn() : failOn, blocks: siteBlocks.blocks },
			);
			bag.base = memory;
			return recordAll(override?.(memory) ?? memory, bag.log);
		});
		const shared = {
			client,
			id,
			autosaveDelayMs: 600_000,
			onOpenEntry: (next: unknown) => bag.opened.push(next),
			...editor,
		};
		return (
			<SiteBlocksContext value={siteBlocks}>
				<PluginsProvider plugins={plugins}>
					{side ? (
						<SideEditorHarness {...shared} collection="tags" />
					) : (
						<EditorHarness {...shared} collection="posts" />
					)}
				</PluginsProvider>
			</SiteBlocksContext>
		);
	}

	function Scenes() {
		const [shown, setShown] = useState({ at: 0, times: 0 });
		bag.show = (at) => setShown(({ times }) => ({ at, times: times + 1 }));
		const setup = setups[shown.at];
		if (!setup) throw new Error(`${shown.at}번째 장면이 없다`);
		return <Scene key={shown.times} setup={setup} />;
	}

	return {
		render: () => {
			localStorage.removeItem(SPLIT_KEY);
			return <Scenes />;
		},
		/** `at`번째 장면을 처음부터 새로 연다. 기록도 새로 시작한다. */
		show: (at: number) => bag.show(at),
		/** `작업`을 부른 입력들. */
		calls: (op: string) => bag.log.filter((call) => call.op === op).map((call) => call.input),
		log: () => bag.log,
		/** 화면이 연 주소들. */
		opened: () => bag.opened,
		/** 다른 탭이나 도구가 하는 일. 기록에 남지 않는다. */
		elsewhere: (): AdminClient => {
			if (!bag.base) throw new Error("아직 장면을 열지 않았다");
			return bag.base;
		},
	};
}

/** 원문 칸. */
export const sourcePane = () => screen.findByRole("complementary", { name: "원문" });

/** 원문 칸 본문(또는 제목)에서 `content`를 담은 가장 안쪽 블록. */
function proseIn(pane: HTMLElement, content: string): HTMLElement {
	const found = [...pane.querySelectorAll<HTMLElement>("h1[data-source-id], [data-block-id]")]
		.filter((element) => element.textContent?.includes(content))
		.at(-1);
	if (!found) throw new Error(`원문 칸에 "${content}" 글이 없다`);
	return found;
}

/** 지금 화면의 원문 칸. 장면을 다시 열면 칸이 새로 생겨, 기다리는 동안 매번 다시 찾는다. */
const currentPane = () => screen.getByRole("complementary", { name: "원문" });

/** 원문 칸 본문(또는 제목)에서 `content`를 담은 가장 안쪽 블록의 글. */
export async function sourceProse(content: string): Promise<HTMLElement> {
	await sourcePane();
	return waitFor(() => proseIn(currentPane(), content));
}

/** 원문 칸 여백의 상태 묶음(`group`)과 짝인 본문 블록(또는 제목)의 글. */
export function sourceProseFor(pane: HTMLElement, group: HTMLElement): HTMLElement | null {
	const id = CSS.escape(group.dataset.sourceId ?? "");
	return pane.querySelector<HTMLElement>(`h1[data-source-id="${id}"], [data-block-id="${id}"]`);
}

/** 원문 칸에서 `content`를 담은 블록의 여백 상태 묶음(상태 이름 · 단추). */
export async function sourceBlock(content: string): Promise<HTMLElement> {
	await sourcePane();
	return waitFor(() => {
		const pane = currentPane();
		const prose = proseIn(pane, content);
		const id = prose.dataset.blockId ?? prose.dataset.sourceId ?? "";
		const found = pane.querySelector<HTMLElement>(`[data-slot="source-block"][data-source-id="${CSS.escape(id)}"]`);
		if (!found) throw new Error(`원문 칸에 "${content}" 블록의 상태가 없다`);
		return found;
	});
}

/** 원문 블록의 단추를 누른다. 본문에 있던 커서는 그대로다. */
export async function pressInBlock(content: string, name: string | RegExp) {
	const block = await sourceBlock(content);
	await userEvent.click(await within(block).findByRole("button", { name }));
}

/** 열린 비교 카드. */
export async function openCard(): Promise<HTMLElement> {
	return waitFor(() => {
		const card = document.querySelector<HTMLElement>('[data-slot="source-block-card"]');
		if (!card) throw new Error("비교 카드가 없다");
		return card;
	});
}

/** 원문 블록의 `바뀜` 카드를 열고 그 안의 단추를 누른다. */
export async function pressInCard(content: string, name: string) {
	await pressInBlock(content, "바뀜");
	await userEvent.click(within(await openCard()).getByRole("button", { name }));
}

/** 언어 메뉴를 연다. */
export async function openLocaleMenu(): Promise<HTMLElement> {
	const trigger = await screen.findByRole("button", { name: /^언어: / });
	await waitFor(() => {
		if (trigger.matches(":disabled")) throw new Error("언어 메뉴가 아직 꺼져 있다");
	});
	await userEvent.click(trigger);
	return screen.findByRole("menu");
}

/** 언어 메뉴에서 이 글에 있는 언어를 고른다. */
export async function chooseLocale(name: RegExp) {
	await openLocaleMenu();
	await userEvent.click(await screen.findByRole("menuitemradio", { name }));
}

/** 언어 메뉴의 관리 항목(`원문 언어로 바꾸기` · `이 언어 지우기`)을 누르고, 뜬 확인 창을 돌려준다. */
export async function askInLocaleMenu(name: string): Promise<HTMLElement> {
	await openLocaleMenu();
	await userEvent.click(await screen.findByRole("menuitem", { name }));
	return screen.findByRole("alertdialog");
}

/** `언어 추가` 안에서 아직 없는 언어를 고른다. */
export async function chooseMissingLocale(name: string) {
	await openLocaleMenu();
	await userEvent.click(await screen.findByRole("menuitem", { name: "언어 추가" }));
	await userEvent.click(await screen.findByRole("menuitem", { name }));
}

/** 연 확인 창에서 `name`을 누르고 창이 닫힐 때까지 기다린다. */
export async function answerDialog(name: string) {
	const dialog = await screen.findByRole("alertdialog");
	await userEvent.click(within(dialog).getByRole("button", { name }));
	await waitFor(
		() => {
			if (screen.queryByRole("alertdialog")) throw new Error("확인 창이 아직 열려 있다");
		},
		{ timeout: 5000 },
	);
}

/** 같은 틱에 두 번 누른다. 화면이 다시 그려져 단추가 꺼지기 전이다. */
export function pressTwice(button: HTMLElement) {
	button.click();
	button.click();
}

export const titleBox = () => screen.findByRole<HTMLTextAreaElement>("textbox", { name: "제목" });

/** 편집 화면이 값을 다 받아 그릴 때까지 기다린 제목 칸. 장면을 바꾸면 칸도 새로 생기므로 매번 다시 찾는다. */
export const loadedTitle = (value: string): Promise<HTMLTextAreaElement> =>
	waitFor(() => {
		const box = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "제목" });
		if (box.value !== value) throw new Error(`제목이 아직 "${value}"이(가) 아니다`);
		return box;
	});
