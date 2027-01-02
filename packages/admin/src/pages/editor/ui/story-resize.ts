import { screen } from "storybook/test";
import { cancelResize } from "../../../fixtures/pointer-gesture.ts";
import { type bodyScene, editorOf, isSaved } from "./story-harness.tsx";

/** 두 취소 경로에서 화면 크기와 실제 편집 상태를 모아 원래 값과 비교한다. */
export async function resizeCancellationWitness<T>(
	canvasElement: HTMLElement,
	body: HTMLElement,
	grip: HTMLElement,
	delta: number,
	size: () => T,
	scene: ReturnType<typeof bodyScene>,
) {
	const before = size();
	const doc = editorOf(body).getJSON();
	const sizes: [T, boolean][] = [];
	const edits: unknown[] = [];
	for (const method of ["escape", "capture"] as const) {
		const ended = await cancelResize(grip, delta, method);
		sizes.push([size(), ended]);
		edits.push([
			editorOf(body).getJSON(),
			screen.getByRole("button", { name: "되돌리기" }).matches(":disabled"),
			isSaved(canvasElement),
			scene.calls("entries.update"),
		]);
	}
	return {
		sizes: {
			observed: sizes,
			expected: [
				[before, true],
				[before, true],
			],
		},
		edits: {
			observed: edits,
			expected: [
				[doc, true, true, []],
				[doc, true, true, []],
			],
		},
	};
}
