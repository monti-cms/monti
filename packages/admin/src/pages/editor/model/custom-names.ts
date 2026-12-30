// 맞춤 블록과 맞춤 마크의 `type`을 편집기 스키마의 이름으로 바꾸고 되돌린다.

/** 쓸 수 있는 이름인지: 비어 있지 않고 공백이 없으며, 객체의 기본 이름(`constructor` 등)이 아니다. */
export const isUsableName = (type: unknown): type is string =>
	typeof type === "string" && /^\S+$/.test(type) && !(type in Object.prototype);

/** 콘텐츠 식에 쓸 수 있게 영문자와 숫자가 아닌 글자는 코드로 바꾼다. */
export const encodeName = (type: string): string =>
	type.replace(/[^A-Za-z0-9]/g, (char) => `_${char.charCodeAt(0).toString(16)}_`);

export const decodeName = (name: string): string =>
	name.replace(/_([0-9a-f]+)_/g, (_all, code: string) => String.fromCharCode(Number.parseInt(code, 16)));
