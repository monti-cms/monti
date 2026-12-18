import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Extension } from "@tiptap/react";

/** 마지막 변경이 포인터로 고른 것인지. */
const pointerKey = new PluginKey<boolean>("montiPressScroll");

/**
 * 누르는 것만으로는 스크롤하지 않는다. ProseMirror는 누를 때마다 커서 아래 여백(`CARET_ROOM`)이 보이게 스크롤해서, 화면 끝에 걸친
 * 줄을 두 번 누르면 두 번째 누름이 다른 글에 닿았다. 누름마다 처음 고른 것 한 번만 막으므로, 끌어 고르기와 글쇠의 스크롤은 그대로다.
 */
export const PressScroll = Extension.create({
	name: "pressScroll",
	addProseMirrorPlugins() {
		let pressed = false;
		return [
			new Plugin<boolean>({
				key: pointerKey,
				state: {
					init: () => false,
					apply: (tr, was) => (tr.getMeta("appendedTransaction") ? was : tr.getMeta("pointer") === true),
				},
				props: {
					handleDOMEvents: {
						mousedown: () => {
							pressed = true;
							return false;
						},
					},
					handleScrollToSelection: (view) => {
						const hold = pressed && pointerKey.getState(view.state) === true;
						pressed = false;
						return hold;
					},
				},
			}),
		];
	},
});
