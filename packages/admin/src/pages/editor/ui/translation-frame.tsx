import { Banner, Button, SourceSplit, TranslationSummary } from "@monti-cms/ui";
import { type ReactNode, useRef, useState } from "react";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { translationCounts } from "../model/translation-model.ts";
import { SourcePane } from "./source-pane.tsx";
import type { EditorTranslation } from "./use-editor-translation.ts";
import { useRowAlign } from "./use-row-align.ts";
import { useSplitRatio } from "./use-split-ratio.ts";

/** 남은 일의 바로 가기. 발행본 보기와 원문 글에는 없다. */
export function TranslationJumps({ translation: { status, readOnly, jump } }: { translation: EditorTranslation }) {
	const m = useMessages();
	if (!status || readOnly) return null;
	return (
		<TranslationSummary
			{...translationCounts(status)}
			onNextOutdated={jump.goOutdated}
			onNextUnseen={jump.goUnseen}
			labels={m.editor.translation.summary}
		/>
	);
}

/** 원문 칸과 그 안의 것들을 잇는 분할 틀. 미번역 화면과 번역 편집 화면이 함께 쓴다. */
export function SourceFrame({
	sourceLocale,
	source,
	open,
	onOpenChange,
	aligned,
	onAlignedChange,
	toolbar,
	banner,
	children,
}: {
	sourceLocale: string;
	source: ReactNode;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	aligned?: boolean;
	onAlignedChange?: (aligned: boolean) => void;
	toolbar?: ReactNode;
	banner?: ReactNode;
	children: ReactNode;
}) {
	const { translation: t } = useMessages().editor;
	const [ratio, setRatio] = useSplitRatio();
	return (
		<div className="min-h-0 flex-1">
			<SourceSplit
				open={open}
				onOpenChange={onOpenChange}
				aligned={aligned}
				onAlignedChange={onAlignedChange}
				sourceLabel={t.sourceLabel(localeName(sourceLocale, sourceLocale))}
				source={source}
				toolbar={toolbar}
				banner={banner}
				ratio={ratio}
				onRatioChange={setRatio}
				labels={t.split}
			>
				{children}
			</SourceSplit>
		</div>
	);
}

/**
 * 편집 화면의 번역 틀: 원문 언어 단일 창에서는 서브바를 띄우지 않아 세로 공간을 다 쓰고,
 * 번역 언어일 때만 원문 칸과 남은 일 바로 가기, 클릭 연결 안내 배너를 띄운다.
 */
export function TranslationFrame({
	translation,
	aligned = false,
	onAlignedChange,
	children,
}: {
	translation: EditorTranslation;
	aligned?: boolean;
	onAlignedChange?: (aligned: boolean) => void;
	children: ReactNode;
}) {
	const m = useMessages().editor.translation.block;
	const { entry, isTranslation, jump, linkingSourceId, cancelLinking } = translation;
	const [split] = useState(entry !== null);
	const hostRef = useRef<HTMLDivElement>(null);
	useRowAlign({
		containerRef: hostRef,
		active: split && isTranslation && jump.paneOpen && aligned,
		paneOpen: jump.paneOpen,
		status: translation.status,
		draftBlockIds: translation.draftBlockIds,
	});
	const banner =
		linkingSourceId !== null ? (
			<div data-slot="linking-banner">
				<Banner>
					<span className="flex items-center justify-between gap-2">
						{m.linkBanner}
						<Button variant="quiet" size="xs" onClick={cancelLinking}>
							{m.linkCancel}
						</Button>
					</span>
				</Banner>
			</div>
		) : null;
	if (split) {
		return (
			<div ref={hostRef} className="flex min-h-0 flex-1 flex-col">
				<SourceFrame
					sourceLocale={entry?.source_locale ?? ""}
					source={isTranslation ? <SourcePane translation={translation} /> : undefined}
					open={jump.paneOpen}
					onOpenChange={jump.setPaneOpen}
					aligned={aligned}
					onAlignedChange={onAlignedChange}
					toolbar={isTranslation ? <TranslationJumps translation={translation} /> : undefined}
					banner={banner}
				>
					{children}
				</SourceFrame>
			</div>
		);
	}
	return <div className="flex min-h-0 flex-1 flex-col">{children}</div>;
}
