import { useLayoutEffect, useRef } from "react";
import { neighborsOf } from "../model/neighbors.ts";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { itemPath } from "./item-text.ts";
import type { Linking } from "./use-linking.ts";

/**
 * 줄에서 한 일로 그 줄이 다른 묶음으로 가거나 사라져도 키보드 초점을 목록 안에 둔다: 같은 묶음의 다음 줄, 없으면 앞 줄, 그것도 없으면
 * 옮겨 간 그 줄. `groups`는 지금 보이는 차례의 묶음들이다.
 */
export function useRowFocus(groups: readonly (readonly InboxListItem[])[], linking: Linking) {
	const { api } = useInboxUi();
	const ref = useRef<HTMLDivElement>(null);
	/** 일이 끝나면 초점을 줄 조각들(앞선 것부터). */
	const wanted = useRef<readonly (string | undefined)[]>(undefined);

	useLayoutEffect(() => {
		if (linking.busy || !wanted.current || !ref.current) return;
		const ids = wanted.current;
		wanted.current = undefined;
		// 그사이 본문이나 다른 칸으로 옮겨 갔으면 건드리지 않는다.
		if (document.activeElement && document.activeElement !== document.body) return;
		const links = [...ref.current.querySelectorAll<HTMLElement>("a[href]")];
		const linkOf = (id: string | undefined) =>
			id && links.find((link) => link.getAttribute("href") === api.href(itemPath(id)));
		const target = ids.map(linkOf).find(Boolean) || ref.current.querySelector<HTMLElement>("a[href], button");
		target?.focus();
	});

	const mark = ({ id }: InboxListItem) => {
		const ids = groups.find((group) => group.some((item) => item.id === id))?.map((item) => item.id) ?? [];
		const near = neighborsOf(ids, id);
		wanted.current = [near?.next, near?.previous, id];
	};
	const keepFocus: Linking = {
		...linking,
		setUsed: (item, used) => {
			mark(item);
			return linking.setUsed(item, used);
		},
		setLinked: (item, linked) => {
			mark(item);
			return linking.setLinked(item, linked);
		},
		insert: (item) => {
			mark(item);
			return linking.insert(item);
		},
	};
	return { ref, keepFocus };
}
