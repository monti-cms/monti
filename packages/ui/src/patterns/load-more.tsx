import { type ReactNode, useEffect, useRef } from "react";
import { Button, Skeleton } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";

export interface LoadMoreProps {
	/** 글쇠로만 닿는 단추의 이름(`더 보기`). */
	label: string;
	/** 못 불러왔을 때 다시 부르는 단추의 이름. */
	retryLabel?: string;
	/** 다음 묶음을 불러오는 중. 잠깐 뒤에 자리 표시 두 줄이 드러난다. */
	loading?: boolean;
	/** 끝에 가까워져도 저절로 부르지 않는다(목록을 다시 읽거나 바꾸는 동안). */
	paused?: boolean;
	/** 다음 묶음을 못 불러왔을 때의 말. 있는 동안은 저절로 부르지 않고, `retryLabel` 단추를 눌러야 다시 부른다. */
	error?: ReactNode;
	/** 지금까지 불러온 항목 수. 빠른 응답에서도 짧은 묶음 뒤 끝이 여전히 가까우면 이어서 부른다. */
	loaded?: number;
	onLoadMore: () => void;
}

/** 목록 끝이 스크롤 칸 아래 640px 안으로 들어오면 미리 부른다. 끝에 닿기 전에 다음 묶음이 붙어 스크롤이 끊기지 않는다. */
const PREFETCH = "0px 0px 640px 0px";

/**
 * 목록 끝의 이어 불러오기. 끝에 닿기 전에 저절로 부르므로 쉴 때는 아무것도 보이지 않고, 글쇠로 들어왔을 때만 단추가 드러난다.
 * 남은 것이 없으면 쓰는 쪽이 세우지 않는다. 부르고 나서도 끝이 여전히 가까우면(묶음이 짧으면) `loading`이 풀릴 때 이어서 또 부른다.
 */
export function LoadMore(inputProps: LoadMoreProps) {
	const uiText = useUiMessages();
	const { label, retryLabel = uiText.retry, loading = false, paused = false, error, loaded, onLoadMore } = inputProps;

	const anchor = useRef<HTMLDivElement>(null);
	const load = useRef(onLoadMore);
	load.current = onLoadMore;
	const armed = !loading && !paused && !error;

	useEffect(() => {
		// 새 묶음이 들어와 `loaded`가 늘면 끝이 여전히 가까운지 다시 지켜본다.
		if (!armed || !anchor.current || (loaded !== undefined && loaded < 0)) return;
		// `rootMargin`은 뿌리로 준 스크롤 칸에만 먹으므로, 목록이 선 스크롤 칸(화면 본문 · 대화창 몸)을 찾아 준다.
		const root = anchor.current.closest('[data-slot="scroll-area-viewport"], [data-slot="dialog-body"]');
		// 이미 가까운 것도 새로 지켜볼 때 한 번 알려 주므로, 준비될 때마다 새로 만든다.
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) load.current();
			},
			{ root, rootMargin: PREFETCH },
		);
		observer.observe(anchor.current);
		return () => observer.disconnect();
	}, [armed, loaded]);

	return (
		<div ref={anchor} data-slot="load-more" aria-busy={loading || undefined} className="min-h-px">
			{loading ? (
				<div className="flex animate-delayed-reveal flex-col gap-2 px-3 py-2">
					<Skeleton corner="control" height="control" />
					<Skeleton corner="control" height="control" />
				</div>
			) : error ? (
				<div className="flex h-9 items-center justify-between gap-3 px-3">
					<span role="alert" className="min-w-0 truncate text-danger text-type-label">
						{error}
					</span>
					<Button variant="secondary" size="xs" onClick={() => load.current()}>
						{retryLabel}
					</Button>
				</div>
			) : (
				<div className="sr-only focus-within:not-sr-only focus-within:flex focus-within:justify-center focus-within:py-2">
					<Button variant="quiet" size="xs" onClick={() => load.current()}>
						{label}
					</Button>
				</div>
			)}
		</div>
	);
}
