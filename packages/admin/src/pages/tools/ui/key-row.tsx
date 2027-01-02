import { Button, ContextMenu, Divider, Icon, Menu, MenuItem, MenuSeparator } from "@monti-cms/ui";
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
	/** 이름 곁에 흐리게 적는 공급자 이름이나 API 주소의 호스트. */
	provider: string;
	/** 키의 서비스를 등록한 플러그인이 없다. `연결 확인`을 뺀다. */
	orphan?: boolean;
	/** 목록의 첫 줄. 나머지 줄은 위에 가는 선이 선다. */
	first: boolean;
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
function KeyMenuItems({ item, orphan, pending, actions }: Omit<KeyRowProps, "provider" | "first">) {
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

/** 저장된 키 한 줄: 이름과 공급자, 가린 끝 네 자리, 등록일, `…` 메뉴. */
export function KeyRow(props: KeyRowProps) {
	const { item, provider, first } = props;
	const m = useMessages();
	return (
		<ContextMenu
			trigger={
				<li data-slot="api-key-row" className="flex flex-col">
					{first ? null : <Divider />}
					<div className={`flex items-center gap-3 ${first ? "pb-2.5" : "py-2.5"}`}>
						<span className="flex min-w-0 flex-1 items-center gap-2">
							<Icon icon={KeyRound} size="sm" soft />
							<span className="inline-flex min-w-0 flex-wrap items-baseline gap-x-2">
								<span className="min-w-0 truncate text-ink text-type-control">{item.name}</span>
								<CodeName>{provider}</CodeName>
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
					</div>
				</li>
			}
		>
			<KeyMenuItems {...props} />
		</ContextMenu>
	);
}
