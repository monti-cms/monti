import { Button, Icon, Popover, PopupList, PopupListItem } from "@monti-cms/ui";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { usePref } from "../../../shared/settings/prefs.ts";
import { localeLabel } from "../model/language-options.ts";
import type { SettingsChange, SettingsChangeKind } from "../model/settings-changes.ts";
import type { SettingsWork } from "./use-settings-work.ts";

/** 지우는 것은 빨강, 크게 달라지는 것은 변경 색. 나머지는 흐린 색이다. */
const TONE: Partial<Record<SettingsChangeKind, "warning" | "danger">> = {
	localeSource: "warning",
	localeRemoved: "warning",
	collectionBodyOff: "danger",
	collectionRemoved: "danger",
	fieldRemoved: "danger",
	branchRemoved: "danger",
};

/** 화면 머리의 `변경 N건`. 누르면 저장하지 않은 변경이 펼쳐지고, 하나를 고르면 그 자리로 옮긴다. */
export function ChangesPopover({ work: { changes, pending, goToChange } }: { work: SettingsWork }) {
	const m = useMessages().settings;
	const [uiLocale] = usePref("language");
	const [open, setOpen] = useState(false);
	const nameOf = ({ kind, label }: SettingsChange): string => {
		if (kind === "siteName") return m.site.name;
		if (kind === "localeReordered") return m.languages.title;
		if (kind === "collectionsReordered") return m.collections.nav;
		return kind === "localeSource" || kind === "localeAdded" || kind === "localeRemoved"
			? localeLabel(label, uiLocale)
			: label;
	};
	return (
		<Popover
			open={open && !pending}
			onOpenChange={setOpen}
			label={m.changes.label}
			align="end"
			size="md"
			initialFocus="popup"
			trigger={
				<Button variant="quiet" disabled={pending}>
					<span className="tabular-nums">{m.changes.count(changes.length)}</span>
					<Icon icon={ChevronDown} size="sm" soft />
				</Button>
			}
		>
			<PopupList label={m.changes.label}>
				{changes.map((change) => (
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
				))}
			</PopupList>
		</Popover>
	);
}
