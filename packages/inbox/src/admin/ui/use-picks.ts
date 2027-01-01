import { isComposingKey } from "@monti-cms/admin";
import { useEffect, useMemo, useState } from "react";
import { reorderPickedIds, togglePickedId } from "../model/pick.ts";
import type { InboxListItem } from "./client.ts";

interface Picks {
	ids: readonly string[];
	/** 검색이나 태그를 바꿔 목록에서 사라져도 고른 조각의 이름을 보이도록 함께 쥔다. */
	known: ReadonlyMap<string, InboxListItem>;
}

const NONE: Picks = { ids: [], known: new Map() };

/** 창이나 목록이 열려 있으면 Escape는 그것을 닫는 데 쓴다. */
const OWN_ESCAPE = "[role=dialog], [role=alertdialog], [role=listbox], [role=searchbox], input, textarea";

/** 고른 조각들. 고른 순서가 초안으로 합치는 순서다. `locked`가 참이면 진행 중인 작업이 끝나기 전까지 Escape 해제를 막는다. */
export function usePicks(locked = false) {
	const [{ ids, known }, setPicks] = useState(NONE);
	const picking = ids.length > 0;
	useEffect(() => {
		if (!picking || locked) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || event.defaultPrevented || isComposingKey(event)) return;
			if (event.target instanceof Element && event.target.closest(OWN_ESCAPE)) return;
			setPicks(NONE);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [picking, locked]);
	const items = useMemo(() => ids.flatMap((id) => known.get(id) ?? []), [ids, known]);
	return {
		ids,
		items,
		picking,
		toggle: (item: InboxListItem) =>
			setPicks((was) => ({ ids: togglePickedId(was.ids, item.id), known: new Map(was.known).set(item.id, item) })),
		move: (from: number, to: number) => setPicks((was) => ({ ...was, ids: reorderPickedIds(was.ids, from, to) })),
		clear: () => setPicks(NONE),
	};
}

export type PickedItems = ReturnType<typeof usePicks>;
