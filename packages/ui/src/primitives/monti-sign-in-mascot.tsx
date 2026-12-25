import { useEffect, useRef } from "react";
import { useReducedMotion } from "../lib/use-reduced-motion.ts";
import { attachLoginMonti, type LoginMontiActor } from "./monti-login-engine.ts";

/** 로그인 폼 입력에 따른 Monti의 시선·눈 상태. */
export type MontiSignInLook =
	| { kind: "idle" }
	| { kind: "follow"; x: number; y: number }
	| { kind: "closed" }
	| { kind: "peek"; x: number; y: number };

/** 제출 실패 반응. `failed.id`를 올려 연속 실패에도 철푸덕을 다시 재생한다. */
export type MontiSignInOutcome = { kind: "failed"; id: number } | null;

export interface MontiSignInMascotProps {
	look: MontiSignInLook;
	outcome: MontiSignInOutcome;
}

function applyLook(actor: LoginMontiActor, look: MontiSignInLook) {
	if (look.kind === "closed") {
		actor.cover(true);
		actor.peek(false);
	} else if (look.kind === "peek") {
		actor.cover(true);
		actor.peek(true);
		actor.lookAt(look.x, look.y);
	} else if (look.kind === "follow") {
		actor.cover(false);
		actor.lookAt(look.x, look.y);
	} else {
		actor.cover(false);
		actor.rest();
	}
}

/**
 * 로그인 카드 상단 가장자리(`y=787`)에 발을 딛고 앉아 포인터·입력·실패에 반응하는 전신 Monti.
 * 공식 `monti_brand` Motion 1.14 인터랙티브 엔진을 사용하며, 움직임 줄이기(`prefers-reduced-motion: reduce`)를 따른다.
 */
export function MontiSignInMascot({ look, outcome }: MontiSignInMascotProps) {
	const reduced = useReducedMotion();
	const groupRef = useRef<SVGGElement>(null);
	const actorRef = useRef<LoginMontiActor | null>(null);
	const lookRef = useRef(look);
	const outcomeRef = useRef(outcome);
	const lastFailedIdRef = useRef(-1);
	lookRef.current = look;
	outcomeRef.current = outcome;

	useEffect(() => {
		if (reduced === null) return;
		const group = groupRef.current;
		if (!group) return;
		const actor = attachLoginMonti(group, reduced);
		actorRef.current = actor;
		applyLook(actor, lookRef.current);
		if (outcomeRef.current?.kind === "failed") {
			lastFailedIdRef.current = outcomeRef.current.id;
			actor.fail();
		}

		const onPointerMove = (event: PointerEvent) => {
			if (lookRef.current.kind === "idle") actor.lookAt(event.clientX, event.clientY);
		};
		const onPointerLeave = () => {
			if (lookRef.current.kind === "idle") actor.rest();
		};
		document.addEventListener("pointermove", onPointerMove);
		document.documentElement.addEventListener("pointerleave", onPointerLeave);

		return () => {
			document.removeEventListener("pointermove", onPointerMove);
			document.documentElement.removeEventListener("pointerleave", onPointerLeave);
			actor.destroy();
			actorRef.current = null;
		};
	}, [reduced]);

	useEffect(() => {
		const actor = actorRef.current;
		if (actor) applyLook(actor, look);
	}, [look]);

	useEffect(() => {
		const actor = actorRef.current;
		if (!actor) return;
		if (outcome?.kind === "failed" && outcome.id !== lastFailedIdRef.current) {
			lastFailedIdRef.current = outcome.id;
			actor.fail();
		} else if (outcome === null) {
			actor.recover();
		}
	}, [outcome]);

	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="-65 118 1250 669"
			aria-hidden="true"
			data-slot="monti-sign-in-mascot"
			className="block aspect-[1250/669] w-80 max-w-full flex-none select-none overflow-visible"
		>
			<g ref={groupRef} />
		</svg>
	);
}
