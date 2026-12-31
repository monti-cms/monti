import type { MarkDefinition } from "@monti-cms/core";
import type { Editor } from "@tiptap/react";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { fitCount } from "../model/fit-count.ts";
import { CustomMarkButton } from "./custom-mark-button.tsx";
import { MoreMarks } from "./more-marks.tsx";

/**
 * 막대가 글 칸(`column`)을 벗어나지 않게 막대에 세울 단추의 수. 단추와 여백의 크기는 디자인 토큰이 정하므로 실제 너비를 잰다. 처음에는 `null`이라 모두
 * 그려 재고, 화면에 보이기 전에 수를 정한다. 마크의 종류가 바뀌면 `key`로 새로 만든다.
 */
function useFitCount(group: RefObject<HTMLElement | null>, column: Element | null, total: number) {
	const [count, setCount] = useState<number | null>(null);
	/** 한 번이라도 그린 단추의 너비. 막대에서 빠진 단추는 다시 잴 수 없다. */
	const widths = useRef<number[]>([]);
	const more = useRef(0);
	useLayoutEffect(() => {
		const box = group.current;
		const bar = box?.parentElement;
		if (!box || !bar || !column) return;
		const measure = () => {
			const buttons = [...box.querySelectorAll<HTMLElement>(":scope > button")].map((each) => each.offsetWidth);
			const shown = count ?? total;
			for (let at = 0; at < shown; at++) widths.current[at] = buttons[at] ?? widths.current[at] ?? 0;
			more.current = buttons[shown] ?? more.current;
			const room = column.clientWidth - (bar.offsetWidth - box.offsetWidth);
			const gap = Number.parseFloat(getComputedStyle(box).columnGap) || 0;
			setCount(fitCount(widths.current, { room, gap, more: more.current }));
		};
		measure();
		let frame = 0;
		// 알림을 받은 자리에서 막대의 너비를 바꾸면 브라우저가 알림을 다 전하지 못했다는 오류를 낸다. 다음 프레임에 재고 바로 그린다. 그리기를
		// 미루면 막대를 띄운 부품이 같은 프레임의 알림 자리에서 그것까지 그려 버린다.
		const watch = new ResizeObserver(() => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => flushSync(measure));
		});
		watch.observe(column);
		watch.observe(bar);
		return () => {
			watch.disconnect();
			cancelAnimationFrame(frame);
		};
	}, [group, column, count, total]);
	return count;
}

export interface CustomMarkButtonsProps {
	editor: Editor;
	definitions: readonly MarkDefinition[];
	/** 속성을 고칠 마크를 골랐다. */
	onEdit: (type: string) => void;
}

/** 서식 막대 끝의 맞춤 마크들. 글 칸에 다 들어가지 않는 것은 `더 보기`에 모은다. */
export function CustomMarkButtons({ editor, definitions, onEdit }: CustomMarkButtonsProps) {
	const group = useRef<HTMLDivElement>(null);
	const count = useFitCount(group, editor.view.dom.parentElement, definitions.length);
	const shown = count ?? definitions.length;
	return (
		<div ref={group} className="flex flex-none items-center gap-0.5">
			{definitions.slice(0, shown).map((definition) => (
				<CustomMarkButton
					key={definition.type}
					editor={editor}
					definition={definition}
					onEdit={() => onEdit(definition.type)}
				/>
			))}
			{count === null || shown < definitions.length ? (
				<MoreMarks editor={editor} definitions={definitions.slice(shown)} onEdit={onEdit} />
			) : null}
		</div>
	);
}
