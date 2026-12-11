// 테스트용 최소 글자 눈금, 역할, 변형.

export function typography(role: Record<string, string> = {}): Record<string, unknown> {
	return {
		"font-scale": {
			size: { "14": { $value: "14px" } },
			line: { "20": { $value: "20px" }, "24": { $value: "24px" } },
			weight: { "400": { $value: 400 } },
			tracking: { normal: { $value: "0em" } },
			family: { sans: { $value: "sans-serif" }, mono: { $value: "monospace" } },
		},
		text: {
			body: {
				$value: {
					size: "{size.14}",
					line: "{line.20}",
					weight: "{weight.400}",
					tracking: "{tracking.normal}",
					family: "{family.sans}",
					...role,
				},
			},
		},
		"text-variant": { multiline: { $value: { line: "{line.24}" } }, mono: { $value: { family: "{family.mono}" } } },
	};
}
