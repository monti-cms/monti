import { defaultStringifySearch } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { collectionsPath, resolveCollectionsScreen } from "../pages/settings/model/collections-location.ts";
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
		expect(read("?field=")).toEqual({});
	});

	it("회귀: 겹쳐 적은 필드와 분기는 라우터가 주소를 몇 번 다시 써도 이름으로 되살아나지 않는다", () => {
		const collections = { posts: { fields: { "[1,2]": { type: "text" as const } } } };
		const screens = ["?field=1&field=2", "?new=field&in=1&in=2", "?new=field&in="].map((typed) => {
			const once = defaultStringifySearch(parseAdminSearch(typed));
			const twice = defaultStringifySearch(parseAdminSearch(once));
			return [typed, once, twice].map((search) =>
				resolveCollectionsScreen({ collection: "posts", ...read(search) }, { collections, dev: true, drafting: false }),
			);
		});
		const basic = { kind: "info", collection: "posts" };
		// 넣을 자리가 틀린 만들기는 최상위 필드 만들기가 아니라, 없는 분기처럼 패널 없는 필드 목록이다.
		const fields = { kind: "fields", collection: "posts", preview: false, panel: undefined };
		expect(screens).toEqual([Array(3).fill(basic), Array(3).fill(fields), Array(3).fill(fields)]);
		// 앞 화면의 초안이 아직 남아 있는 동안에도 만들기 패널을 열지 않는다.
		const drafting = ["?new=field&in=1&in=2", "?new=field&in="].map((typed) =>
			resolveCollectionsScreen({ collection: "posts", ...read(typed) }, { collections, dev: true, drafting: true }),
		);
		expect(drafting).toEqual([fields, fields]);
	});
});
