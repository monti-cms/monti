import { Button, ConfirmDialog, Divider, ImpactItem, ImpactList } from "@monti-cms/ui";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { usePref } from "../../../shared/settings/prefs.ts";
import { localeLabel } from "../model/language-options.ts";
import type { ImpactKind } from "../model/settings-save.ts";
import { ChangesPopover } from "./changes-popover.tsx";
import type { SettingsWork } from "./use-settings-work.ts";

// 화면 머리의 저장 버튼들, 저장하기 전에 묻는 창, 새로 만드는 폼의 버튼들.

/** 통합 초안의 `변경 N건` · `되돌리기` · `저장`. 탭을 옮기거나 설정을 읽는 동안에도 그대로 서고, 개발 서버가 아니면 눌리지 않는다. */
export function SaveActions({ work }: { work: SettingsWork }) {
	const m = useMessages();
	const { isDev, isDirty, pending, creating, revert, save } = work;
	const isLocked = !isDev || pending;
	return (
		<>
			{isDirty ? (
				<>
					<ChangesPopover work={work} />
					<Divider orientation="vertical" />
				</>
			) : null}
			<Button variant="quiet" disabled={!isDirty || isLocked} onClick={revert}>
				{m.settings.revert}
			</Button>
			<Button variant="primary" disabled={(!isDirty && creating === null) || isLocked} onClick={save}>
				{m.settings.save}
			</Button>
		</>
	);
}

const IMPACT_TONE: Record<ImpactKind, "neutral" | "danger"> = {
	source: "neutral",
	locale: "neutral",
	collection: "danger",
	body: "danger",
	field: "danger",
	branch: "danger",
};

/** 저장하면 지워지거나 크게 달라지는 것을 한 번에 모아 묻는 창. */
export function SaveConfirm({ work: { isAsking, asking, answer } }: { work: SettingsWork }) {
	const m = useMessages();
	const [uiLocale] = usePref("language");
	const { title, impacts } = m.settings.confirm;
	const hasDanger = asking.some(({ kind }) => IMPACT_TONE[kind] === "danger");
	return (
		<ConfirmDialog
			open={isAsking}
			onOpenChange={(open) => {
				if (!open) answer(false);
			}}
			title={title}
			confirmLabel={m.settings.save}
			cancelLabel={m.cancel}
			danger={hasDanger}
			onConfirm={() => answer(true)}
		>
			<ImpactList>
				{asking.map(({ kind, name, label, fields }) => (
					<ImpactItem
						key={name}
						name={kind === "source" || kind === "locale" ? localeLabel(label, uiLocale) : label}
						tag={impacts[kind].action}
						tone={IMPACT_TONE[kind]}
					>
						{impacts[kind].note(fields.length)}
					</ImpactItem>
				))}
			</ImpactList>
		</ConfirmDialog>
	);
}

/** 새로 만드는 폼의 `취소`와 만들기 버튼. 만들기 버튼은 `form`으로 폼과 잇는다. */
export function CreateActions({
	form,
	submit,
	dirty,
	pending,
	onCancel,
}: {
	form: string;
	submit: string;
	dirty: boolean;
	pending: boolean;
	onCancel: () => void;
}) {
	const m = useMessages();
	return (
		<div className="flex justify-end gap-2">
			<Button variant="quiet" size="sm" disabled={pending} onClick={onCancel}>
				{m.cancel}
			</Button>
			<Button type="submit" form={form} variant="primary" size="sm" disabled={!dirty || pending}>
				{submit}
			</Button>
		</div>
	);
}
