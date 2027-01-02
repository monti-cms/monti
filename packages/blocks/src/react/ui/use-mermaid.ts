"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { LabelProps } from "../labels";
import { drawMermaid } from "./mermaid-draw";
import { mermaidLook, watchLook } from "./mermaid-look";

export interface MermaidOptions extends LabelProps {
	/** 글이 이만큼(ms) 멎으면 그린다. */
	delay?: number;
	/** 그리지 못하면 앞서 그린 것을 남겨 둘지. */
	keep?: boolean;
}

/**
 * `source`를 `frame`에 그리고, 화면의 색이 바뀌면 다시 그린다. 그리는 동안 글이나 색이 또 바뀌면 늦게 끝난 앞의 것은 버린다. `problem`은 그리지
 * 못한 까닭이다.
 */
export function useMermaid(source: string, { delay = 0, keep = false, labels }: MermaidOptions = {}) {
	const frame = useRef<HTMLDivElement>(null);
	const [problem, setProblem] = useState<string | null>(null);
	/** 지금 화면의 색. 아직 읽지 않았으면 비어 있다. */
	const [look, setLook] = useState("");
	const name = `monti-mermaid-${useId().replace(/[^\w-]/g, "")}`;
	/** 지금까지 시작한 그리기의 수. 끝났을 때 이 수가 그대로여야 가장 새것이다. */
	const latest = useRef(0);

	useEffect(() => {
		const element = frame.current;
		if (!element) return;
		const read = () => setLook(JSON.stringify(mermaidLook(element)));
		read();
		return watchLook(element, read);
	}, []);

	useEffect(() => {
		latest.current += 1;
		const turn = latest.current;
		const element = frame.current;
		if (!element || look === "") return;
		const draw = async () => {
			const result =
				source.trim() === "" ? null : await drawMermaid(`${name}-${turn}`, source, JSON.parse(look), labels);
			if (turn !== latest.current) return;
			if (result?.svg) element.replaceChildren(result.svg);
			else if (!result || !keep) element.replaceChildren();
			setProblem(result?.problem ?? null);
		};
		const timer = setTimeout(draw, delay);
		return () => clearTimeout(timer);
	}, [source, look, name, delay, keep, labels]);

	useEffect(() => {
		const element = frame.current;
		return () => {
			latest.current += 1;
			element?.replaceChildren();
		};
	}, []);

	return { frame, problem };
}
