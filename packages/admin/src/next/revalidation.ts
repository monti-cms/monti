import type { Monti, MontiEvent } from "@monti-cms/core";
import { revalidatePath } from "next/cache";
import { after } from "next/server";

/** 페이지 하나를 그리는 데 걸리는 시간보다 넉넉한 기본 정착 시간. */
const SETTLE_MS = 2000;

/** 방문자에게 보이지 않는 작업. 여기 없는 작업(적지 않은 플러그인의 것 포함)은 모두 사이트를 바꿀 수 있다고 본다. */
const ADMIN_ONLY = new Set([
	"entries.create",
	"entries.duplicate",
	"entries.addLocale",
	"folders.create",
	"folders.update",
	"media.create",
	"templates.create",
	"templates.update",
	"templates.delete",
	"translationStatus.update",
	"keys.delete",
	"inbox.create",
	"inbox.update",
	"inbox.delete",
	"inbox.promote",
	"inbox.fetchLink",
]);

export interface RefreshSiteOptions {
	/** 두 번째 재검증까지 기다리는 시간(ms, 기본 `2000`). `0`이면 바로 한 번만 한다. */
	settleMs?: number;
}

export interface NextRevalidationOptions extends RefreshSiteOptions {
	/** 사이트 전체 재검증 대신 부를 함수. 기본 모드가 건너뛰는 것까지 모든 이벤트를 받는다. */
	refresh?: (event: MontiEvent) => void | Promise<void>;
	/** 재검증이 실패했을 때 부른다. 여기서 난 오류는 버린다. */
	onError?: (error: unknown, event: MontiEvent) => void | Promise<void>;
}

function assertSettleMs(settleMs: number): void {
	if (!Number.isFinite(settleMs) || settleMs < 0) throw new Error("잘못된 settleMs다: 0 이상의 유한한 숫자여야 한다");
}

const revalidateAll = () => revalidatePath("/", "layout");

/** 응답을 보낸 뒤 실행하도록 `task`를 맡긴다. 요청 밖(스크립트 등)이라 맡길 수 없으면 `false`다. */
function runAfterResponse(task: () => Promise<void>): boolean {
	try {
		after(task);
		return true;
	} catch {
		return false;
	}
}

/**
 * 정착 시간 뒤의 두 번째 재검증을 맡긴다. 쓰기 순간에 그려지던 페이지는 옛 내용을 읽고도 첫 재검증보다 늦게 끝나 새것으로
 * 저장된다. 그 페이지까지 다시 그리게 한다.
 */
function revalidateAfterSettling(settleMs: number, revalidate: () => void | Promise<void>): void {
	if (settleMs === 0) return;
	runAfterResponse(async () => {
		await new Promise((resolve) => setTimeout(resolve, settleMs));
		await revalidate();
	});
}

/** 사이트의 모든 페이지를 다음 방문 때 다시 그리게 한다. 바로 한 번, 정착 시간 뒤에 한 번 더 한다. */
export function refreshSite({ settleMs = SETTLE_MS }: RefreshSiteOptions = {}): void {
	assertSettleMs(settleMs);
	revalidateAll();
	revalidateAfterSettling(settleMs, revalidateAll);
}

/** 초안 내용만 바꾸는 `entries.update`는 보이지 않지만, 폴더 이동(`null`은 최상위)은 곧바로 사이트에 반영된다. */
function changesSite({ operation, input }: MontiEvent): boolean {
	if (operation === "entries.update") return Object(input).folder_id !== undefined;
	return !ADMIN_ONLY.has(operation);
}

/**
 * Monti의 쓰기 이벤트를 구독해 사이트의 캐시를 재검증한다. 돌려준 함수는 구독을 해제한다. 재검증이 실패해도 쓰기에는
 * 영향이 없고 `onError`로만 알린다.
 */
export function attachNextRevalidation(monti: Monti, options: NextRevalidationOptions = {}): () => void {
	const { refresh, settleMs = SETTLE_MS, onError } = options;
	assertSettleMs(settleMs);

	/** `work`를 실행하고, 실패하면 `onError`에 넘긴다. 거절되지 않는다. */
	async function guarded(event: MontiEvent, work: () => void | Promise<void>): Promise<void> {
		try {
			await work();
		} catch (error) {
			try {
				await onError?.(error, event);
			} catch {
				// 오류를 알리는 함수의 오류는 더 알릴 곳이 없다.
			}
		}
	}

	return monti.onEvent((event) => {
		if (refresh !== undefined) {
			const run = () => guarded(event, () => refresh(event));
			return runAfterResponse(run) ? undefined : run();
		}
		if (!changesSite(event)) return;
		const revalidate = () => guarded(event, revalidateAll);
		revalidateAfterSettling(settleMs, revalidate);
		return revalidate();
	});
}
