import { Banner, Button, ConfirmDialog, Dialog, Field, Select } from "@monti-cms/ui";
import { useCallback, useRef, useState } from "react";
import { formatPromoteWarning } from "../model/warning.ts";
import { inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { useSchema } from "./queries.ts";

// 조각을 글 초안으로 만드는 일. 상세 창과 여러 조각 패널이 함께 쓴다.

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
	return {
		collections,
		locales,
		collection: picked.collection ?? collections[0]?.value ?? "",
		locale: picked.locale ?? locales[0]?.value ?? "",
		pick: (change: typeof picked) => setPicked((was) => ({ ...was, ...change })),
	};
}

type PromoteTarget = ReturnType<typeof usePromoteTarget>;

export function PromoteFields({ collections, locales, collection, locale, pick }: PromoteTarget) {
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

/** 초안을 만든다. 옮기지 못한 것이 없으면 바로 새 글로 가고, 있으면 `made`에 담아 먼저 알린다. */
export function usePromote() {
	const { api, m } = useInboxUi();
	const target = usePromoteTarget();
	const { collection, locale } = target;
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string>();
	const [made, setMade] = useState<Made>();
	const running = useRef(false);

	const promote = async (ids: readonly string[]) => {
		if (running.current) return;
		running.current = true;
		setPending(true);
		setError(undefined);
		try {
			const { entry, warnings } = await inboxOf(api).promote({ ids: [...ids], collection, locale });
			void api.invalidate("inbox", "entries");
			const path = `/c/${encodeURIComponent(collection)}/${encodeURIComponent(entry.id)}?locale=${encodeURIComponent(locale)}`;
			if (warnings.length === 0) api.navigate(path);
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
	const { api, m } = useInboxUi();
	const { made, close } = promotion;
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
				if (made) api.navigate(made.path);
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

/** 조각 하나로 만들 초안의 자리를 묻는 창. */
export function PromoteDialog({
	open,
	promotion,
	onClose,
	onPromote,
}: {
	open: boolean;
	promotion: Promotion;
	onClose: () => void;
	onPromote: () => void;
}) {
	const { m } = useInboxUi();
	return (
		<Dialog
			open={open}
			onOpenChange={onClose}
			title={m.promote}
			closeLabel={m.close}
			actions={
				<Button variant="primary" loading={promotion.pending} disabled={!promotion.ready} onClick={onPromote}>
					{m.make}
				</Button>
			}
		>
			<div className="flex flex-col gap-3">
				{promotion.error ? <Banner tone="error">{promotion.error}</Banner> : null}
				<PromoteFields {...promotion.target} />
			</div>
		</Dialog>
	);
}
