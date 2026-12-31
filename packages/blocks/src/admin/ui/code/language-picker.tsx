"use client";

import { CommandList, CommandListEmpty, CommandListItem, Icon, Input } from "@monti-cms/ui";
import { Check } from "lucide-react";
import { type KeyboardEvent, useId, useState } from "react";
import { languageName } from "../../../code/highlight";
import { isComposing } from "../inline-text";
import { PLAIN_TEXT } from "./code-body";

interface Language {
	code: string;
	name: string;
}

/** 고를 수 있는 언어들. 지금 언어가 목록에 없으면 앞에 더한다. */
function languagesOf(codes: readonly string[], current: string): Language[] {
	const known = codes.map((code) => ({ code, name: languageName(code) }));
	const name = languageName(current);
	const isListed = current === "" || known.some((each) => each.name === name);
	return [{ code: "", name: PLAIN_TEXT }, ...(isListed ? [] : [{ code: current, name }]), ...known];
}

export interface LanguagePickerProps {
	languages: readonly string[];
	/** 지금 언어. 없으면 비어 있다. */
	current: string;
	/** 언어를 골랐다. 언어 없음은 `undefined`다. */
	onPick: (language: string | undefined) => void;
}

/** 이름이나 코드로 언어를 찾아 고르는 목록. */
export function LanguagePicker({ languages, current, onPick }: LanguagePickerProps) {
	const id = useId();
	const all = languagesOf(languages, current);
	const isCurrent = ({ code, name }: Language) =>
		code === "" || current === "" ? code === current : name === languageName(current);
	const [query, setQuery] = useState("");
	const [active, setActive] = useState(() => all.findIndex(isCurrent));
	const word = query.trim().toLowerCase();
	const found = all.filter(({ code, name }) => [code, name].some((each) => each.toLowerCase().includes(word)));
	const pick = (language: Language | undefined) => language && onPick(language.code || undefined);
	const move = (event: KeyboardEvent) => {
		if (isComposing(event) || found.length === 0) return;
		if (event.key === "ArrowDown") setActive((active + 1) % found.length);
		else if (event.key === "ArrowUp") setActive((active - 1 + found.length) % found.length);
		else if (event.key === "Enter") pick(found[active]);
		else return;
		event.preventDefault();
	};
	return (
		<CommandList
			id={`${id}list`}
			label="언어"
			search={
				<Input
					size="sm"
					role="combobox"
					aria-label="언어 찾기"
					placeholder="언어 찾기"
					aria-expanded={found.length > 0}
					aria-controls={`${id}list`}
					aria-activedescendant={found[active] ? `${id}${active}` : undefined}
					autoComplete="off"
					value={query}
					onChange={(event) => {
						setQuery(event.target.value);
						setActive(0);
					}}
					onKeyDown={move}
				/>
			}
		>
			{found.length === 0 ? <CommandListEmpty>맞는 언어가 없어요</CommandListEmpty> : null}
			{found.map((language, index) => (
				<CommandListItem
					key={language.code}
					id={`${id}${index}`}
					icon={isCurrent(language) ? <Icon icon={Check} /> : <span className="monti-block-code-blank" />}
					label={
						<>
							{language.name}
							{isCurrent(language) ? <span className="monti-block-code-hidden"> 지금 언어</span> : null}
						</>
					}
					hint={language.code}
					active={index === active}
					onHover={() => setActive(index)}
					onSelect={() => pick(language)}
				/>
			))}
		</CommandList>
	);
}
