import { useLayoutEffect, useRef, useState } from "react";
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

/** 높이가 제각각인 카드를 열에 나눠 쌓는 보기. 차례대로 나눠 주므로 더 불러와도 이미 선 카드는 움직이지 않는다. */
export function MasonryView({ items, ...view }: ItemsViewProps) {
	const { ref, columns } = useColumns();
	return (
		<div ref={ref} data-view="masonry" className="flex items-start gap-4">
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
