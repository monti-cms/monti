import { Button, Icon, ModeBar, SourceSplit, ToggleButton, Tooltip } from "@monti-cms/ui";
import { Languages, Link2, Rows2, X } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { ModeDockProvider } from "./mode-dock.tsx";
import { SourcePane } from "./source-pane.tsx";
import type { EditorTranslation } from "./use-editor-translation.ts";
import { useRowAlign } from "./use-row-align.ts";
import { useSplitRatio } from "./use-split-ratio.ts";

/**
 * 원문 칸을 여닫는 두 단추(상단 막대의 열기, 원문 머리의 닫기)에 줄 것. 여닫으면 누른 단추가 사라지므로 초점을 맞은편 단추로 옮긴다.
 * 두 단추는 눌러도 본문의 커서 블록 표시를 지운다고 보지 않는다(`data-keep-cursor`).
 */
export function useSourcePane(sourceLocale: string, setOpen: (open: boolean) => void) {
	const openRef = useRef<HTMLButtonElement>(null);
	const closeRef = useRef<HTMLButtonElement>(null);
	const change = (open: boolean) => {
		flushSync(() => setOpen(open));
		(open ? closeRef : openRef).current?.focus();
	};
	return {
		openProps: { sourceLocale, ref: openRef, onClick: () => change(true) },
		closeProps: { sourceLocale, closeRef, onClose: () => change(false) },
	};
}

type SourcePaneControls = ReturnType<typeof useSourcePane>;

/** 닫힌 원문 칸을 여는 상단 막대 단추. */
export function SourceOpenButton({ sourceLocale, ref, onClick }: SourcePaneControls["openProps"]) {
	const { translation: t } = useMessages().editor;
	const label = t.sourceLabel(localeName(sourceLocale, sourceLocale));
	return (
		<Tooltip label={label}>
			<Button ref={ref} variant="quiet" size="md" iconOnly aria-label={label} data-keep-cursor="" onClick={onClick}>
				<Icon icon={Languages} />
			</Button>
		</Tooltip>
	);
}

interface RowAlign {
	aligned: boolean;
	onAlignedChange: (aligned: boolean) => void;
}

function AlignToggle({ aligned, onAlignedChange }: RowAlign) {
	const { translation: t } = useMessages().editor;
	return (
		<Tooltip label={t.split.align}>
			<ToggleButton
				size="sm"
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

/** 원문 칸 우상단 모서리에 뜨는 원문 머리: 원문 언어 · `행 맞춤`(맞출 번역 본문이 있을 때) · 닫기. */
export function SourceHeader({
	sourceLocale,
	closeRef,
	onClose,
	align,
}: SourcePaneControls["closeProps"] & { align?: RowAlign }) {
	const { translation: t } = useMessages().editor;
	return (
		<>
			<span className="min-w-0 truncate">{t.sourceLabel(localeName(sourceLocale, sourceLocale))}</span>
			<span className="flex flex-none items-center gap-1">
				{align ? <AlignToggle {...align} /> : null}
				<Tooltip label={t.closeSource}>
					<Button
						ref={closeRef}
						variant="quiet"
						size="sm"
						iconOnly
						aria-label={t.closeSource}
						data-keep-cursor=""
						onClick={onClose}
					>
						<Icon icon={X} />
					</Button>
				</Tooltip>
			</span>
		</>
	);
}

/** 원문 칸과 그 안의 것들을 잇는 분할 틀. 미번역 화면과 번역 편집 화면이 함께 쓴다. */
export function SourceFrame({
	source,
	header,
	open,
	aligned,
	floatingBar,
	children,
}: {
	source: ReactNode;
	/** 원문 머리(`SourceHeader`). */
	header?: ReactNode;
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
				sourceHeader={header}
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
 * 편집 화면의 번역 틀: 원문 언어 글은 판을 나누지 않아 세로 공간을 다 쓰고, 번역 언어일 때만 원문 칸을 연다. 클릭 연결과 본문에서 고르기를 기다리는 안내 막대는 판 아래에 뜬다.
 * `행 맞춤` · 닫기는 원문 칸 모서리의 원문 머리에, 닫힌 칸을 여는 단추는 상단 막대에, 언어 메뉴 · `확인할 일`은 하단 상태 줄에 선다. 막대는 글쇠를 받지 않는다. `Esc`는 `useEditorTranslation`이 받는다.
 */
export function TranslationFrame({
	translation,
	aligned,
	header,
	children,
}: {
	translation: EditorTranslation;
	aligned: boolean;
	header?: ReactNode;
	children: ReactNode;
}) {
	const m = useMessages().editor.translation.block;
	const { isTranslation, jump, linkingSourceId, cancelLinking } = translation;
	const hostRef = useRef<HTMLDivElement>(null);
	useRowAlign({
		containerRef: hostRef,
		active: isTranslation && jump.paneOpen && aligned,
		paneOpen: jump.paneOpen,
		status: translation.status,
		draftBlockIds: translation.draftBlockIds,
		pendingPairs: translation.pendingPairs,
	});
	/** 본문이 띄운 막대. 번역 블록을 잇는 중에는 본문이 막대를 띄우지 않는다. */
	const [bodyBar, setBodyBar] = useState<ReactNode>(null);
	const floatingBar =
		linkingSourceId !== null ? (
			<ModeBar icon={Link2} shortcut="Esc" cancelLabel={m.linkCancel} onCancel={cancelLinking}>
				{m.linkBanner}
			</ModeBar>
		) : (
			(bodyBar ?? undefined)
		);
	return (
		<div ref={hostRef} className="flex min-h-0 flex-1 flex-col">
			<SourceFrame
				source={isTranslation ? <SourcePane translation={translation} /> : undefined}
				header={header}
				open={jump.paneOpen}
				aligned={aligned}
				floatingBar={floatingBar}
			>
				<ModeDockProvider value={setBodyBar}>{children}</ModeDockProvider>
			</SourceFrame>
		</div>
	);
}
