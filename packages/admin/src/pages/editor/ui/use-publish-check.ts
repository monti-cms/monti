import { useCallback, useMemo, useState } from "react";
import type { Doc } from "../../../data/types.ts";
import type { PublicationReview } from "../../../shared/api/publication-review.ts";
import { canonicalEqual } from "../../../shared/lib/canonical-equal.ts";
import { useSiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { collectBodyDiagnostics, type MarkDiagnostic } from "../model/body-diagnostics.ts";
import { markRegistry } from "../model/mark-registry.ts";
import { type BlockLinks, blockLinksOf, NO_LINKS } from "../model/translation-model.ts";
import type { useEditorController } from "./use-editor-controller.ts";
import type { EditorTranslation } from "./use-editor-translation.ts";

/** 확인한 때의 본문. */
interface Seen {
	body: Doc | undefined;
	/** 아직 읽지 못했으면 `null`이다. */
	blockLinks: BlockLinks | null;
}

/** 발행하기 전에 묻는 것. */
interface PublishQuestion {
	warnings: readonly MarkDiagnostic[];
	seen: Seen;
	publishedAt?: string;
	review: PublicationReview;
}

interface UsePublishCheckInput {
	ctrl: ReturnType<typeof useEditorController>;
	translation: EditorTranslation;
}

/**
 * 초안 본문의 진단과, 경고(`warnOnPublish`)가 남은 채 발행하려 할 때의 확인. 확인한 뒤 본문이나 이어진 블록이 바뀌었으면 그 확인을 쓰지 않고
 * 다시 살핀다.
 */
export function usePublishCheck({ ctrl, translation }: UsePublishCheckInput) {
	const { session, state } = ctrl;
	const { marks: definitions, editorMarks } = useSiteBlocks();
	const marks = useMemo(() => markRegistry(definitions, editorMarks), [definitions, editorMarks]);
	const [question, setQuestion] = useState<PublishQuestion | null>(null);
	const [isOpen, setOpen] = useState(false);
	const find = useCallback(
		({ body, blockLinks }: Seen): MarkDiagnostic[] =>
			body
				? collectBodyDiagnostics(marks, editorMarks, {
						doc: body,
						blockLinks: blockLinks ?? undefined,
						blockLinksLoaded: blockLinks !== null,
					})
				: [],
		[marks, editorMarks],
	);

	const body = state?.draft.body;
	const { blockLinks, isTranslation } = translation;
	const diagnostics = useMemo(() => find({ body, blockLinks }), [find, body, blockLinks]);

	/** 지금 초안. 화면이 다시 그려지기 전에도 맞다. */
	const now = (): Seen => {
		const status = translation.readStatus();
		return {
			body: session?.getState().draft.body,
			blockLinks: isTranslation ? (status ? blockLinksOf(status) : null) : NO_LINKS,
		};
	};

	/** `accepted`(확인하고 넘어간 본문)가 있으면 그때와 같은 본문은 다시 묻지 않는다. */
	const publish = (publishedAt?: string, accepted?: Seen, review = session?.reviewPublication()) => {
		if (!session || !review) return;
		let passed = accepted;
		const passes = () => {
			const seen = now();
			if (passed && canonicalEqual(passed, seen)) return true;
			const warnings = find(seen).filter(({ warnsOnPublish }) => warnsOnPublish);
			passed = seen;
			if (warnings.length === 0) return true;
			setQuestion({ warnings, seen, publishedAt, review });
			setOpen(true);
			return false;
		};
		void session?.publish(
			publishedAt,
			{
				prepare: () => translation.waitForStatus(),
				atTurn: passes,
			},
			review,
		);
	};

	return {
		diagnostics,
		/** 상단 막대의 발행 단추들. */
		publishProps: {
			onPublish: () => publish(),
			onRepublishNow: () => publish(new Date().toISOString()),
		},
		dialogProps: {
			open: isOpen,
			warnings: question?.warnings ?? [],
			onConfirm: () => {
				setOpen(false);
				if (question) publish(question.publishedAt, question.seen, question.review);
			},
			/** 발행하지 않고 첫 문제 블록으로 간다. */
			onBack: () => {
				setOpen(false);
				if (ctrl.isPublishedView) ctrl.showDraft();
				const target = question?.warnings.find((each) => each.target)?.target;
				if (target) translation.jump.goToDiagnostic(target);
			},
		},
	};
}
