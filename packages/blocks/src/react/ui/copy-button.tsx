"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

/** 누른 뒤 결과를 보이는 시간. */
const SHOWN = 1500;

/** 코드를 클립보드에 적는 단추. */
export function CopyButton({ code }: { code: string }) {
	const [result, setResult] = useState<"복사했어요" | "복사하지 못했어요" | null>(null);
	useEffect(() => {
		if (result === null) return;
		const timer = setTimeout(() => setResult(null), SHOWN);
		return () => clearTimeout(timer);
	}, [result]);
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(code);
			setResult("복사했어요");
		} catch {
			setResult("복사하지 못했어요");
		}
	};
	const CopyIcon = result === "복사했어요" ? Check : Copy;
	return (
		<>
			<span role="status" className="monti-block-explorer-copied">
				{result}
			</span>
			<button
				type="button"
				className="monti-block-explorer-button"
				aria-label="코드 복사"
				title="코드 복사"
				onClick={copy}
			>
				<CopyIcon aria-hidden="true" />
			</button>
		</>
	);
}
