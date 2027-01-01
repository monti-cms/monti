import { Banner, Button, ConfirmDialog, Dialog, Field, Select } from "@monti-cms/ui";
import { useCallback, useRef, useState } from "react";
import { formatPromoteWarning } from "../model/warning.ts";
import { inboxOf } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { PickList } from "./pick-list.tsx";
import { useSchema } from "./queries.ts";
import type { PickedItems } from "./use-picks.ts";

/** 서버가 한 번에 승격하는 조각의 최대 개수. */
const MAX_PROMOTE = 50;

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

/** 조각 하나 또는 여러 조각을 초안으로 만들 자리와 합칠 순서를 정하는 창. */
export function PromoteDialog({
	open,
	promotion,
	picks,
	onClose,
	onPromote,
}: {
	open: boolean;
	promotion: Promotion;
	/** 여러 조각을 합칠 때만 전달해 순서 바꾸기 목록을 보인다. */
	picks?: PickedItems;
	onClose: () => void;
	onPromote: () => void;
}) {
	const { m } = useInboxUi();
	const overLimit = picks !== undefined && picks.ids.length > MAX_PROMOTE;
	return (
		<Dialog
			open={open}
			onOpenChange={() => {
				if (!promotion.pending) onClose();
			}}
			title={m.promote}
			closeLabel={m.close}
			actions={
				<Button
					variant="primary"
					loading={promotion.pending}
					disabled={!promotion.ready || overLimit}
					onClick={onPromote}
				>
					{m.make}
				</Button>
			}
		>
			<div className="flex flex-col gap-4">
				{promotion.error ? <Banner tone="error">{promotion.error}</Banner> : null}
				{overLimit ? <Banner tone="info">{m.promoteLimit}</Banner> : null}
				<PromoteFields {...promotion.target} />
				{picks && picks.items.length > 1 ? (
					<div className="flex flex-col gap-1.5">
						<span className="font-medium text-ink-soft text-type-label">{m.mergeOrder}</span>
						{/* 목록이 길어도 위의 오류 배너와 컬렉션·언어 선택이 화면 밖으로 밀리지 않게 이 영역만 스크롤한다. */}
						<div className="max-h-52 overflow-y-auto">
							<PickList picks={picks} />
						</div>
					</div>
				) : null}
			</div>
		</Dialog>
	);
}
