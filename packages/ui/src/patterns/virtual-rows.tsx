import type { ReactNode, Ref } from "react";

export interface VirtualRowsProps {
	ref?: Ref<HTMLDivElement>;
	/** 위쪽에서 그리지 않은 줄들의 높이 합(px). */
	before: number;
	/** 아래쪽에서 그리지 않은 줄들의 높이 합(px). */
	after: number;
	/** 지금 그리는 줄들(`TileGrid` 하나). */
	children: ReactNode;
}

const Spacer = ({ height }: { height: number }) => (height > 0 ? <div aria-hidden="true" style={{ height }} /> : null);

/** 격자의 가상 스크롤 틀. 화면 밖이라 그리지 않은 줄들의 자리를 위아래 빈칸으로 지켜, 격자는 보통 흐름대로 서고 스크롤 길이가 그대로다. */
export function VirtualRows({ ref, before, after, children }: VirtualRowsProps) {
	return (
		<div ref={ref} data-slot="virtual-rows" className="min-w-0">
			<Spacer height={before} />
			{children}
			<Spacer height={after} />
		</div>
	);
}
