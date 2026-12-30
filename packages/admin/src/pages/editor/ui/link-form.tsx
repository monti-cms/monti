import { useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { normalizeLinkInput } from "../model/link-input.ts";
import { LineForm } from "./line-form.tsx";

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
	return (
		<LineForm
			label={m.toolbar.link}
			placeholder={m.toolbar.linkPlaceholder}
			value={typed}
			error={invalid ? m.validationLinkInvalid : null}
			submitLabel={m.toolbar.linkApply}
			onChange={(next) => {
				setTyped(next);
				setInvalid(false);
			}}
			onSubmit={() => {
				const href = normalizeLinkInput(typed);
				if (href === null) setInvalid(true);
				else onApply(href);
			}}
		/>
	);
}
