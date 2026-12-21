import { Icon, ModeBar, SourceSplit, ToggleButton, Tooltip, TranslationSummary } from "@monti-cms/ui";
import { Columns2, Link2, Rows2 } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { translationCounts } from "../model/translation-model.ts";
import { SourcePane } from "./source-pane.tsx";
import type { EditorTranslation } from "./use-editor-translation.ts";
import { useRowAlign } from "./use-row-align.ts";
import { useSplitRatio } from "./use-split-ratio.ts";

/** 남은 일의 바로 가기가 설 때만 참이다. 서지 않을 때 빈 요소를 넘기지 않아야 상태 줄의 구분선이 함께 숨는다. */
export function hasJumps({ status, readOnly }: EditorTranslation): boolean {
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

/** 상단바의 원문 칸 토글(`Columns2`). 눌린 동안 원문 칸이 열려 있다. 눌러도 본문의 커서 블록 표시가 유지된다. */
export function SourceToggle({
	sourceLocale,
	open,
	onOpenChange,
}: {
	sourceLocale: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const { translation: t } = useMessages().editor;
	const label = t.sourceLabel(localeName(sourceLocale, sourceLocale));
	return (
		<Tooltip label={label}>
			<ToggleButton
				size="md"
				iconOnly
				pressed={open}
				aria-label={label}
				data-keep-cursor=""
				onClick={() => onOpenChange(!open)}
			>
				<Icon icon={Columns2} />
			</ToggleButton>
		</Tooltip>
	);
}

/** 상단바의 `행 맞춤` 토글(`Rows2`). 원문 칸이 열려 있을 때만 선다. */
function AlignToggle({ aligned, onAlignedChange }: { aligned: boolean; onAlignedChange: (aligned: boolean) => void }) {
	const { translation: t } = useMessages().editor;
	return (
		<Tooltip label={t.split.align}>
			<ToggleButton
				size="md"
				iconOnly
				pressed={aligned}
				aria-label={t.split.align}
				data-keep-cursor=""
				onClick={() => onAlignedChange(!aligned)}
			>
				<Icon icon={Rows2} />
			</ToggleButton>
		</Tooltip>
	);
}

/** 번역 글 상단바의 보기 토글: (원문 칸이 열렸을 때) `행 맞춤`, 그 뒤 원문 칸 토글. `글 설정` 바로 앞에 선다. */
export function TranslationViewToggles({
	sourceLocale,
	open,
	onOpenChange,
	aligned,
	onAlignedChange,
}: {
	sourceLocale: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	aligned: boolean;
	onAlignedChange: (aligned: boolean) => void;
}) {
	return (
		<>
			{open ? <AlignToggle aligned={aligned} onAlignedChange={onAlignedChange} /> : null}
			<SourceToggle sourceLocale={sourceLocale} open={open} onOpenChange={onOpenChange} />
		</>
	);
}

/** 원문 칸과 그 안의 것들을 잇는 분할 틀. 미번역 화면과 번역 편집 화면이 함께 쓴다. 여닫는 토글은 상단바에 있다. */
export function SourceFrame({
	source,
	open,
	aligned,
	floatingBar,
	children,
}: {
	source: ReactNode;
	open: boolean;
	aligned?: boolean;
	/** 판 아래 가운데에 뜨는 막대(클릭 연결 안내). */
	floatingBar?: ReactNode;
	children: ReactNode;
}) {
	const { split } = useMessages().editor.translation;
	const [ratio, setRatio] = useSplitRatio();
	return (
		<div className="min-h-0 flex-1">
			<SourceSplit
				open={open}
				aligned={aligned}
				source={source}
				floatingBar={floatingBar}
				ratio={ratio}
				onRatioChange={setRatio}
				labels={{ resize: split.resize, source: split.source }}
			>
				{children}
			</SourceSplit>
		</div>
	);
}

/**
 * 편집 화면의 번역 틀: 원문 언어 글은 판을 나누지 않아 세로 공간을 다 쓰고, 번역 언어일 때만 원문 칸과 판 아래의 클릭 연결 안내 막대를 띄운다.
 * 원문 칸 토글 · 행 맞춤은 상단바(`글 설정` 앞)에, 언어 메뉴 · 바로 가기는 하단 상태 줄에 선다. 막대는 글쇠를 받지 않는다. `Esc`는 `useEditorTranslation`이 받는다.
 */
export function TranslationFrame({
	translation,
	aligned = false,
	children,
}: {
	translation: EditorTranslation;
	aligned?: boolean;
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
		pendingPairs: translation.pendingPairs,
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
					source={isTranslation ? <SourcePane translation={translation} /> : undefined}
					open={jump.paneOpen}
					aligned={aligned}
					floatingBar={floatingBar}
				>
					{children}
				</SourceFrame>
			</div>
		);
	}
	return <div className="flex min-h-0 flex-1 flex-col">{children}</div>;
}
