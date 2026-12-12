import type { ReactNode } from "react";

/** 단축키 키캡. 키 하나에 하나씩 나란히 둔다(`⌘` `K`). */
export function Kbd({ children }: { children: ReactNode }) {
	return (
		<kbd className="monti:inline-flex monti:h-20 monti:min-w-20 monti:items-center monti:justify-center monti:rounded-sm monti:bg-chip monti:px-4 monti:font-mono monti:text-label monti:text-type-caption">
			{children}
		</kbd>
	);
}
