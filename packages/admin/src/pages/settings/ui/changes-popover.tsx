import { Button, Icon, Popover, PopupList, PopupListItem, PopupListSeparator } from "@monti-cms/ui";
import { ChevronDown } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { SettingsChange, SettingsChangeKind } from "../model/settings-changes.ts";
import { LocaleName, TargetPath } from "./locale-name.tsx";
import type { SettingsWork } from "./use-settings-work.ts";

/** 삭제와 본문 끄기는 빨강, 나머지는 흐린 글자다. */
const TONE: Partial<Record<SettingsChangeKind, "danger">> = {
	localeRemoved: "danger",
	collectionBodyOff: "danger",
	collectionRemoved: "danger",
	fieldRemoved: "danger",
	branchRemoved: "danger",
};

/** 화면 머리의 `변경 N건`. 누르면 일반 변경과 삭제를 나누어 펼쳐 보이고, 하나를 고르면 그 자리로 옮긴다. */
export function ChangesPopover({ work: { changes, pending, goToChange } }: { work: SettingsWork }) {
	const m = useMessages().settings;
	const [open, setOpen] = useState(false);
	const nameOf = ({ kind, path }: SettingsChange): ReactNode => {
		if (kind === "siteName") return m.site.name;
		if (kind === "localeReordered") return m.languages.title;
		if (kind === "collectionsReordered") return m.collections.nav;
		return kind === "localeSource" || kind === "localeAdded" || kind === "localeRemoved" ? (
			<LocaleName code={path[0] ?? ""} />
		) : (
			<TargetPath path={path} />
		);
	};
	const regular = changes.filter((change) => TONE[change.kind] !== "danger");
	const destructive = changes.filter((change) => TONE[change.kind] === "danger");
	const renderItem = (change: SettingsChange) => (
		<PopupListItem
			key={change.id}
			label={nameOf(change)}
			wrap
			tag={m.changes.kinds[change.kind]}
			tone={TONE[change.kind]}
			onClick={() => {
				setOpen(false);
				goToChange(change.target);
			}}
		/>
	);
	return (
		<Popover
			open={open && !pending}
			onOpenChange={setOpen}
			label={m.changes.label}
			align="end"
			size="list"
			initialFocus="popup"
			trigger={
				<Button variant="quiet" disabled={pending}>
					<span className="tabular-nums">{m.changes.count(changes.length)}</span>
					<Icon icon={ChevronDown} size="sm" soft />
				</Button>
			}
		>
			<PopupList label={m.changes.label}>
				{regular.map(renderItem)}
				{regular.length > 0 && destructive.length > 0 ? <PopupListSeparator /> : null}
				{destructive.map(renderItem)}
			</PopupList>
		</Popover>
	);
}
