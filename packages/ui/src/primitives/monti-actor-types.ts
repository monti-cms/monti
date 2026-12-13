import type { RefObject } from "react";

export type MontiActorPose = "standing" | "melted" | "melt";
export type MontiActorReaction = "fail" | "melt" | "ok";

export interface MontiActorHandle {
	cover(on: boolean): void;
	peek(on: boolean): void;
	lookAt(x: number, y: number, boost?: number): void;
	lookRest(): void;
	react(kind: MontiActorReaction): void;
	recover(): void;
	reset(): void;
}

export interface MontiRigRefs {
	svg: RefObject<SVGSVGElement | null>;
	rig: RefObject<SVGGElement | null>;
	goo: RefObject<SVGGElement | null>;
	gooBlur: RefObject<SVGFEGaussianBlurElement | null>;
	puddle: RefObject<SVGPathElement | null>;
	body: RefObject<SVGPathElement | null>;
	tip: RefObject<SVGPathElement | null>;
	eyesG: RefObject<SVGGElement | null>;
	eyeL: RefObject<SVGGElement | null>;
	eyeR: RefObject<SVGGElement | null>;
	sqL: RefObject<SVGGElement | null>;
	sqR: RefObject<SVGGElement | null>;
	lidL: RefObject<SVGPathElement | null>;
	lidR: RefObject<SVGPathElement | null>;
	pupilL: RefObject<SVGPathElement | null>;
	pupilR: RefObject<SVGPathElement | null>;
	smileL: RefObject<SVGPathElement | null>;
	smileR: RefObject<SVGPathElement | null>;
}

export const MELT_GAZE: readonly [{ x: number; y: number }, { x: number; y: number }] = [
	{ x: -4, y: 22 },
	{ x: -4, y: 22 },
];
