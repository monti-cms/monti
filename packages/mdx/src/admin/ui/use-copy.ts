import { useEffect, useState } from "react";

export type CopyState = "idle" | "copied" | "failed";

/** 결과를 띄워 두는 시간. 완료는 `CodeBlockCopyButton`, 실패는 편집기의 실패 토스트와 같다. */
const SHOWN_MS = { copied: 2000, failed: 6000 };

/** 글자를 클립보드에 복사하고 결과를 알린다. 브라우저의 오류는 화면에 옮기지 않는다. */
export function useCopy(): [CopyState, (text: string) => Promise<void>] {
	const [state, setState] = useState<CopyState>("idle");
	useEffect(() => {
		if (state === "idle") return;
		const timeout = setTimeout(() => setState("idle"), SHOWN_MS[state]);
		return () => clearTimeout(timeout);
	}, [state]);
	const copy = async (text: string) => {
		try {
			await navigator.clipboard.writeText(text);
			setState("copied");
		} catch {
			setState("failed");
		}
	};
	return [state, copy];
}
