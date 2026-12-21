import { Button } from "../foundation.ts";
import { countLabel } from "../lib/translation.ts";

// 번역 글 편집 화면 하단 상태 줄의 바로 가기. 남은 일이 있을 때만 흐린 단추로 선다. 다 확인했으면 아무것도 그리지 않는다.

export interface TranslationSummaryLabels {
	/** 원문이 바뀐 곳의 이름. 기본 `바뀜`. */
	outdated: string;
	/** 확인하지 않은 곳의 이름. 기본 `미확인`. */
	unseen: string;
	/** 단추의 접근성 이름. 기본 `다음 원문 바뀜으로 이동 (3곳)`. */
	nextOutdated: (count: number) => string;
	/** 기본 `다음 확인 안 한 곳으로 이동 (5곳)`. */
	nextUnseen: (count: number) => string;
}

export interface TranslationSummaryProps {
	/** 원문이 바뀐 곳의 수(필드 + 본문 말단 블록). */
	outdated: number;
	/** 누르면 다음 원문 바뀜으로 간다(끝에서는 처음으로). 원문 칸을 여는 일도 부르는 쪽이 한다. */
	onNextOutdated?: () => void;
	/** 아직 확인하지 않은 곳의 수. */
	unseen: number;
	onNextUnseen?: () => void;
	labels?: Partial<TranslationSummaryLabels>;
}

/** `[바뀜 3] [미확인 5]`. 바뀜은 주황 굵은 글자, 미확인은 흐린 이름에 진한 개수다. 0인 쪽은 서지 않고, 99를 넘으면 `99+`다. 둘 다 0이면 `null`이다. */
export function TranslationSummary({
	outdated,
	onNextOutdated,
	unseen,
	onNextUnseen,
	labels,
}: TranslationSummaryProps) {
	const {
		outdated: outdatedLabel = "바뀜",
		unseen: unseenLabel = "미확인",
		nextOutdated = (count: number) => `다음 원문 바뀜으로 이동 (${count}곳)`,
		nextUnseen = (count: number) => `다음 확인 안 한 곳으로 이동 (${count}곳)`,
	} = labels ?? {};
	if (outdated <= 0 && unseen <= 0) return null;
	return (
		<div data-slot="translation-summary" className="flex flex-none items-center gap-1">
			{outdated > 0 ? (
				<Button variant="quiet" size="xs" aria-label={nextOutdated(outdated)} onClick={onNextOutdated}>
					<span className="font-semibold text-status-changed">
						{outdatedLabel} <span className="tabular-nums">{countLabel(outdated)}</span>
					</span>
				</Button>
			) : null}
			{unseen > 0 ? (
				<Button variant="quiet" size="xs" aria-label={nextUnseen(unseen)} onClick={onNextUnseen}>
					<span>
						<span className="text-ink-soft">{unseenLabel}</span>{" "}
						<span className="font-semibold text-ink tabular-nums">{countLabel(unseen)}</span>
					</span>
				</Button>
			) : null}
		</div>
	);
}
