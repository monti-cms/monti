import { screen } from "storybook/test";
import { cancelResize } from "../../../fixtures/pointer-gesture.ts";
import { type bodyScene, editorOf, isSaved } from "./story-harness.tsx";

/** 취소 경로들의 화면 크기와 실제 편집 상태를 모아 원래 값과 비교한다. */
export async function resizeCancellationWitness<T>(
	canvasElement: HTMLElement,
	body: HTMLElement,
	grip: HTMLElement,
	delta: number,
	size: () => T,
	scene: ReturnType<typeof bodyScene>,
	removeGrip: () => Promise<void>,
	reopenGrip: () => Promise<void>,
) {
	const before = size();
	const doc = editorOf(body).getJSON();
	const sizes: [T, boolean][] = [];
	const edits: unknown[] = [];
	const observe = (ended: boolean) => {
		sizes.push([size(), ended]);
		edits.push([
			editorOf(body).getJSON(),
			screen.getByRole("button", { name: "되돌리기" }).matches(":disabled"),
			isSaved(canvasElement),
			scene.calls("entries.update"),
		]);
	};
	for (const method of ["escape", "capture", removeGrip] as const) {
		observe(await cancelResize(grip, delta, method));
	}
	await reopenGrip();
	observe(true);
	return {
		sizes: {
			observed: sizes,
			expected: Array.from({ length: 4 }, () => [before, true]),
		},
		edits: {
			observed: edits,
			expected: Array.from({ length: 4 }, () => [doc, true, true, []]),
		},
	};
}
