import type { PublishStatus } from "@monti-cms/shared-ui";

const SPOKEN: Record<PublishStatus, string> = { draft: "초안", changed: "바뀜", published: "발행됨" };

export interface LocaleBadgeProps {
	/** 글의 언어들과 언어마다의 발행 상태. `status`가 없으면 발행됨이다. */
	locales: readonly { code: string; status?: PublishStatus }[];
	/** 이 수를 넘는 언어는 `+N`으로 줄인다. */
	max?: number;
}

/**
 * 목록 `언어` 열의 언어 칩 줄. 언어마다 발행 상태를 칩 색으로 보인다:
 * 발행됨은 초록 칩, 바뀜은 주황 칩, 초안은 점선 테두리 칩. 상태 낱말은 화면 읽기 프로그램에만 읽힌다.
 */
export function LocaleBadge({ locales, max = 3 }: LocaleBadgeProps) {
	const shown = locales.slice(0, max);
	const rest = locales.length - shown.length;
	return (
		<span data-slot="locale-badge" className="inline-flex items-center gap-1 uppercase">
			{shown.map(({ code, status = "published" }) => (
				<span
					key={code}
					data-slot="locale-chip"
					data-status={status}
					className="inline-flex h-5.5 items-center rounded-xs px-1.5 text-type-caption tabular-nums data-[status=draft]:border data-[status=draft]:border-control-ring data-[status=draft]:border-dashed data-[status=changed]:bg-status-changed-bg data-[status=draft]:bg-transparent data-[status=published]:bg-status-published-bg data-[status=changed]:font-semibold data-[status=draft]:font-medium data-[status=published]:font-semibold data-[status=changed]:text-status-changed data-[status=draft]:text-label data-[status=published]:text-status-published"
				>
					{code}
					<span className="sr-only"> {SPOKEN[status]}</span>
				</span>
			))}
			{rest > 0 ? <span className="text-label text-type-caption tabular-nums">+{rest}</span> : null}
		</span>
	);
}
