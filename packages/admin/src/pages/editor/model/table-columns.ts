// 표의 열 폭 계산. 열 폭은 합이 100인 양수 비율이고, 한 번도 조절하지 않은 표는 폭을 적지 않는다(`null`).

/** 소수 한 자리로 맞춘 몫. 남거나 모자란 만큼은 가장 넓은 열이 받아 합이 늘 100이다. */
function settle(shares: readonly number[]): number[] {
	const total = shares.reduce((sum, share) => sum + share, 0);
	const tenths = shares.map((share) => Math.max(1, Math.round((share / total) * 1000)));
	const rest = 1000 - tenths.reduce((sum, share) => sum + share, 0);
	const widest = tenths.indexOf(Math.max(...tenths));
	return tenths.map((share, index) => (index === widest ? share + rest : share) / 10);
}

/** 저장된 열 폭이 지금 열 수에 맞는 양수 배열이면 합이 100인 몫으로, 아니면 `null`. */
export function savedShares(colWidths: unknown, columns: number): number[] | null {
	if (!Array.isArray(colWidths) || colWidths.length !== columns) return null;
	return colWidths.every((share) => Number.isFinite(share) && share > 0) ? settle(colWidths as number[]) : null;
}

/** 화면에 나눌 몫. 저장된 폭이 없으면 똑같이 나눈다. */
export function columnShares(colWidths: unknown, columns: number): number[] {
	return savedShares(colWidths, columns) ?? Array.from({ length: columns }, () => 100 / columns);
}

/** `at` 자리에 열을 더한다. 새 열은 똑같이 나눈 몫을 받고 나머지 열은 비율대로 줄어든다. */
export function insertShare(colWidths: unknown, columns: number, at: number): number[] | null {
	const shares = savedShares(colWidths, columns);
	return shares && settle(shares.toSpliced(at, 0, 100 / columns));
}

/** `at` 자리의 열을 뺀다. 그 몫은 나머지 열이 비율대로 나눠 받는다. */
export function removeShare(colWidths: unknown, columns: number, at: number): number[] | null {
	const shares = savedShares(colWidths, columns);
	return shares && settle(shares.toSpliced(at, 1));
}

/** `border`번째 열의 몫을 `to`로 바꾼다. 오른쪽 이웃하고만 주고받아 표 너비와 다른 열은 그대로다. */
export function moveBorder(shares: readonly number[], border: number, to: number): number[] {
	const both = (shares[border] ?? 0) + (shares[border + 1] ?? 0);
	return settle(shares.with(border, to).with(border + 1, both - to));
}
