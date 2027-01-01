import { Banner, Button, Checkbox, ConfirmDialog, Dialog, Field, Select } from "@monti-cms/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatPromoteWarning } from "../model/warning.ts";
import { inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { useSchema } from "./queries.ts";

/** 서버가 한 번에 승격하는 조각의 최대 개수. */
const MAX_PROMOTE = 50;
const EMPTY_BODY = { blocks: [] };
const REFERENCES_KEY = "inbox:references";

// 조각을 참고 자료로 연결한 새 글 초안을 만든다. 상세 창과 일괄 막대가 함께 쓴다.

/** 언어 코드를 사람이 읽기 쉬운 이름으로 바꾼다(`"ko"` → `"한국어 (ko)"`). */
function localeLabel(code: string, language: string): string {
	try {
		const name = new Intl.DisplayNames([language], { type: "language" }).of(code);
		return name && name !== code ? `${name} (${code})` : code;
	} catch {
		return code;
	}
}

/** 초안을 만들 컬렉션과 언어. 처음에는 스키마의 첫 번째 것들이다. */
function usePromoteTarget() {
	const { api } = useInboxUi();
	const schema = useSchema(api);
	const [picked, setPicked] = useState<{ collection?: string; locale?: string }>({});
	const collections = Object.entries(schema?.collections ?? {}).map(([value, { label }]) => ({
		value,
		label: label ?? value,
	}));
	const locales = (schema?.locales ?? []).map((value) => ({ value, label: localeLabel(value, api.language) }));
	const collection = picked.collection ?? collections[0]?.value ?? "";
	const hasBody = schema?.collections[collection]?.body === true;
	return {
		collections,
		locales,
		collection,
		hasBody,
		locale: picked.locale ?? locales[0]?.value ?? "",
		pick: (change: typeof picked) => setPicked((was) => ({ ...was, ...change })),
	};
}

type PromoteTarget = ReturnType<typeof usePromoteTarget>;

function PromoteFields({ collections, locales, collection, locale, pick }: PromoteTarget) {
	const { m } = useInboxUi();
	return (
		<div className="flex flex-col gap-3">
			<Field label={m.collection}>
				<Select
					aria-label={m.collection}
					options={collections}
					value={collection}
					onValueChange={(next) => pick({ collection: next })}
				/>
			</Field>
			<Field label={m.language}>
				<Select
					aria-label={m.language}
					options={locales}
					value={locale}
					onValueChange={(next) => pick({ locale: next })}
				/>
			</Field>
		</div>
	);
}

interface Made {
	path: string;
	warnings: string[];
}

/** 초안을 만들고 새 글 편집기로 이동하며 우하단 `자료` 패널을 자동으로 연다. */
export function usePromote() {
	const { api, m } = useInboxUi();
	const target = usePromoteTarget();
	const { collection, locale, hasBody } = target;
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string>();
	const [made, setMade] = useState<Made>();
	const running = useRef(false);

	const openDraft = useCallback(
		(path: string) => {
			api.openStatusBar(REFERENCES_KEY);
			api.navigate(path);
		},
		[api],
	);

	const promote = async (ids: readonly string[], options?: { includeBody?: boolean }) => {
		if (running.current) return;
		running.current = true;
		setPending(true);
		setError(undefined);
		try {
			const { entry, warnings } = await inboxOf(api).promote({
				ids: [...ids],
				collection,
				locale,
				...(hasBody && !options?.includeBody ? { body: EMPTY_BODY } : {}),
			});
			void api.invalidate("inbox", "entries");
			const path = `/c/${encodeURIComponent(collection)}/${encodeURIComponent(entry.id)}?locale=${encodeURIComponent(locale)}`;
			if (warnings.length === 0) openDraft(path);
			else setMade({ path, warnings: warnings.map((warning) => formatPromoteWarning(warning, api.language)) });
		} catch {
			setError(m.promoteError);
		} finally {
			running.current = false;
			setPending(false);
		}
	};
	const close = useCallback(() => setMade(undefined), []);
	const reset = useCallback(() => setError(undefined), []);
	return {
		target,
		ready: collection !== "" && locale !== "",
		pending,
		error,
		made,
		promote,
		openDraft,
		close,
		reset,
	};
}

export type Promotion = ReturnType<typeof usePromote>;

/** 초안은 만들었지만 옮기지 못한 것이 있을 때. 읽고 나서 새 글로 간다. */
export function PromoteWarnings({
	promotion,
	onClose,
}: {
	promotion: Promotion;
	onClose?: (options?: { navigated?: boolean }) => void;
}) {
	const { m } = useInboxUi();
	const { made, close, openDraft } = promotion;
	const finish = (navigated = false) => {
		close();
		onClose?.({ navigated });
	};
	return (
		<ConfirmDialog
			open={made !== undefined}
			onOpenChange={() => finish(false)}
			title={m.promoted}
			confirmLabel={m.openDraft}
			cancelLabel={m.close}
			onConfirm={() => {
				if (made) openDraft(made.path);
				finish(made !== undefined);
			}}
		>
			<ul className="m-0 flex list-none flex-col gap-1 p-0 text-type-menu">
				{[...new Set(made?.warnings)].map((warning) => (
					<li key={warning}>{warning}</li>
				))}
			</ul>
		</ConfirmDialog>
	);
}

/** 새 글 초안을 만들 컬렉션과 언어를 고르는 창. */
export function PromoteDialog({
	open,
	promotion,
	count,
	showIncludeBody = false,
	onClose,
	onPromote,
}: {
	open: boolean;
	promotion: Promotion;
	/** 연결할 조각 수. */
	count: number;
	/** 단건 승격이고 조각에 본문/링크가 있을 때 본문 복사 시작 옵션을 보인다. */
	showIncludeBody?: boolean;
	onClose: () => void;
	onPromote: (includeBody: boolean) => void;
}) {
	const { m } = useInboxUi();
	const [includeBody, setIncludeBody] = useState(false);
	useEffect(() => {
		if (!open) setIncludeBody(false);
	}, [open]);
	const overLimit = count > MAX_PROMOTE;
	const canIncludeBody = showIncludeBody && promotion.target.hasBody;
	return (
		<Dialog
			open={open}
			onOpenChange={() => {
				if (!promotion.pending) onClose();
			}}
			title={m.promote}
			description={m.promoteHint(count)}
			closeLabel={m.close}
			actions={
				<Button
					variant="primary"
					loading={promotion.pending}
					disabled={!promotion.ready || overLimit}
					onClick={() => onPromote(canIncludeBody && includeBody)}
				>
					{m.make}
				</Button>
			}
		>
			<div className="flex flex-col gap-4">
				{promotion.error ? <Banner tone="error">{promotion.error}</Banner> : null}
				{overLimit ? <Banner tone="info">{m.promoteLimit}</Banner> : null}
				<PromoteFields {...promotion.target} />
				{canIncludeBody ? (
					<Checkbox label={m.includeBody} checked={includeBody} onCheckedChange={setIncludeBody} />
				) : null}
			</div>
		</Dialog>
	);
}
