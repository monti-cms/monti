"use client";

import { Button, Divider, Field, Icon, Input, SegmentedControl, Select, Switch, ToggleButton } from "@monti-cms/ui";
import { ChevronLeft, Trash2 } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { ruleRanges } from "../../../code/rules";
import type { CodeRule } from "../../../code/types";
import type { CodeTextEffect } from "../../../code/values";
import { EFFECT_LABELS, type RuleProblem, ruleProblem, withEffect } from "../../model/code-rule";
import { isComposing } from "../inline-text";

/** 글을 적다가 이만큼 멎으면 저장한다. 한 글자마다 적으면 되돌리기도 한 글자씩이 된다. */
const PAUSE = 500;

const FLAGS = [
	["i", "대소문자 구분 안 함"],
	["m", "줄마다 ^ $ 맞추기"],
	["u", "유니코드"],
] as const;

type Touched = Partial<Record<RuleProblem["field"], boolean>>;

/** 고치는 중인 규칙. 쓸 수 있는 규칙만 `onSave`로 나가고, 남은 글은 판이 닫힐 때 적는다. */
function useRuleDraft(rule: CodeRule, lineCount: number, onSave: (rule: CodeRule) => void) {
	const [draft, setDraft] = useState(rule);
	const [touched, setTouched] = useState<Touched>({});
	const waiting = useRef<{ rule: CodeRule; timer: ReturnType<typeof setTimeout> } | null>(null);
	const save = useRef(onSave);
	save.current = onSave;
	const flush = useRef(() => {
		const { current } = waiting;
		if (!current) return;
		clearTimeout(current.timer);
		waiting.current = null;
		save.current(current.rule);
	});
	useEffect(() => flush.current, []);
	/** 아직 적지 않은 것을 버린다. */
	const drop = () => {
		if (waiting.current) clearTimeout(waiting.current.timer);
		waiting.current = null;
	};
	const change = (next: CodeRule, typed?: RuleProblem["field"]) => {
		setDraft(next);
		if (typed) setTouched((before) => ({ ...before, [typed]: true }));
		drop();
		if (ruleProblem(next, lineCount)) return;
		waiting.current = { rule: next, timer: setTimeout(flush.current, PAUSE) };
		if (!typed) flush.current();
	};
	const problem = ruleProblem(draft, lineCount);
	return {
		draft,
		/** 손댄 칸의 문제. 아직 적지 않은 칸은 나무라지 않는다. */
		problem: problem && touched[problem.field] ? problem : null,
		isValid: problem === null,
		change,
		/** 아직 적지 않은 것을 바로 적는다. */
		flush: flush.current,
		/** 칸에서 Enter를 눌렀다. */
		submit: () => {
			setTouched({ pattern: true, text: true, line: true });
			flush.current();
		},
		drop,
	};
}

export interface RuleFormProps {
	rule: CodeRule;
	/** 규칙이 찾는 코드. */
	code: string;
	/** 고를 수 있는 효과. */
	effects: readonly CodeTextEffect[];
	/** `한 줄`로 바꿀 때 먼저 놓이는 줄. */
	line: number;
	onSave: (rule: CodeRule) => void;
	onRemove: () => void;
	onBack: () => void;
}

/** 규칙 하나를 고치는 화면. */
export function RuleForm({ rule, code, effects, line, onSave, onRemove, onBack }: RuleFormProps) {
	const { draft, problem, isValid, change, flush, submit, drop } = useRuleDraft(rule, code.split("\n").length, onSave);
	const invalid = (field: RuleProblem["field"]) => problem?.field === field || undefined;
	/** 글을 적는 칸에 거는 것. 저장을 누르거나 단축키로 저장하기 전에 적은 글을 먼저 문서에 적는다. */
	const typing = {
		onBlur: flush,
		onKeyDown: (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey) flush();
			if (event.key === "Enter" && !isComposing(event)) submit();
		},
	};
	const remove = () => {
		drop();
		onRemove();
	};
	const { scope, name, pattern, flags, attrs } = draft;
	return (
		<div className="monti-block-code-rule">
			<div className="monti-block-code-rule-head">
				<Button variant="quiet" size="sm" onClick={onBack}>
					<Icon icon={ChevronLeft} size="sm" />
					정규식 규칙
				</Button>
				{problem ? (
					<p role="alert" className="monti-block-code-error">
						{problem.message}
					</p>
				) : (
					<p role="status" className="monti-block-code-note">
						{isValid ? `${ruleRanges(draft, code).length}곳에 적용` : ""}
					</p>
				)}
			</div>
			<div className="monti-block-code-find">
				<Field label="찾을 글자">
					<Input
						value={pattern}
						autoComplete="off"
						spellCheck={false}
						aria-invalid={invalid("pattern")}
						onChange={(event) => change({ ...draft, pattern: event.target.value }, "pattern")}
						{...typing}
					/>
				</Field>
				<fieldset className="monti-block-code-flags" aria-label="찾는 방법">
					{FLAGS.map(([flag, label]) => (
						<ToggleButton
							key={flag}
							size="sm"
							iconOnly
							pressed={flags.includes(flag)}
							aria-label={`${label} (${flag})`}
							title={label}
							onClick={() =>
								change({ ...draft, flags: flags.includes(flag) ? flags.replace(flag, "") : `${flags}${flag}` })
							}
						>
							{flag}
						</ToggleButton>
					))}
				</fieldset>
			</div>
			<Field label="효과">
				<Select
					value={name}
					options={effects.map((value) => ({ value, label: EFFECT_LABELS[value] }))}
					onValueChange={(value) => change(withEffect(draft, value as CodeTextEffect))}
				/>
			</Field>
			{name === "codeFold" ? (
				<Switch
					layout="row"
					label="처음부터 펼치기"
					checked={attrs?.open === true}
					onCheckedChange={(open) =>
						change({ ...withEffect(draft, name), ...(open ? { attrs: { open: true as const } } : {}) })
					}
				/>
			) : null}
			{name === "codeTip" ? (
				<Field label="툴팁 글">
					<Input
						value={attrs?.text ?? ""}
						aria-invalid={invalid("text")}
						onChange={(event) => change({ ...draft, attrs: { text: event.target.value } }, "text")}
						{...typing}
					/>
				</Field>
			) : null}
			{/* `Field`에 담으면 고르기의 두 보기까지 `찾는 곳`으로 읽힌다. */}
			<div className="monti-block-code-where">
				<span aria-hidden="true">찾는 곳</span>
				<div className="monti-block-code-scope">
					<SegmentedControl
						aria-label="찾는 곳"
						value={scope}
						options={[
							{ value: "document", label: "코드 전체" },
							{ value: "line", label: "한 줄" },
						]}
						onValueChange={(value) => {
							const { line: _line, ...rest } = draft;
							change(value === "line" ? { ...rest, scope: "line", line } : { ...rest, scope: "document" });
						}}
					/>
					{scope === "line" ? (
						<Input
							aria-label="줄 번호"
							inputMode="numeric"
							value={draft.line === undefined || Number.isNaN(draft.line) ? "" : String(draft.line + 1)}
							aria-invalid={invalid("line")}
							onChange={({ target }) =>
								change({ ...draft, line: target.value === "" ? Number.NaN : Number(target.value) - 1 }, "line")
							}
							{...typing}
						/>
					) : null}
				</div>
			</div>
			<Divider />
			<div className="monti-block-code-rule-foot">
				<Button variant="quiet" size="sm" onClick={remove}>
					<Icon icon={Trash2} size="sm" />
					규칙 지우기
				</Button>
			</div>
		</div>
	);
}
