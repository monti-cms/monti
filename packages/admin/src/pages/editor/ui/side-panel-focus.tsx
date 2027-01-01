import { Button } from "@monti-cms/ui";
import { type ComponentProps, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Entry } from "../../../data/types.ts";
import { entryPath } from "../../../entities/entry/model/entry.ts";
import { useHrefOf } from "../../../shared/lib/admin-address.ts";
import type { EditorDialogsProps } from "./editor-states.tsx";

const panelOf = (inside: Element | null) => inside?.closest<HTMLElement>('[data-slot="floating-panel"]');

/**
 * 상세 패널의 `저장` 단추. 저장이 끝나면 단추가 사라지므로, 그때 단추에 있던 초점은 패널로 옮긴다.
 * 초점이 다른 곳(이어서 치던 칸)에 있으면 그대로 둔다.
 */
export function SideSaveButton(props: Pick<ComponentProps<typeof Button>, "disabled" | "onClick" | "children">) {
	const ref = useRef<HTMLButtonElement>(null);
	// 단추가 화면에서 떨어지기 전에 봐야 하므로 `useEffect`가 아니다. 떨어진 뒤에는 초점이 이미 `body`에 있다.
	useLayoutEffect(() => {
		const button = ref.current;
		return () => {
			if (button === null || document.activeElement !== button) return;
			panelOf(button)?.focus({ preventScroll: true });
		};
	}, []);
	return <Button ref={ref} variant="secondary" size="md" {...props} />;
}

/**
 * 이탈 확인 창을 취소해 패널에 남으면 초점도 패널에 남긴다. 확인 창은 닫히며 초점을 창을 열기 전 자리로 돌려주는데, 창이 떠 있는 동안
 * 자동 저장이 끝나 `저장` 단추가 사라졌거나 창을 패널 밖(다른 항목)에서 열었으면 그 자리는 패널 안이 아니다.
 * 돌려주는 `ref`는 패널 머리 줄의 상자에 단다.
 */
export function useStayInPanel({
	leaveOpen,
	onLeaveOpenChange,
}: Pick<EditorDialogsProps, "leaveOpen" | "onLeaveOpenChange">) {
	const ref = useRef<HTMLDivElement>(null);
	const opener = useRef<Element | null>(null);
	const canceled = useRef(false);
	useLayoutEffect(() => {
		// 확인 창이 초점을 가져가기 전에 봐야 하므로 `useEffect`가 아니다.
		if (leaveOpen) {
			opener.current = document.activeElement;
			canceled.current = false;
			return;
		}
		if (!canceled.current) return;
		canceled.current = false;
		const panel = panelOf(ref.current);
		if (panel?.contains(opener.current)) return;
		// 확인 창이 초점을 돌려주는 마이크로태스크보다 뒤에 옮긴다.
		queueMicrotask(() => panel?.focus({ preventScroll: true }));
	}, [leaveOpen]);
	return {
		ref,
		onLeaveOpenChange: (open: boolean) => {
			canceled.current = !open;
			onLeaveOpenChange(open);
		},
	};
}

/**
 * 상세 패널은 서면서 초점을 받는다(`takesFocus`). 닫혀서 초점이 갈 곳을 잃으면 목록에 있는 그 항목의 이름 링크로 되돌리고,
 * 목록에 없으면(새 항목) 패널을 연 자리로 되돌린다. 사용자가 다른 단추나 링크로 옮긴 초점은 그대로 둔다.
 */
export function useReturnToOpener(entry: Pick<Entry, "collection" | "id">) {
	const hrefOf = useHrefOf();
	// 행의 아무 칸이나 메뉴로도 열 수 있어 `activeElement`만으로는 어느 항목에서 열었는지 알 수 없다.
	const [opened] = useState(() => ({ href: hrefOf(entryPath(entry)), from: document.activeElement }));
	useEffect(
		() => () => {
			const link = document.querySelector(`[data-slot="item-link"][href="${CSS.escape(opened.href)}"]`);
			const target = link ?? opened.from;
			// 좁은 창에서는 `PageShell`이 먼저 초점을 목록의 스크롤 칸으로 되돌려 놓는다. 그렇게 링크를 감싼 상자에 있는 초점도 갈 곳을 잃은 것이다.
			if (document.activeElement !== document.body && !document.activeElement?.contains(target)) return;
			if (target instanceof HTMLElement) target.focus({ preventScroll: true });
		},
		[opened],
	);
}
