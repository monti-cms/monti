import { type ReactNode, useEffect, useRef } from "react";
import { Button } from "../foundation.ts";
import { Banner } from "./banner.tsx";

export interface LoadMoreProps {
	/** 단추 이름(`더 보기`). */
	label: string;
	/** 다음 묶음을 불러오는 중. 단추를 끄고 도는 표시를 보인다. */
	loading?: boolean;
	/** 끝이 보여도 저절로 부르지 않는다(목록을 다시 읽거나 바꾸는 동안). 단추는 그대로 누를 수 있다. */
	paused?: boolean;
	/** 다음 묶음을 못 불러왔을 때의 말. 있는 동안은 저절로 부르지 않고, 단추를 눌러야 다시 부른다. */
	error?: ReactNode;
	onLoadMore: () => void;
}

/**
 * 목록 끝의 이어 불러오기. 단추가 화면에 들어오면 저절로 부르고, 눌러도 부른다. 남은 것이 없으면 쓰는 쪽이 세우지 않는다.
 * 부르고 나서도 단추가 여전히 보이면(묶음이 짧으면) `loading`이 풀릴 때 이어서 또 부른다.
 */
export function LoadMore({ label, loading = false, paused = false, error, onLoadMore }: LoadMoreProps) {
	const anchor = useRef<HTMLDivElement>(null);
	const load = useRef(onLoadMore);
	load.current = onLoadMore;
	const armed = !loading && !paused && !error;

	useEffect(() => {
		if (!armed || !anchor.current) return;
		// 이미 보이는 것도 새로 지켜볼 때 한 번 알려 주므로, 준비될 때마다 새로 만든다.
		const observer = new IntersectionObserver((entries) => {
			if (entries.some((entry) => entry.isIntersecting)) load.current();
		});
		observer.observe(anchor.current);
		return () => observer.disconnect();
	}, [armed]);

	return (
		<div ref={anchor} data-slot="load-more" className="flex flex-col items-center gap-3 py-4">
			{error && !loading ? <Banner tone="error">{error}</Banner> : null}
			<Button variant="secondary" size="sm" loading={loading} onClick={() => load.current()}>
				{label}
			</Button>
		</div>
	);
}
