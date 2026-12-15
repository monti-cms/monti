import { Button, Icon, Input } from "@monti-cms/ui";
import { CornerDownLeft } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { normalizeLinkInput } from "../model/link-input.ts";

export interface LinkFormProps {
	/** 지금 걸린 주소. 새로 거는 링크면 비운다. */
	initial: string;
	/** 저장할 모양으로 다듬은 주소를 받는다. 쓸 수 없는 주소는 여기서 막는다. */
	onApply: (href: string) => void;
}

/** 링크 주소 한 줄. 서식 막대의 팝오버와 링크 카드의 수정이 함께 쓴다. */
export function LinkForm({ initial, onApply }: LinkFormProps) {
	const m = useMessages().editor;
	const [typed, setTyped] = useState(initial);
	const [invalid, setInvalid] = useState(false);
	const submit = (event: FormEvent) => {
		event.preventDefault();
		const href = normalizeLinkInput(typed);
		if (href === null) setInvalid(true);
		else onApply(href);
	};
	return (
		<form onSubmit={submit} className="flex flex-col gap-1">
			<div className="flex items-center gap-1">
				<div className="w-56">
					<Input
						size="sm"
						autoFocus
						value={typed}
						placeholder={m.toolbar.linkPlaceholder}
						aria-label={m.toolbar.link}
						aria-invalid={invalid || undefined}
						onChange={(event) => {
							setTyped(event.target.value);
							setInvalid(false);
						}}
					/>
				</div>
				<Button type="submit" variant="primary" size="sm" iconOnly aria-label={m.toolbar.linkApply}>
					<Icon icon={CornerDownLeft} size="sm" />
				</Button>
			</div>
			{invalid ? (
				<p role="alert" className="m-0 text-danger text-type-caption">
					{m.validationLinkInvalid}
				</p>
			) : null}
		</form>
	);
}
