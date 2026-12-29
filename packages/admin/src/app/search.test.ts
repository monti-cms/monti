import { defaultStringifySearch } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { collectionsPath } from "../pages/settings/model/collections-location.ts";
import { collectionsSearch, parseAdminSearch } from "./search.ts";

/** 라우터가 주소의 쿼리를 읽는 그대로 읽는다. */
const read = (path: string) => collectionsSearch.parse(parseAdminSearch(path.slice(path.indexOf("?"))));

describe("컬렉션 화면의 주소", () => {
	it("회귀: 링크로 만든 필드와 분기의 자리는 다른 값으로 읽힐 이름이어도 문자열 그대로 돌아온다", () => {
		const names = ["title", "true", "false", "null", "123", "-5", "1e3", "007", "hero.영상.url", "a b&c", "[]"];
		expect(names.map((name) => read(collectionsPath({ collection: "posts", field: name })).field)).toEqual(names);
		expect(names.map((name) => read(collectionsPath({ collection: "posts", new: "field", in: name })).in)).toEqual(
			names,
		);
	});

	it("회귀: 손으로 적은 주소의 필드와 분기도 적힌 글자 그대로 읽고, 라우터가 다시 쓴 주소에서도 같은 이름이다", () => {
		for (const name of ["true", "false", "null", "123", "1e3", "1000", "1.0", "007", "-0", "[1]"]) {
			const typed = read(`?field=${name}&in=${name}`);
			expect(typed).toEqual({ field: name, in: name });
			expect(read(defaultStringifySearch(typed))).toEqual(typed);
		}
		expect([read("?field="), read("?field=a&field=b")]).toEqual([{}, {}]);
	});
});
