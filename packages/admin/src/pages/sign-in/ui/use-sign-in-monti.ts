import type { MontiSignInLook, MontiSignInOutcome } from "@monti-cms/ui";
import { useCallback, useRef, useState } from "react";

// 로그인 폼의 초점·커서·보기 토글·제출 결과를 `MontiSignInMascot`의 `look`과 `outcome`으로 옮긴다.

let measureCtx: CanvasRenderingContext2D | null | undefined;

function getMeasureContext(): CanvasRenderingContext2D | null {
	if (measureCtx !== undefined) return measureCtx;
	measureCtx = document.createElement("canvas").getContext("2d");
	return measureCtx;
}

/** 입력칸 안 커서(또는 글 끝)의 가로 비율(0..1). `type="email"`은 `selectionStart`가 null이라 글 끝을 따른다. */
function caretRatio(input: HTMLInputElement | null): number {
	if (!input) return 0;
	const end = input.selectionStart ?? input.value.length;
	let prefix = input.value.slice(0, end);
	if (input.type === "password") prefix = "•".repeat(prefix.length);
	const style = getComputedStyle(input);
	const ctx = getMeasureContext();
	let textWidth = prefix.length * 8;
	if (ctx) {
		ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
		textWidth = ctx.measureText(prefix).width;
	}
	const padLeft = Number.parseFloat(style.paddingLeft) || 12;
	const padRight = Number.parseFloat(style.paddingRight) || 12;
	const innerWidth = Math.max(1, input.clientWidth - padLeft - padRight);
	return Math.min(1, Math.max(0, (textWidth - input.scrollLeft) / innerWidth));
}

export function useSignInMonti(submitting: boolean) {
	const [look, setLook] = useState<MontiSignInLook>({ kind: "idle" });
	const [outcome, setOutcome] = useState<MontiSignInOutcome>(null);
	const passwordShownRef = useRef(false);
	const focusFieldRef = useRef<"none" | "email" | "password">("none");
	const failedIdRef = useRef(0);
	const submittingRef = useRef(submitting);
	submittingRef.current = submitting;

	const trackEmail = useCallback((input: HTMLInputElement | null) => {
		focusFieldRef.current = "email";
		setLook({ kind: "follow", ratio: caretRatio(input) });
	}, []);

	const trackPassword = useCallback((input: HTMLInputElement | null) => {
		focusFieldRef.current = "password";
		if (passwordShownRef.current) setLook({ kind: "peek", ratio: caretRatio(input) });
		else setLook({ kind: "closed" });
	}, []);

	const setPasswordShown = useCallback((shown: boolean, input: HTMLInputElement | null) => {
		passwordShownRef.current = shown;
		if (focusFieldRef.current !== "password" && !shown) return;
		focusFieldRef.current = "password";
		if (shown) setLook({ kind: "peek", ratio: caretRatio(input) });
		else setLook({ kind: "closed" });
	}, []);

	const blurField = useCallback(() => {
		// 제출로 입력칸이 비활성화되며 생기는 가짜 blur에서는 직전 눈 상태를 그대로 둔다.
		if (submittingRef.current) return;
		focusFieldRef.current = "none";
		setLook({ kind: "idle" });
	}, []);

	const fail = useCallback(() => {
		failedIdRef.current += 1;
		setOutcome({ kind: "failed", id: failedIdRef.current });
	}, []);

	const recover = useCallback(() => {
		setOutcome((prev) => (prev?.kind === "failed" ? null : prev));
	}, []);

	return { look, outcome, trackEmail, trackPassword, setPasswordShown, blurField, fail, recover };
}
