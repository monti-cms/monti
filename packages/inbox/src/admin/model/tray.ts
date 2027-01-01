// 초안 바구니: 새 글의 글감으로 담아 둔 조각들. 담은 차례를 지킨다. 바뀐 것이 없으면 받은 목록을 그대로 돌려준다.

interface Kept {
	id: string;
}

/** 담을 수 있는 조각의 최대 개수. 서버의 `inbox.promote`가 한 번에 받는 개수와 같다. */
const MAX_TRAY = 50;

export const isInTray = (tray: readonly Kept[], id: string): boolean => tray.some((kept) => kept.id === id);

/** 아직 없는 것만 차례대로 뒤에 담는다. 자리가 차면 나머지는 담지 않는다. */
export function addToTray<T extends Kept>(tray: readonly T[], items: readonly T[]): readonly T[] {
	const next = [...tray];
	for (const item of items) {
		if (next.length < MAX_TRAY && !isInTray(next, item.id)) next.push(item);
	}
	return next.length === tray.length ? tray : next;
}

export function removeFromTray<T extends Kept>(tray: readonly T[], ids: readonly string[]): readonly T[] {
	const next = tray.filter((kept) => !ids.includes(kept.id));
	return next.length === tray.length ? tray : next;
}

/** 담겨 있으면 빼고, 없으면 담는다. */
export function toggleInTray<T extends Kept>(tray: readonly T[], item: T): readonly T[] {
	return isInTray(tray, item.id) ? removeFromTray(tray, [item.id]) : addToTray(tray, [item]);
}

/** 담아 둔 조각을 고쳤으면 그 자리에서 새 값으로 바꾼다. */
export function refreshTray<T extends Kept>(tray: readonly T[], item: T): readonly T[] {
	return isInTray(tray, item.id) ? tray.map((kept) => (kept.id === item.id ? item : kept)) : tray;
}
