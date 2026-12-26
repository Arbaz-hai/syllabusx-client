import {
    bcaSemesterList,
    branchList,
    semesterList,
    Semesters,
    type SubjectSearchResult,
} from "../config";

const courses = [
    { id: "btech", name: "B.Tech", semesters: semesterList },
    { id: "bca", name: "BCA", semesters: bcaSemesterList },
];
const actions = [
    { id: "ai", label: "Search with AI", group: "AI", aliases: "ask" },
    {
        id: "mock",
        label: "Generate mock test",
        group: "AI",
        aliases: "ai quiz",
    },
    {
        id: "github",
        label: "Star on GitHub",
        group: "Miscellaneous",
        aliases: "repository",
    },
    {
        id: "instagram",
        label: "Follow on Instagram",
        group: "Miscellaneous",
        aliases: "",
    },
    {
        id: "bug",
        label: "Report an issue",
        group: "Miscellaneous",
        aliases: "bug",
    },
    {
        id: "feature",
        label: "Request a feature",
        group: "Miscellaneous",
        aliases: "feature-request",
    },
    {
        id: "feedback",
        label: "Give feedback",
        group: "Miscellaneous",
        aliases: "form",
    },
] as const;

export type Completion = {
    id: string;
    label: string;
    group:
        | "History"
        | "Courses"
        | "Semesters"
        | "Departments"
        | "AI"
        | "Miscellaneous";
    // Tab fills text; Enter follows the destination.
    text: string;
    path?: string;
};

type Scope = { course?: string; semester?: string; department?: string };
type Plan = { items: Completion[]; term: string; scope: Scope };

export function matchesScope({ content }: SubjectSearchResult, scope: Scope) {
    return (
        (!scope.course || content.course.toLowerCase() === scope.course) &&
        (!scope.semester || content.sem === scope.semester) &&
        (!scope.department || content.dept?.some((d) => d === scope.department))
    );
}

const normalize = (text: string) =>
    text.toLowerCase().replace(/\./g, "").trim().replace(/\s+/g, " ");
const matches = (text: string, query: string) =>
    query
        .split(" ")
        .every((word) =>
            text.split(" ").some((token) => token.startsWith(word))
        );

export function planSearch(raw: string, history: string[]): Plan {
    const query = normalize(raw);
    const local = (items: Completion[]): Plan => ({
        items,
        term: "",
        scope: {},
    });
    const recent: Completion[] = (Array.isArray(history) ? history : [])
        .filter(
            (path) =>
                typeof path === "string" &&
                /^\/courses\/(btech|bca)\/[^?#\\]+$/.test(path)
        )
        .map((path): Completion => {
            const parts = path.slice(9).split("/");
            const text = (parts.pop() ?? "").replace(/-/g, " ");
            return {
                id: path,
                path,
                group: "History",
                text,
                label: text + " · " + parts.join(" / ").toUpperCase(),
            };
        })
        .filter((item) => !query || matches(normalize(item.text), query));
    const commands: Completion[] = actions
        .filter(
            (a) =>
                !query || matches(normalize(a.label + " " + a.aliases), query)
        )
        .map((a) => ({ ...a, text: a.label }));
    if (!query) return local([...recent, ...commands]);
    if (recent.length) return local(recent);

    const words = query.split(" ");
    const course = courses.find((c) => words[0] === c.id);
    if (!course && words.length === 1) {
        const options = courses
            .filter((c) => c.id.startsWith(query))
            .map((c) => ({
                id: c.id,
                text: c.id,
                label: c.name,
                group: "Courses" as const,
                path: "/courses/" + c.id,
            }));
        if (options.length) return local(options);
    }
    if (course) words.shift();
    const available = course ? [course] : courses;
    const semester = semesterList.find((s) => s.label === words[0]);
    if (semester) words.shift();
    const department = branchList.find(
        (b) => b.value.toLowerCase() === words[0]
    );
    if (department) words.shift();
    const remaining = words.join(" ");
    const options: Completion[] = [];
    for (const c of available) {
        if (department && c.id !== "btech") continue;
        const route = "/courses/" + c.id;
        if (course && !semester && !department && !remaining) {
            options.push({
                id: route,
                text: c.id,
                label: c.name,
                group: "Courses",
                path: route,
            });
            continue;
        }
        for (const sem of c.semesters) {
            if (semester && semester.label !== sem.label) continue;
            const prefix = c.id + " " + sem.label;
            const path = route + "/" + sem.label;
            const label = c.name + " · " + sem.label + " semester";
            if (
                !department &&
                (semester
                    ? !remaining
                    : /^\d/.test(remaining) && sem.label.startsWith(remaining))
            ) {
                options.push({
                    id: path,
                    text: prefix,
                    label,
                    group: "Semesters",
                    path,
                });
            } else if (c.id === "btech" && words.length <= 1) {
                for (const b of branchList) {
                    const slug = b.value.toLowerCase();
                    if (
                        department
                            ? b !== department || !!remaining
                            : !remaining || !slug.startsWith(remaining)
                    )
                        continue;
                    const target = path + "/" + slug;
                    options.push({
                        id: target,
                        path: target,
                        text: prefix + " " + slug,
                        label: label + " · " + b.label,
                        group: "Departments",
                    });
                }
            }
        }
    }
    if (options.length) return local(options);
    if (!course && !semester && !department && commands.length)
        return local(commands.filter((c) => c.group === commands[0].group));

    if (
        course &&
        ((semester &&
            !course.semesters.some((s) => s.label === semester.label)) ||
            (course.id === "bca" && department))
    )
        return local([]);
    return {
        items: [],
        // Normalize only for local matching. Preserve punctuation in API queries.
        term: raw
            .trim()
            .split(/\s+/)
            .slice(query.split(" ").length - words.length)
            .join(" "),
        scope: {
            course: course?.id,
            semester: semester?.value,
            department: department?.value,
        },
    };
}

export function semesterLabel(value: string) {
    return Object.entries(Semesters).find(([, id]) => id === value)?.[0];
}
