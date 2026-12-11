import type { ReactNode } from "react";
import { Spinner } from "./spinner.tsx";

/** 숨은 겹이 보일 말: 글자면 스타일시트가 속성에서 그려 화면 읽기와 테스트가 말을 한 번만 읽고, 아니면 그대로 숨겨 둔다. */
function GhostWords({ words }: { words: ReactNode }) {
	if (typeof words === "string" || typeof words === "number") return <span data-label={String(words)} />;
	return <span>{words}</span>;
}

/**
 * 버튼의 말. `reserve`(바뀔 말들)나 `spinner`(일할 수 있음)가 있으면, 말마다 숨은 겹을 같은 칸에 놓아 가장 넓은 것이 폭을 정한다.
 * `spinner`가 있으면 겹마다 일하는 줄(고리 + 6px + 말)도 놓아, 일을 시작해도 폭이 같다. 보이는 줄은 가운데에 선다.
 */
export function ButtonLabel({
	children,
	reserve,
	spinner,
	loading,
}: {
	children: ReactNode;
	reserve?: readonly string[];
	/** 일할 때 말 앞에 설 고리의 크기. 없으면 고리는 이 말에 들지 않는다(앞 아이콘 자리에 선다). */
	spinner?: "md" | "sm" | "text";
	loading: boolean;
}) {
	const words = [children, ...(reserve ?? [])];
	if (!spinner && words.length === 1) return children;
	return (
		<span className="mt-layers">
			<span className="mt-row">
				{spinner && loading && <Spinner size={spinner} />}
				{children}
			</span>
			{words.map((word, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: 겹은 순서가 바뀌지 않는다.
				<span key={index} aria-hidden="true" className="mt-ghost mt-row">
					{spinner && <Spinner size={spinner} />}
					<GhostWords words={word} />
				</span>
			))}
		</span>
	);
}
