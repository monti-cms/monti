import { Banner, Button, Checkbox, ConfirmDialog, Dialog, Field, Select } from "@monti-cms/ui";
import { useEffect, useRef, useState } from "react";
import { REFERENCES_KEY } from "../model/context.ts";
import { formatPromoteWarning } from "../model/warning.ts";
import { inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { useSchema } from "./queries.ts";

const EMPTY_BODY = { blocks: [] };

// 조각을 참고 자료로 연결한 새 글 초안을 만든다. 초안 바구니가 쓴다.

/** 언어 코드를 그 언어의 고유 이름으로 바꾼다(`"ko"` → `"한국어"`, `"en"` → `"English"`). */
function localeLabel(code: string): string {
	try {
		return new Intl.DisplayNames([code], { type: "language" }).of(code) ?? code;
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
	const locales = (schema?.locales ?? []).map((value) => ({ value, label: localeLabel(value) }));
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

/** 초안을 만들고 새 글 편집기로 이동하며 우하단 `자료` 패널을 자동으로 연다. 옮기지 못한 것이 있으면 그것을 읽은 뒤에 `onDone`을 부른다. */
export function usePromote(onDone: () => void) {
	const { api, m } = useInboxUi();
	const target = usePromoteTarget();
	const { collection, locale, hasBody } = target;
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string>();
	const [made, setMade] = useState<Made>();
	const running = useRef(false);

	/** 만들기를 마친다. `path`를 주면 그 초안을 연다. */
	const finish = (path?: string) => {
		setMade(undefined);
		onDone();
		if (path === undefined) return;
		api.openStatusBar(REFERENCES_KEY);
		api.navigate(path);
	};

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
			if (warnings.length === 0) finish(path);
			else setMade({ path, warnings: warnings.map((warning) => formatPromoteWarning(warning, api.language)) });
		} catch {
			setError(m.promoteError);
		} finally {
			running.current = false;
			setPending(false);
		}
	};
	return {
		target,
		ready: collection !== "" && locale !== "",
		pending,
		error,
		made,
		promote,
		finish,
		/** 앞서 실패한 까닭을 지운다. */
		reset: () => setError(undefined),
	};
}

type Promotion = ReturnType<typeof usePromote>;

/** 초안은 만들었지만 옮기지 못한 것이 있을 때. 읽고 나서 새 글로 간다. */
export function PromoteWarnings({ promotion: { made, finish } }: { promotion: Promotion }) {
	const { m } = useInboxUi();
	return (
		<ConfirmDialog
			open={made !== undefined}
			onOpenChange={() => finish()}
			title={m.promoted}
			confirmLabel={m.openDraft}
			cancelLabel={m.close}
			onConfirm={() => finish(made?.path)}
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
	/** 단건 승격이고 조각에 링크 말고 적은 글이나 그림이 있을 때 본문 복사 시작 옵션을 보인다. */
	showIncludeBody?: boolean;
	onClose: () => void;
	onPromote: (includeBody: boolean) => void;
}) {
	const { m } = useInboxUi();
	const [includeBody, setIncludeBody] = useState(false);
	useEffect(() => {
		if (!open) setIncludeBody(false);
	}, [open]);
	const canIncludeBody = showIncludeBody && promotion.target.hasBody;
	return (
		<Dialog
			open={open}
			onOpenChange={() => {
				if (!promotion.pending) onClose();
			}}
			title={m.promote}
			description={canIncludeBody && includeBody ? m.promoteHintWithBody : m.promoteHint(count)}
			closeLabel={m.close}
			actions={
				<Button
					variant="primary"
					loading={promotion.pending}
					disabled={!promotion.ready}
					onClick={() => onPromote(canIncludeBody && includeBody)}
				>
					{m.make}
				</Button>
			}
		>
			<div className="flex flex-col gap-4">
				{promotion.error ? <Banner tone="error">{promotion.error}</Banner> : null}
				<PromoteFields {...promotion.target} />
				{canIncludeBody ? (
					<Checkbox label={m.includeBody} checked={includeBody} onCheckedChange={setIncludeBody} />
				) : null}
			</div>
		</Dialog>
	);
}
