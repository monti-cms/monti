import { Children, type ReactNode } from "react";

/** 메뉴 줄의 글자를 말줄임할 수 있는 칸에 담는다. flex 안의 맨글자는 스스로 줄지 않는다. 아이콘 같은 요소는 그대로 둔다. */
export function menuLabel(children: ReactNode): ReactNode {
	const parts: ReactNode[] = [];
	let text = "";
	const flush = () => {
		if (text === "") return;
		parts.push(
			<span key={`text-${parts.length}`} className="min-w-0 truncate">
				{text}
			</span>,
		);
		text = "";
	};
	for (const child of Children.toArray(children)) {
		if (typeof child === "string" || typeof child === "number") {
			text += child;
			continue;
		}
		flush();
		parts.push(child);
	}
	flush();
	return parts;
}
