import { useEffect, useState } from "react";

export type CopyState = "idle" | "copied" | "failed";

/** 결과를 띄워 두는 시간. 완료는 `CodeBlockCopyButton`, 실패는 편집기의 실패 토스트와 같다. */
const SHOWN_MS = { copied: 2000, failed: 6000 };

const IDLE: { state: CopyState } = { state: "idle" };

/** 글자를 클립보드에 복사하고 결과를 알린다. 브라우저의 오류는 화면에 옮기지 않는다. */
export function useCopy(): [CopyState, (text: string) => Promise<void>] {
	// 같은 결과가 이어져도 띄워 두는 시간을 처음부터 다시 세게, 결과마다 새 객체로 둔다.
	const [result, setResult] = useState<{ state: CopyState }>(IDLE);
	useEffect(() => {
		if (result.state === "idle") return;
		const timeout = setTimeout(() => setResult(IDLE), SHOWN_MS[result.state]);
		return () => clearTimeout(timeout);
	}, [result]);
	const copy = async (text: string) => {
		try {
			await navigator.clipboard.writeText(text);
			setResult({ state: "copied" });
		} catch {
			setResult({ state: "failed" });
		}
	};
	return [result.state, copy];
}
