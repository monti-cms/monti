/**
 * 받아들일 수 없는 입력. 관리자 화면도 쓰는 코드는 `core`의 런타임을 가져올 수 없어 이것을 던지고, 패키지 바깥으로 나가기 전에
 * `monti-error.ts`가 `MontiError`로 바꾼다. 메시지에는 입력 내용을 적지 않는다.
 */
export class InputError extends Error {
	readonly code = "BAD_REQUEST";
}
