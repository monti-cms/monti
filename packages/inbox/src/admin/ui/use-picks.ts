import { isComposingKey } from "@monti-cms/admin";
import { useEffect, useMemo, useState } from "react";
import { togglePickedId } from "../model/pick.ts";
import type { InboxListItem } from "./client.ts";

interface Picks {
	ids: readonly string[];
	/** 검색이나 태그를 바꿔 목록에서 사라져도 고른 조각의 이름을 보이도록 함께 쥔다. */
	known: ReadonlyMap<string, InboxListItem>;
}

const NONE: Picks = { ids: [], known: new Map() };

/** 창이나 목록이 열려 있으면 Escape는 그것을 닫는 데 쓴다. */
const OWN_ESCAPE = "[role=dialog], [role=alertdialog], [role=listbox], [role=searchbox], input, textarea";

/** 고른 조각들. `locked`가 참이면 진행 중인 일괄 작업이 끝나기 전까지 선택 변경을 막는다. */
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
		locked,
		toggle: (item: InboxListItem) => {
			if (locked) return;
			setPicks((was) => ({ ids: togglePickedId(was.ids, item.id), known: new Map(was.known).set(item.id, item) }));
		},
		clear: () => {
			if (!locked) setPicks(NONE);
		},
		/** 단건 보관 · 복원 · 삭제처럼 대상 하나만 사라졌을 때 그 ID만 선택에서 뺀다. */
		drop: (id: string) =>
			setPicks((was) => {
				if (!was.ids.includes(id)) return was;
				const known = new Map(was.known);
				known.delete(id);
				return { ids: was.ids.filter((each) => each !== id), known };
			}),
		/** 고른 조각을 고쳤으면 쥐고 있던 값을 새 값으로 바꾼다. */
		refresh: (item: InboxListItem) =>
			setPicks((was) => (was.known.has(item.id) ? { ...was, known: new Map(was.known).set(item.id, item) } : was)),
		/** 일괄 작업이 성공해 끝났을 때 잠금과 무관하게 선택을 비운다. */
		reset: () => setPicks(NONE),
	};
}

export type PickedItems = ReturnType<typeof usePicks>;
