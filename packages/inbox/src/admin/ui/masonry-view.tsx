import { useLayoutEffect, useRef, useState } from "react";
import { pinGroups } from "../model/list.ts";
import { useInboxUi } from "./inbox-context.tsx";
import type { ItemsViewProps } from "./item-view.ts";
import { ScrapCard } from "./scrap-card.tsx";

/** 카드 한 열의 가장 좁은 너비(px). */
const MIN_COLUMN = 240;

/** 감싼 칸에 들어가는 열의 수. */
function useColumns() {
	const ref = useRef<HTMLDivElement>(null);
	const [columns, setColumns] = useState(1);
	useLayoutEffect(() => {
		const box = ref.current;
		if (!box) return;
		const measure = () => setColumns(Math.max(1, Math.floor(box.clientWidth / MIN_COLUMN)));
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(box);
		return () => observer.disconnect();
	}, []);
	return { ref, columns };
}

/** 높이가 제각각인 카드를 열에 나눠 쌓는다. 차례대로 나눠 주므로 더 불러와도 이미 선 카드는 움직이지 않는다. */
function Columns({ items, columns, ...view }: ItemsViewProps & { columns: number }) {
	return (
		<div className="flex items-start gap-4">
			{Array.from({ length: columns }, (_, column) => column).map((column) => (
				<div key={column} className="flex min-w-0 flex-1 flex-col gap-4">
					{items
						.filter((_item, index) => index % columns === column)
						.map((item) => (
							<ScrapCard key={item.id} item={item} {...view} />
						))}
				</div>
			))}
		</div>
	);
}

/** 카드 보기. 고정한 것이 있으면 `고정됨`과 `기타`로 나눠 선다. */
export function MasonryView({ items, ...view }: ItemsViewProps) {
	const { m } = useInboxUi();
	const { ref, columns } = useColumns();
	const { pinned, rest } = pinGroups(items);
	const groups = [
		{ key: "pinned", label: m.pinned, items: pinned },
		{ key: "rest", label: pinned.length > 0 ? m.others : undefined, items: rest },
	].filter((group) => group.items.length > 0);
	return (
		<div ref={ref} data-view="masonry" className="flex flex-col gap-6">
			{groups.map(({ key, label, items: grouped }) => (
				<section key={key} aria-label={label} className="flex flex-col gap-2">
					{label ? <h2 className="m-0 text-ink-soft text-type-label">{label}</h2> : null}
					<Columns items={grouped} columns={columns} {...view} />
				</section>
			))}
		</div>
	);
}
