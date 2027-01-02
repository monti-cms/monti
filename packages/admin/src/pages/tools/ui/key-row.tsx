import { Button, ContextMenu, Icon, Menu, MenuItem, MenuSeparator } from "@monti-cms/ui";
import { Ellipsis, KeyRound } from "lucide-react";
import type { ApiKey } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { maskKeyLast4 } from "../model/tools-model.ts";

export interface KeyActions {
	onCheck: (item: ApiKey) => void;
	onEdit: (item: ApiKey) => void;
	onDelete: (item: ApiKey) => void;
}

export interface KeyRowProps {
	item: ApiKey;
	/** 키의 서비스를 등록한 플러그인이 없다. 이름 옆에 서비스를 적고 `연결 확인`을 뺀다. */
	orphan?: boolean;
	pending: boolean;
	actions: KeyActions;
}

/** 서비스 식별자처럼 코드에 적는 이름의 흐린 고정폭 글자. 끝만 다른 이름을 가려볼 수 있게 줄이지 않고 줄을 바꾼다. */
export function CodeName({ children }: { children: string }) {
	return (
		<span className="wrap-anywhere min-w-0 font-mono font-normal text-ink-soft text-type-caption">{children}</span>
	);
}

/** 줄 우클릭과 `…` 메뉴가 함께 쓰는 항목. */
function KeyMenuItems({ item, orphan, pending, actions }: KeyRowProps) {
	const m = useMessages().keys;
	return (
		<>
			{orphan ? null : (
				<MenuItem disabled={pending} onClick={() => actions.onCheck(item)}>
					{m.check}
				</MenuItem>
			)}
			<MenuItem disabled={pending} onClick={() => actions.onEdit(item)}>
				{m.edit}
			</MenuItem>
			<MenuSeparator />
			<MenuItem danger disabled={pending} onClick={() => actions.onDelete(item)}>
				{m.remove}
			</MenuItem>
		</>
	);
}

/** 저장된 키 한 줄: 이름, 가린 끝 네 자리, 등록일, `…` 메뉴. */
export function KeyRow(props: KeyRowProps) {
	const { item, orphan } = props;
	const m = useMessages();
	return (
		<ContextMenu
			trigger={
				<li data-slot="api-key-row" className="flex min-h-8 items-center gap-3">
					<span className="flex min-w-0 flex-1 items-center gap-2">
						<Icon icon={KeyRound} size="sm" soft />
						<span className="inline-flex min-w-0 flex-wrap items-baseline gap-x-2">
							<span className="min-w-0 truncate text-ink text-type-control">{item.name}</span>
							{orphan ? <CodeName>{item.service}</CodeName> : null}
						</span>
					</span>
					<span className="shrink-0 font-mono text-ink-soft text-type-caption tabular-nums">
						{maskKeyLast4(item.last4)}
					</span>
					<span className="w-14 shrink-0 text-end text-ink-soft text-type-caption tabular-nums">
						{m.format.date(item.created_at)}
					</span>
					<Menu
						align="end"
						trigger={
							<Button variant="quiet" size="xs" iconOnly aria-label={m.keys.more(item.name)}>
								<Icon icon={Ellipsis} size="sm" />
							</Button>
						}
					>
						<KeyMenuItems {...props} />
					</Menu>
				</li>
			}
		>
			<KeyMenuItems {...props} />
		</ContextMenu>
	);
}
