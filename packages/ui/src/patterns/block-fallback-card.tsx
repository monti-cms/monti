import { Blocks, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Icon } from "../foundation.ts";
import { cn } from "../lib/utils.ts";

export interface BlockFallbackCardProps {
	/** 블록 종류의 이름. */
	name: string;
	/** 속성을 한 줄로 줄인 글. 길면 끝을 줄인다. */
	summary?: string;
	/** 그리지 못한 까닭. 주면 오류 모양이 된다. */
	notice?: string;
	/** 안의 글이나 블록. 없으면 머리 줄만 선다. */
	children?: ReactNode;
}

/** 제 모양이 없는 맞춤 블록을 본문에서 대신하는 카드. 종류와 속성을 머리에 두고, 안의 글은 그대로 고친다. */
export function BlockFallbackCard({ name, summary, notice, children }: BlockFallbackCardProps) {
	const danger = notice !== undefined;
	return (
		<div
			data-slot="block-fallback-card"
			data-tone={danger ? "danger" : undefined}
			// 오류 면은 틀(frame)과 같은 밝기라, 그 위의 것도 틀 위에 선 것처럼 보인다.
			data-monti-surface={danger ? "frame" : "block"}
			className={cn(
				"flex w-full min-w-0 flex-col gap-2 rounded-control border px-3 py-2.5 text-ink",
				danger ? "border-danger-line bg-danger-soft" : "border-line bg-block",
			)}
		>
			<div
				contentEditable={false}
				className={cn(
					"flex min-h-6 min-w-0 select-none items-center gap-2 font-sans text-type-label [&>svg]:shrink-0",
					danger ? "[&>svg]:text-danger" : "[&>svg]:text-ink-soft",
				)}
			>
				<Icon icon={danger ? TriangleAlert : Blocks} />
				<span className="max-w-1/2 shrink-0 truncate font-semibold">{name}</span>
				{notice ? <span className="shrink-0 text-danger">{notice}</span> : null}
				{summary ? (
					<span title={summary} className="min-w-0 truncate text-ink-soft text-type-caption">
						{summary}
					</span>
				) : null}
			</div>
			{children ? <div data-slot="block-fallback-content">{children}</div> : null}
		</div>
	);
}
