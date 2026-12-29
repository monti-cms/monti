import { defaultParseSearch } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { collectionsPath } from "../pages/settings/model/collections-location.ts";
import { collectionsSearch } from "./search.ts";

/** 라우터가 주소의 쿼리를 읽는 그대로 읽는다. */
const read = (path: string) => collectionsSearch.parse(defaultParseSearch(path.slice(path.indexOf("?"))));

describe("컬렉션 화면의 주소", () => {
	it("회귀: 링크로 만든 필드와 분기의 자리는 다른 값으로 읽힐 이름이어도 문자열 그대로 돌아온다", () => {
		const names = ["title", "true", "false", "null", "123", "-5", "1e3", "007", "hero.영상.url", "a b&c", "[]"];
		expect(names.map((name) => read(collectionsPath({ collection: "posts", field: name })).field)).toEqual(names);
		expect(names.map((name) => read(collectionsPath({ collection: "posts", new: "field", in: name })).in)).toEqual(
			names,
		);
	});

	it("회귀: 손으로 적은 주소의 참 · 거짓 · null · 숫자도 필드와 분기의 이름으로 읽고 다른 모양은 버린다", () => {
		for (const name of ["true", "false", "null", "123"]) {
			expect(read(`?field=${name}&in=${name}`)).toEqual({ field: name, in: name });
		}
		expect([read("?field="), read('?field={"a":1}'), read("?field=[1]")]).toEqual(Array(3).fill({}));
	});
});
