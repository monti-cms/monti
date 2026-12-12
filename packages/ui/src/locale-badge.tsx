import type { PublishStatus } from "@monti-cms/shared-ui";

const SPOKEN: Record<PublishStatus, string> = { draft: "초안", changed: "바뀜", published: "발행됨" };

export interface LocaleBadgeProps {
	/** 글의 언어들과 언어마다의 발행 상태. `status`가 없으면 발행됨이다. */
	locales: readonly { code: string; status?: PublishStatus }[];
	/** 이 수를 넘는 언어는 `+N`으로 줄인다. */
	max?: number;
}

/**
 * 목록 `언어` 열의 언어 줄. 언어마다 앞에 작은 점을 찍어 발행 상태를 보인다:
 * 발행됨은 초록 점, 바뀜은 주황 점과 굵은 글자, 초안은 속이 빈 고리와 흐린 글자. 상태 낱말은 화면 읽기 프로그램에만 읽힌다.
 */
export function LocaleBadge({ locales, max = 3 }: LocaleBadgeProps) {
	const shown = locales.slice(0, max);
	const rest = locales.length - shown.length;
	return (
		<span data-slot="locale-badge" className="inline-flex items-center gap-2.5 uppercase">
			{shown.map(({ code, status = "published" }) => (
				<span
					key={code}
					data-slot="locale-chip"
					data-status={status}
					className="group/locale inline-flex items-center gap-1 font-medium text-type-caption tabular-nums data-[status=changed]:font-semibold data-[status=changed]:text-ink data-[status=draft]:text-muted data-[status=published]:text-label"
				>
					<span
						aria-hidden="true"
						className="size-1.25 flex-none rounded-full group-data-[status=draft]/locale:border-[1.5px] group-data-[status=draft]/locale:border-status-dot group-data-[status=changed]/locale:bg-status-changed group-data-[status=draft]/locale:bg-transparent group-data-[status=published]/locale:bg-status-published"
					/>
					{code}
					<span className="sr-only"> {SPOKEN[status]}</span>
				</span>
			))}
			{rest > 0 ? <span className="text-label text-type-caption tabular-nums">+{rest}</span> : null}
		</span>
	);
}
