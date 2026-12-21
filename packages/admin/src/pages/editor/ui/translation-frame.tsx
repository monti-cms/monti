import { ModeBar, SourceSplit, TranslationSummary } from "@monti-cms/ui";
import { Link2 } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { translationCounts } from "../model/translation-model.ts";
import { EditorLocaleMenu } from "./locale-switcher.tsx";
import { SourcePane } from "./source-pane.tsx";
import type { EditorTranslation } from "./use-editor-translation.ts";
import { useRowAlign } from "./use-row-align.ts";
import { useSplitRatio } from "./use-split-ratio.ts";

/** 남은 일의 바로 가기가 설 때만 참이다. 서지 않을 때 빈 요소를 넘기지 않아야 머리 줄의 구분선이 함께 숨는다. */
function hasJumps({ status, readOnly }: EditorTranslation): boolean {
	if (!status || readOnly) return false;
	const { outdated, unseen } = translationCounts(status);
	return outdated > 0 || unseen > 0;
}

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
	targetHeader,
	toolbar,
	floatingBar,
	children,
}: {
	sourceLocale: string;
	source: ReactNode;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	aligned?: boolean;
	onAlignedChange?: (aligned: boolean) => void;
	/** 번역 칸 머리 맨 앞의 언어 메뉴. */
	targetHeader?: ReactNode;
	toolbar?: ReactNode;
	/** 판 아래 가운데에 뜨는 막대(클릭 연결 안내). */
	floatingBar?: ReactNode;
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
				targetHeader={targetHeader}
				toolbar={toolbar}
				floatingBar={floatingBar}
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
 * 편집 화면의 번역 틀: 원문 언어 단일 창에서는 서브바를 띄우지 않아 세로 공간을 다 쓰고(언어 메뉴는 본문 제목 위에 선다),
 * 번역 언어일 때만 원문 칸과 머리 줄의 언어 메뉴 · 남은 일 바로 가기, 판 아래의 클릭 연결 안내 막대를 띄운다.
 * 막대는 글쇠를 받지 않는다. `Esc`는 `useEditorTranslation`이 받는다.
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
	const floatingBar =
		linkingSourceId !== null ? (
			<ModeBar icon={Link2} shortcut="Esc" cancelLabel={m.linkCancel} onCancel={cancelLinking}>
				{m.linkBanner}
			</ModeBar>
		) : undefined;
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
					targetHeader={isTranslation ? <EditorLocaleMenu translation={translation} /> : undefined}
					toolbar={isTranslation && hasJumps(translation) ? <TranslationJumps translation={translation} /> : undefined}
					floatingBar={floatingBar}
				>
					{children}
				</SourceFrame>
			</div>
		);
	}
	return <div className="flex min-h-0 flex-1 flex-col">{children}</div>;
}
