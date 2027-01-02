"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { type LabelProps, labelOf } from "../labels";

/** 누른 뒤 결과를 보이는 시간. */
const SHOWN = 1500;

/** 코드를 클립보드에 적는 단추. */
export function CopyButton({ code, labels }: { code: string } & LabelProps) {
	const [result, setResult] = useState<"success" | "failure" | null>(null);
	useEffect(() => {
		if (result === null) return;
		const timer = setTimeout(() => setResult(null), SHOWN);
		return () => clearTimeout(timer);
	}, [result]);
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(code);
			setResult("success");
		} catch {
			setResult("failure");
		}
	};
	const CopyIcon = result === "success" ? Check : Copy;
	return (
		<>
			<span role="status" className="monti-block-explorer-copied">
				{result === null ? null : labelOf(labels, result === "success" ? "copied" : "copyFailed")}
			</span>
			<button
				type="button"
				className="monti-block-explorer-button"
				aria-label={labelOf(labels, "copy")}
				title={labelOf(labels, "copy")}
				onClick={copy}
			>
				<CopyIcon aria-hidden="true" />
			</button>
		</>
	);
}
