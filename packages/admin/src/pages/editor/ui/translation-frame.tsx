import { Button, Icon, ModeBar, SourceSplit, Tooltip, TranslationSummary } from "@monti-cms/ui";
import { Columns2, Link2, Rows2 } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { translationCounts } from "../model/translation-model.ts";
import { EditorLocaleMenu } from "./locale-switcher.tsx";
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

/** 상태 줄 왼쪽 묶음 사이의 세로 구분선. */
export const BarSeparator = () => <span aria-hidden="true" className="h-4 w-px flex-none bg-line" />;

/** 상태 줄의 `원문 · 한국어` 토글. 눌린 동안 원문 칸이 열려 있다. */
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
	return (
		<Button variant={open ? "secondary" : "quiet"} size="sm" aria-pressed={open} onClick={() => onOpenChange(!open)}>
			<Icon icon={Columns2} />
			{t.sourceLabel(localeName(sourceLocale, sourceLocale))}
		</Button>
	);
}

/** 상태 줄의 `행 맞춤` 토글. 원문 칸이 열려 있을 때만 선다. */
function AlignToggle({ aligned, onAlignedChange }: { aligned: boolean; onAlignedChange: (aligned: boolean) => void }) {
	const { translation: t } = useMessages().editor;
	return (
		<Tooltip label={t.split.align}>
			<Button
				variant={aligned ? "secondary" : "quiet"}
				size="sm"
				iconOnly
				aria-pressed={aligned}
				aria-label={t.split.align}
				onClick={() => onAlignedChange(!aligned)}
			>
				<Icon icon={Rows2} />
			</Button>
		</Tooltip>
	);
}

/**
 * 다국어 저장된 글의 상태 줄 왼쪽: 언어 메뉴, 번역 글이면 원문 칸 토글과 (칸이 열렸을 때) 행 맞춤 토글.
 * 부르는 쪽은 `translation.entry`가 있을 때만 그린다(빈 요소를 넘기면 빈 상태 줄이 선다).
 */
export function TranslationBarStart({
	translation,
	aligned,
	onAlignedChange,
}: {
	translation: EditorTranslation;
	aligned: boolean;
	onAlignedChange: (aligned: boolean) => void;
}) {
	const { entry, isTranslation, jump } = translation;
	return (
		<>
			<EditorLocaleMenu translation={translation} />
			{isTranslation && entry ? (
				<>
					<BarSeparator />
					<SourceToggle sourceLocale={entry.source_locale} open={jump.paneOpen} onOpenChange={jump.setPaneOpen} />
					{jump.paneOpen ? <AlignToggle aligned={aligned} onAlignedChange={onAlignedChange} /> : null}
				</>
			) : null}
		</>
	);
}

/** 원문 칸과 그 안의 것들을 잇는 분할 틀. 미번역 화면과 번역 편집 화면이 함께 쓴다. 여닫는 토글은 하단 상태 줄에 있다. */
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
 * 언어 메뉴 · 원문 칸 토글 · 행 맞춤 · 바로 가기는 하단 상태 줄에 선다. 막대는 글쇠를 받지 않는다. `Esc`는 `useEditorTranslation`이 받는다.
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
