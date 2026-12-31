/** 그리지 못한 블록 대신 까닭을 한 줄씩 보이는 상자. */
export function ProblemCard({ lines }: { lines: readonly string[] }) {
	return (
		<div role="alert" className="monti-block monti-block-problem">
			{[...new Set(lines)].map((line) => (
				<div key={line}>{line}</div>
			))}
		</div>
	);
}
