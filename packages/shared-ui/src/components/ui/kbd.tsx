import type { ReactNode } from "react";

// shadcn/ui(base-nova) kbd. Monti는 키캡 글자를 고정폭(mono)으로 쓴다.

/** 단축키 키캡. 키 하나에 하나씩 나란히 둔다(`⌘` `K`). */
export function Kbd({ children }: { children: ReactNode }) {
	return (
		<kbd
			data-slot="kbd"
			className="pointer-events-none inline-flex h-5 w-fit min-w-5 select-none items-center justify-center gap-1 rounded-sm bg-chip in-data-[slot=tooltip-content]:bg-tooltip-ink/20 px-1 font-mono in-data-[slot=tooltip-content]:text-tooltip-ink text-label text-type-caption [&_svg:not([class*='size-'])]:size-3"
		>
			{children}
		</kbd>
	);
}
