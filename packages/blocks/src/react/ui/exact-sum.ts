/** 십진수 하나: `digits × 10^power`. 지수는 얼마든지 길게 적을 수 있어 `bigint`로 센다. */
interface Decimal {
	digits: bigint;
	power: bigint;
	/** 크기가 `10^top`보다 작다. */
	top: bigint;
}

const DECIMAL = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i;
const PREFIXED = /^0(?:x[\da-f]+|b[01]+|o[0-7]+)$/i;

/** 십진수로 적은 자릿수. */
const lengthOf = (digits: bigint): number => String(digits < 0n ? -digits : digits).length;

const decimalOf = (digits: bigint, power: bigint): Decimal => ({
	digits,
	power,
	top: power + BigInt(lengthOf(digits)),
});

/** `Number()`가 받는 글을 반올림하지 않고 읽는다. 유한한 수가 아니면 `0`이다. */
function readDecimal(text: string): Decimal {
	const [, sign, whole = "", fraction = "", power = "0"] = DECIMAL.exec(text) ?? [];
	const digits = BigInt(PREFIXED.test(text) ? text : whole + fraction);
	return decimalOf(sign === "-" ? -digits : digits, BigInt(power) - BigInt(fraction.length));
}

function add(left: Decimal, right: Decimal): Decimal {
	const power = left.power < right.power ? left.power : right.power;
	const digitsAt = (each: Decimal) => each.digits * 10n ** (each.power - power);
	return decimalOf(digitsAt(left) + digitsAt(right), power);
}

/** 큰 것부터. */
const byTop = (left: Decimal, right: Decimal): number => (left.top === right.top ? 0 : left.top < right.top ? 1 : -1);

/** 적힌 수들의 합이 `0`보다 큰지. `number`로 읽으면 반올림되므로 적힌 글 그대로 정확히 더한다. */
export function isSumPositive(texts: readonly string[]): boolean {
	const decimals = texts.map(readDecimal).filter(({ digits }) => digits !== 0n);
	/** 남은 것을 다 더해도 가장 큰 것의 `10^reach`배보다 작다. */
	const reach = BigInt(lengthOf(BigInt(decimals.length)));
	let sum: Decimal | null = null;
	for (const each of decimals.sort(byTop)) {
		// 남은 것이 부호를 바꿀 수 없으면 멈춘다. `1e308`과 `1e-999999999`를 같은 자리로 맞추지 않아도 된다.
		if (sum && sum.top > each.top + reach) break;
		const next: Decimal = sum ? add(sum, each) : each;
		sum = next.digits === 0n ? null : next;
	}
	return sum !== null && sum.digits > 0n;
}
