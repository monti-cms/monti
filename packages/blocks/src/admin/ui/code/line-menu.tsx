"use client";

import { Checkbox, Divider, FloatingCard, PopoverItem, PopoverRow, Switch } from "@monti-cms/ui";
import type { CodeBlockSettings, LineEffect } from "../../../code/types";
import {
	addFold,
	type CodeLines,
	clashesWithFold,
	foldOver,
	markedCount,
	openFold,
	removeFold,
	toggleEffect,
} from "../../model/code-lines";

const SIGNS: Partial<Record<string, string>> = { plus: " (+)", minus: " (−)" };

export interface LineMenuProps {
	/** 화면에서 고른 줄들. 머리말의 번호가 된다. */
	picked: CodeLines;
	/** 저장하는 코드에서 센 고른 줄들. */
	lines: CodeLines;
	effects: readonly LineEffect[];
	settings: CodeBlockSettings;
	onChange: (effects: LineEffect[]) => void;
	/** 고른 줄을 본문 글자와 잇는다. 이을 수 없으면 항목을 두지 않는다. */
	onLink?: () => void;
}

/** 고른 줄들에 줄 효과와 접기를 걸고 푸는 판. */
export function LineMenu({ picked, lines, effects, settings, onChange, onLink }: LineMenuProps) {
	const total = lines.end - lines.start;
	const numbers = picked.end - picked.start > 1 ? `${picked.start + 1}–${picked.end}` : `${picked.start + 1}`;
	const title = `${numbers}번째 줄 효과`;
	const fold = foldOver(effects, lines);
	const clashes = clashesWithFold(effects, lines);
	return (
		<FloatingCard label={title}>
			<div className="monti-block-code-menu">
				<p className="monti-block-code-menu-title">{title}</p>
				{settings.lineEffects
					.filter(({ offered }) => offered)
					.map(({ name, label }) => {
						const count = markedCount(effects, name, lines);
						const isPartial = count > 0 && count < total;
						return (
							<PopoverRow key={name}>
								<Checkbox
									fullWidth
									label={`${label}${SIGNS[name] ?? ""}`}
									checked={count === total}
									indeterminate={isPartial}
									onCheckedChange={() => onChange(toggleEffect(effects, name, lines))}
								/>
								{isPartial ? (
									<span className="monti-block-code-note">
										{count}/{total}
									</span>
								) : null}
							</PopoverRow>
						);
					})}
				{settings.tools.fold && (fold || total > 1) ? <Divider /> : null}
				{settings.tools.fold && fold ? (
					<>
						<PopoverItem onClick={() => onChange(removeFold(effects, fold))}>접기 해제</PopoverItem>
						<div className="monti-block-code-menu-row">
							<Switch
								layout="row"
								label="처음부터 펼치기"
								checked={fold.attrs?.open === true}
								onCheckedChange={(open) => onChange(openFold(effects, fold, open))}
							/>
						</div>
					</>
				) : null}
				{settings.tools.fold && !fold && total > 1 ? (
					<>
						<PopoverItem disabled={clashes} onClick={() => onChange(addFold(effects, lines))}>
							이 줄들 접기
						</PopoverItem>
						{clashes ? <p className="monti-block-code-note">다른 접기와 겹침</p> : null}
					</>
				) : null}
				{onLink ? (
					<>
						<Divider />
						<PopoverItem onClick={onLink}>본문 글자와 연결</PopoverItem>
					</>
				) : null}
			</div>
		</FloatingCard>
	);
}
