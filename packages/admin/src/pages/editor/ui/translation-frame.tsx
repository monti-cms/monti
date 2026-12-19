import { SourceSplit, TranslationSummary } from "@monti-cms/ui";
import { type ReactNode, useRef, useState } from "react";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { translationCounts } from "../model/translation-model.ts";
import { EditorLocaleMenu } from "./locale-switcher.tsx";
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
	menu,
	toolbar,
	children,
}: {
	sourceLocale: string;
	source: ReactNode;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	aligned?: boolean;
	onAlignedChange?: (aligned: boolean) => void;
	menu: ReactNode;
	toolbar?: ReactNode;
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
				targetHeader={menu}
				toolbar={toolbar}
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
 * 편집 화면의 번역 틀: 언어 메뉴 줄과 원문 칸. 단일 언어 사이트와 새 글에서는 아무것도 더하지 않는다.
 * 새 글로 시작한 화면은 첫 저장 뒤에도 같은 틀을 이어, 머리 줄이 생겨도 본문 편집기가 새로 만들어지지 않는다.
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
	const { entry, isTranslation, jump } = translation;
	const [split] = useState(entry !== null);
	const hostRef = useRef<HTMLDivElement>(null);
	useRowAlign({
		containerRef: hostRef,
		active: split && isTranslation && jump.paneOpen && aligned,
		paneOpen: jump.paneOpen,
		status: translation.status,
		draftBlockIds: translation.draftBlockIds,
	});
	const menu = <EditorLocaleMenu translation={translation} />;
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
					menu={menu}
					toolbar={<TranslationJumps translation={translation} />}
				>
					{children}
				</SourceFrame>
			</div>
		);
	}
	return (
		<div className="flex min-h-0 flex-1 flex-col">
			{entry ? <div className="flex h-10 flex-none items-center border-line-soft border-b px-3">{menu}</div> : null}
			<div className="flex min-h-0 flex-1 flex-col">{children}</div>
		</div>
	);
}
