import { ConfirmDialog, DetailItem, DetailList } from "@monti-cms/ui";
import { useState } from "react";
import type { ApiKey, KeyServiceInfo } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { maskKeyLast4 } from "../model/tools-model.ts";
import { CodeName } from "./key-row.tsx";

export interface KeyDeleteDialogProps {
	/** 지울 키. `null`이면 닫혀 있다. */
	target: ApiKey | null;
	services: readonly KeyServiceInfo[];
	pending: boolean;
	onClose: () => void;
	onConfirm: () => void;
}

/** API 키 삭제 확인 창. 어느 키인지 끝까지 확인할 수 있게 이름 · 서비스 · API 주소 · 끝 네 자리를 본문에 줄이지 않고 적는다. */
export function KeyDeleteDialog({ target, services, pending, onClose, onConfirm }: KeyDeleteDialogProps) {
	const m = useMessages();
	// 닫히는 동안에도 마지막 키를 그대로 보인다.
	const [item, setItem] = useState(target);
	if (target !== null && target !== item) setItem(target);
	const label = services.find((info) => info.service === item?.service)?.label;
	return (
		<ConfirmDialog
			open={target !== null}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title={m.keys.removeTitle}
			description={m.keys.removeNote}
			confirmLabel={m.keys.remove}
			cancelLabel={m.cancel}
			danger
			pending={pending}
			onConfirm={onConfirm}
		>
			{item === null ? null : (
				<DetailList>
					<DetailItem label={m.keys.form.name}>{item.name}</DetailItem>
					<DetailItem label={m.keys.service}>
						<span className="flex flex-wrap items-baseline gap-x-2">
							{label === undefined ? null : <span className="wrap-anywhere min-w-0">{label}</span>}
							<CodeName>{item.service}</CodeName>
						</span>
					</DetailItem>
					{item.base_url === null ? null : (
						<DetailItem label={m.keys.form.baseUrl} mono>
							{item.base_url}
						</DetailItem>
					)}
					<DetailItem label={m.keys.form.secret} mono>
						{maskKeyLast4(item.last4)}
					</DetailItem>
				</DetailList>
			)}
		</ConfirmDialog>
	);
}
