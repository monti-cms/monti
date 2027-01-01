import { Button } from "@monti-cms/ui";
import { type ComponentProps, useEffect, useLayoutEffect, useRef, useState } from "react";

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
			button.closest<HTMLElement>('[data-slot="floating-panel"]')?.focus({ preventScroll: true });
		};
	}, []);
	return <Button ref={ref} variant="secondary" size="md" {...props} />;
}

/** 상세 패널은 서면서 초점을 받는다(`takesFocus`). 닫혀서 초점이 갈 곳을 잃으면 패널을 연 자리(목록의 그 항목)로 되돌린다. */
export function useReturnToOpener() {
	const [opener] = useState(() => document.activeElement);
	useEffect(
		() => () => {
			if (document.activeElement !== document.body || !(opener instanceof HTMLElement)) return;
			opener.focus({ preventScroll: true });
		},
		[opener],
	);
}
