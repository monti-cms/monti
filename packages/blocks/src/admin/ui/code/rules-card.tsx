"use client";

import { Divider, Icon, PopoverItem } from "@monti-cms/ui";
import { ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { ruleRanges } from "../../../code/rules";
import type { CodeRule, CodeTools } from "../../../code/types";
import { CODE_TEXT_EFFECTS, type CodeTextEffect } from "../../../code/values";
import { EFFECT_LABELS, literalPattern, ruleProblem } from "../../model/code-rule";
import { RuleForm } from "./rule-form";

/** 사이트가 끄지 않은 효과들. */
const offeredEffects = ({ fold, tooltip, textStyles }: CodeTools): CodeTextEffect[] =>
	CODE_TEXT_EFFECTS.filter((name) => (name === "codeFold" ? fold : name === "codeTip" ? tooltip : textStyles));

export interface RulesCardProps {
	/** 규칙이 찾는 코드. */
	code: string;
	rules: readonly CodeRule[];
	/** 코드에서 고른 글자. 새 규칙이 찾을 글자가 된다. */
	picked: string;
	/** 커서가 있는 줄. */
	line: number;
	tools: CodeTools;
	onChange: (rules: CodeRule[]) => void;
}

/** 정규식 규칙의 목록과, 하나를 고치는 화면. */
export function RulesCard({ code, rules, picked, line, tools, onChange }: RulesCardProps) {
	const [editing, setEditing] = useState<{ index: number; rule: CodeRule } | null>(null);
	const offered = offeredEffects(tools);
	const put = (index: number, rule: CodeRule) => onChange([...rules.slice(0, index), rule, ...rules.slice(index + 1)]);
	const add = () => {
		const name = offered.includes("codeFold") ? "codeFold" : (offered[0] ?? "codeFold");
		const rule: CodeRule = { scope: "document", name, pattern: literalPattern(picked), flags: "" };
		setEditing({ index: rules.length, rule });
		if (!ruleProblem(rule, code.split("\n").length)) put(rules.length, rule);
	};
	if (editing) {
		const { index, rule } = editing;
		return (
			<RuleForm
				rule={rule}
				code={code}
				line={line}
				effects={offered.includes(rule.name) ? offered : [...offered, rule.name]}
				onSave={(next) => put(index, next)}
				onBack={() => setEditing(null)}
				onRemove={() => {
					setEditing(null);
					if (index < rules.length) onChange(rules.filter((_, at) => at !== index));
				}}
			/>
		);
	}
	return (
		<div className="monti-block-code-rules">
			{rules.map((rule, index) => (
				// 같은 규칙을 두 번 적을 수 있어 자리로 가른다.
				<PopoverItem key={String(index)} onClick={() => setEditing({ index, rule })}>
					<code>/{rule.pattern}/</code>
					<span className="monti-block-code-note">
						{EFFECT_LABELS[rule.name]} · {ruleRanges(rule, code).length}곳
					</span>
					<Icon icon={ChevronRight} size="sm" soft />
				</PopoverItem>
			))}
			{rules.length > 0 ? <Divider /> : null}
			<PopoverItem onClick={add}>
				<Icon icon={Plus} size="sm" />
				규칙 추가
			</PopoverItem>
		</div>
	);
}
