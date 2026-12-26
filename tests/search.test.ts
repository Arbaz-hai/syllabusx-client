import { test } from "node:test";
import { strict as assert } from "node:assert";
import { planSearch, matchesScope } from "../src/lib/search-completions";
import { Departments, Semesters } from "../src/config";

test("history takes priority and preserves recent order", () => {
    const paths = [
        "/courses/btech/1st/cse/ai-basics",
        "/courses/bca/2nd/ai-introduction",
    ];
    assert.deepEqual(
        planSearch("ai", paths).items.map((i) => i.path),
        paths
    );
    assert.equal(planSearch("ai", []).items[0].group, "AI");
});
test("compose course, semester and department paths", () => {
    assert.deepEqual(
        planSearch("1st", []).items.map((i) => i.path),
        ["/courses/btech/1st", "/courses/bca/1st"]
    );
    assert.equal(planSearch("B.Tech", []).items[0].path, "/courses/btech");
    assert.equal(planSearch(" btech  1st ", []).items[0].text, "btech 1st");
    assert.equal(
        planSearch("btech 1st cse", []).items[0].path,
        "/courses/btech/1st/cse"
    );
    assert.equal(planSearch("cse", []).items.length, 7);
    assert.equal(planSearch("7th", []).items.length, 1);
    assert.deepEqual(planSearch("bca 7th", []).items, []);
    assert.deepEqual(planSearch("bca cse", []).items, []);
});
test("commands and local filters suppress subject requests", () => {
    for (const q of [
        "BTECH",
        "bca 2nd",
        "btech 5th ece",
        "mock",
        "AI",
        "github",
        "feedback",
        "report",
        "star",
    ]) {
        const plan = planSearch(q, []);
        assert.ok(plan.items.length, q);
        assert.equal(plan.term, "");
    }
});
test("only residual text is sent and subject results respect the scope", () => {
    const { term, scope } = planSearch("btech 1st cse data structures", []);
    assert.equal(term, "data structures");
    const content = {
        course: "BTECH",
        name: "Data Structures",
        sem: Semesters["1st"],
        dept: [Departments.CSE],
        theorypapercode: "CS101",
        theorycredits: 4,
    };
    const item = { id: "one", content, metadata: {}, score: 1 };
    assert.ok(matchesScope(item, scope));
    assert.ok(!matchesScope(item, { ...scope, course: "bca" }));
    assert.ok(!matchesScope(item, { ...scope, department: "ECE" }));
    assert.ok(!matchesScope(item, { ...scope, semester: Semesters["2nd"] }));
    assert.equal(planSearch("operating systems", []).term, "operating systems");
});

test("history does not accept external destinations or broken storage", () => {
    assert.equal(
        planSearch("maths", [
            "https://example.org/maths",
            "//example.org/maths",
        ]).term,
        "maths"
    );
    assert.equal(planSearch("btech", []).items[0].path, "/courses/btech");
});

test("preserve subject punctuation and case after stripping local filters", () => {
    assert.equal(
        planSearch("B.Tech 1st CSE ASP.NET Programming", []).term,
        "ASP.NET Programming"
    );
    assert.equal(planSearch("C++ & Java", []).term, "C++ & Java");
});
