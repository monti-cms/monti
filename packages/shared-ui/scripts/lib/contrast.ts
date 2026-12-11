// 대비 계산과 검사 목록. WCAG 상대 밝기를 쓴다.

type Rgb = [number, number, number];

function parse(hex: string): Rgb {
	const m = /^#([0-9a-f]{6})$/i.exec(hex);
	if (!m?.[1]) throw new Error(`6자리 16진 색이 아니다: ${hex}`);
	const n = Number.parseInt(m[1], 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex: string): number {
	const [r, g, b] = parse(hex).map((c) => {
		const s = c / 255;
		return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	}) as Rgb;
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function ratio(a: string, b: string): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
	return (hi + 0.05) / (lo + 0.05);
}

export type Resolved = {
	semantic: {
		light: Record<string, string>;
		dark: Record<string, string>;
		darkLevel: Record<string, Record<string, string>>;
	};
};

type Check = { name: string; fg: string; bg: string; min: number };

/** 글자색(fg)이 바탕(bg) 위에서 지켜야 할 최소 대비. 어두운 쪽은 채움 단계(0·1·2)마다 따로 본다. */
export function checks(tokens: Resolved): Check[] {
	const out: Check[] = [];
	const scopes: { mode: string; get: (name: string) => string; surface: string }[] = [
		{ mode: "light", get: (n) => tokens.semantic.light[n] as string, surface: "surface-0" },
	];
	for (const level of ["0", "1", "2"]) {
		scopes.push({
			mode: `dark L${level}`,
			get: (n) => (tokens.semantic.darkLevel[level]?.[n] ?? tokens.semantic.dark[n]) as string,
			surface: `surface-${level}`,
		});
	}
	for (const { mode, get, surface } of scopes) {
		const fills = ["field", "button", "chip"];
		const grounds = [surface, ...fills];
		for (const bg of grounds) {
			for (const fg of ["ink", "label", "ai-text", "error"])
				out.push({ name: `${mode}: ${fg} on ${bg}`, fg: get(fg), bg: get(bg), min: 4.5 });
		}
		out.push({ name: `${mode}: muted (placeholder) on field`, fg: get("muted"), bg: get("field"), min: 3 });
		out.push({ name: `${mode}: on-primary on primary`, fg: get("on-primary"), bg: get("primary"), min: 4 });
		// 어두운 쪽: 채움은 바탕보다 반드시 밝다(1.35:1 이상). 입력칸과 보조 버튼이 틀 없이 보이는 최소선이다.
		if (mode.startsWith("dark")) {
			for (const fill of fills)
				out.push({ name: `${mode}: ${fill} against its surface`, fg: get(fill), bg: get(surface), min: 1.35 });
		}
	}
	return out;
}
