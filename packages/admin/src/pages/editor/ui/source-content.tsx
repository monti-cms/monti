import { Banner, Button, DocumentCanvas, SourceDiff } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { Block, Entry } from "../../../data/types.ts";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { diffWords } from "../../../shared/lib/text-diff.ts";
import { comparableText } from "../model/source-doc.ts";
import { BodyEditor, SourceBlockPreview } from "./body-editor.tsx";

/**
 * 두 글의 비교. 글이 같으면(서식 · 그림만 바뀜) 상자 없이 카드 판 위에 `이전 원문`(흐리게)과 `현재 원문`을 위아래로 보인다.
 * 두 원문은 본문과 같은 읽기 전용 렌더러(`BodyEditor readOnly`)로 그린다.
 */
export function SourceChange({ before, after }: { before: Block; after: Block }) {
	const m = useMessages();
	const [was, now] = [comparableText(before), comparableText(after)];
	if (was !== now) {
		return <SourceDiff parts={diffWords(was, now)} />;
	}
	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-col gap-1">
				<span className="font-semibold text-ink-soft text-type-caption">{m.editor.translation.before}</span>
				<div className="opacity-60">
					<SourceBlockPreview block={before} />
				</div>
			</div>
			<div className="flex flex-col gap-1">
				<span className="font-semibold text-ink-soft text-type-caption">{m.editor.translation.after}</span>
				<SourceBlockPreview block={after} />
			</div>
		</div>
	);
}

/** 원문 제목 바로 위의 원문 언어(`원문 · 한국어`). 번역 칸의 발행 상태 줄과 같은 높이에 서서 두 제목이 나란해진다. */
export function SourceLocaleMeta({ locale }: { locale: string }) {
	const { translation: t } = useMessages().editor;
	return <span className="min-w-0 truncate">{t.sourceLabel(localeName(locale, locale))}</span>;
}

/** 원문이나 확인 상태를 읽지 못했다는 안내와 `다시 시도`. 원문 칸과 상세 패널이 함께 쓴다. */
export function SourceLoadError({ onRetry }: { onRetry: () => void }) {
	const m = useMessages();
	return (
		<Banner tone="error">
			<div className="flex items-center justify-between gap-3">
				<span>{m.editor.translation.loadErrorTitle}</span>
				<Button variant="secondary" size="sm" onClick={onRetry}>
					{m.list.retry}
				</Button>
			</div>
		</Banner>
	);
}

/**
 * 확인 상태 없이 읽기만 하는 원문: 아직 번역하지 않은 언어와, 상태를 읽지 못했을 때. 번역 편집기와 같은 도화지 · 본문 렌더러로
 * 원문 전체(목록 · 인용 · 각주 · 맞춤 블록)를 그대로 그린다. `banner`는 제목 위의 알림(`다시 시도`)이다.
 */
export function PlainSource({ banner, title, source }: { banner?: ReactNode; title: string; source: Entry }) {
	return (
		<DocumentCanvas
			banner={banner}
			meta={<SourceLocaleMeta locale={source.source_locale} />}
			title={<h1 className="m-0 break-keep text-ink text-type-prose-h1">{title}</h1>}
		>
			{source.body ? <BodyEditor doc={source.body} readOnly /> : null}
		</DocumentCanvas>
	);
}
