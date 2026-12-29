import { useCallback, useSyncExternalStore } from "react";
import { z } from "zod";
import { SETTINGS_PREFIX } from "./keys.ts";

// 개인 UI 설정: 이 브라우저의 localStorage(`monti.admin.<이름>`)에 둔다(plan §1 "개인 UI 설정"). 서버에 저장하지 않는다.

const toolOrder = z.object({
	/** 보이는 차례(도구 이름). 빈 목록이면 기본 차례. */
	order: z.array(z.string().min(1)).max(100),
	/** 숨긴 도구. */
	hidden: z.array(z.string().min(1)).max(100),
});

const collectionColumns = z.object({
	/** 보이는 열 차례(열 키). 빠진 열은 기본 차례로 뒤에 붙는다. */
	order: z.array(z.string().min(1)).max(50),
	/** 숨긴 열(열 키). */
	hidden: z.array(z.string().min(1)).max(50),
	/** 사용자가 조절한 열 폭 비중(창 폭과 상관없는 상대 값). */
	widths: z.record(z.string().min(1), z.number().finite().min(5).max(10000)),
});

const PREFS = {
	/** 관리자 화면의 말. */
	language: { schema: z.enum(["ko", "en"]), fallback: "ko" },
	/** 화면 모드(사이드바 바닥). */
	screenMode: { schema: z.enum(["system", "light", "dark"]), fallback: "system" },
	/** 글 목록 보기: 목록/시트. */
	listView: {
		schema: z.object({ view: z.enum(["list", "sheet"]) }),
		fallback: { view: "list" },
	},
	/** 미디어 보기: 그리드/목록 보기, 목록 표 열 너비. */
	mediaView: {
		schema: z.object({
			view: z.enum(["grid", "list"]),
			columnWidths: z.record(z.string().min(1), z.number().finite().min(5).max(10000)).optional(),
		}),
		fallback: { view: "grid" },
	},
	/** 휴지통 표 열 너비. */
	trashView: {
		schema: z.object({
			columnWidths: z.record(z.string().min(1), z.number().finite().min(5).max(10000)).optional(),
		}),
		fallback: {},
	},
	/** 도구 화면 표 열 너비(API 키 · 템플릿). */
	toolsView: {
		schema: z.object({
			keysColumnWidths: z.record(z.string().min(1), z.number().finite().min(5).max(10000)).optional(),
			templatesColumnWidths: z.record(z.string().min(1), z.number().finite().min(5).max(10000)).optional(),
		}),
		fallback: {},
	},
	/** 컬렉션별 목록 열 설정(차례 · 숨김 · 너비). */
	listColumns: {
		schema: z.record(z.string().min(1), collectionColumns),
		fallback: {},
	},
	/** 편집기 도구: 서식 막대와 / 블록 메뉴의 차례와 숨김. */
	editorTools: {
		schema: z.object({ formatBar: toolOrder, blockMenu: toolOrder }),
		fallback: { formatBar: { order: [], hidden: [] }, blockMenu: { order: [], hidden: [] } },
	},
	/** 상태 줄 플러그인 단추의 차례(`<플러그인 이름>:<항목 id>`, 끌어 놓아 바꾼다). 이전 버전이 함께 저장한 `hidden`은 버린다. */
	statusBarTools: { schema: toolOrder.pick({ order: true }), fallback: { order: [] } },
	/** 최근에 고른 AI 모델(최근 것이 앞, 5개까지). */
	recentModels: { schema: z.array(z.string().min(1)).max(5), fallback: [] },
	/** 오른쪽 아래 구석의 Monti 펫(누르면 Monti AI가 열린다). */
	showPet: { schema: z.boolean(), fallback: true },
	/** 왼쪽 사이드바 접힘 상태(⌘B). */
	sidebarCollapsed: { schema: z.boolean(), fallback: false },
	/** Monti 펫 위치(화면 왼쪽·위로부터의 px). null이면 기본 우측 하단. */
	petPosition: {
		schema: z.object({ x: z.number(), y: z.number() }).nullable(),
		fallback: null,
	},
} as const;

export type PrefName = keyof typeof PREFS;
export type Pref<N extends PrefName> = z.infer<(typeof PREFS)[N]["schema"]>;

const storageKey = (name: PrefName) => `${SETTINGS_PREFIX}${name}`;

/** 저장한 값. 없거나 모양이 틀리면(손으로 고쳤거나 옛 판) 기본값이다. */
export function readPref<N extends PrefName>(name: N): Pref<N> {
	const { schema, fallback } = PREFS[name];
	try {
		const raw = localStorage.getItem(storageKey(name));
		const parsed = raw === null ? undefined : schema.safeParse(JSON.parse(raw));
		return (parsed?.success ? parsed.data : fallback) as Pref<N>;
	} catch {
		return fallback as Pref<N>;
	}
}

const listeners = new Set<() => void>();

/** 값을 검사해 저장하고 이 창의 구독자에게 알린다. 틀린 값은 던진다(저장하지 않는다). */
export function writePref<N extends PrefName>(name: N, value: Pref<N>): void {
	const checked = PREFS[name].schema.parse(value);
	localStorage.setItem(storageKey(name), JSON.stringify(checked));
	for (const listener of listeners) listener();
}

/** 최근 모델 목록 앞에 `model`을 넣는다(겹치면 앞으로, 5개까지). */
export function withRecentModel(models: readonly string[], model: string): string[] {
	return [model, ...models.filter((other) => other !== model)].slice(0, 5);
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	window.addEventListener("storage", listener);
	return () => {
		listeners.delete(listener);
		window.removeEventListener("storage", listener);
	};
}

function readRaw(name: PrefName): string | null {
	try {
		return localStorage.getItem(storageKey(name));
	} catch {
		return null;
	}
}

/** 설정 하나와 그것을 바꾸는 함수. 다른 탭에서 바꿔도 따라온다. 저장소가 막혀 있어도 기본값으로 안전하게 연다. */
export function usePref<N extends PrefName>(name: N): [Pref<N>, (value: Pref<N>) => void] {
	// 같은 값이면 같은 참조여야 다시 그리지 않으므로, 저장된 글자를 기준으로 읽는다.
	const raw = useSyncExternalStore(subscribe, () => readRaw(name));
	const value = useCachedPref(name, raw);
	const set = useCallback(
		(next: Pref<N>) => {
			try {
				writePref(name, next);
			} catch {
				// 저장소 접근이 차단된 브라우저에서도 화면이 깨지지 않게 한다.
			}
		},
		[name],
	);
	return [value, set];
}

// 이름마다 마지막으로 읽은 글자와 그 값 하나만 둔다. 저장할 때마다 항목이 쌓이지 않게 한다.
const cache = new Map<PrefName, { raw: string | null; value: unknown }>();

function useCachedPref<N extends PrefName>(name: N, raw: string | null): Pref<N> {
	const hit = cache.get(name);
	if (hit && hit.raw === raw) return hit.value as Pref<N>;
	const value = readPref(name);
	cache.set(name, { raw, value });
	return value;
}
