"use client";

import { useLocalStorage } from "@mantine/hooks";
import { useQuery } from "@tanstack/react-query";
import {
    ArrowLeft,
    Bug,
    Clock,
    GraduationCap,
    Instagram,
    MessageSquarePlus,
    NotepadTextDashedIcon,
    Search,
    Sparkles,
    Star,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Departments, SubjectSearchResult } from "@/config";
import { useAi } from "@/hooks/use-ai";
import { useFeedback } from "@/hooks/use-feedback";
import { useSearch } from "@/hooks/use-search";
import useStore from "@/hooks/use-store";
import {
    matchesScope,
    planSearch,
    semesterLabel,
    type Completion,
} from "@/lib/search-completions";
import { search } from "@/lib/server";
import {
    CommandDialog,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
    CommandShortcut,
} from "../ui/command";

const repo = "https://github.com/akshat-OwO/syllabusx-client";
const icons: Record<string, typeof Search> = {
    ai: Search,
    mock: NotepadTextDashedIcon,
    github: Star,
    instagram: Instagram,
    bug: Bug,
    feature: Sparkles,
    feedback: MessageSquarePlus,
};

export default function SearchModal() {
    const { isOpen, onOpen, onClose } = useSearch();
    const router = useRouter();
    const ai = useStore(useAi, (state) => state);
    const feedback = useFeedback();
    const [history, setHistory] = useLocalStorage<string[]>({
        key: "subject-history",
        defaultValue: [],
    });
    const [query, setQuery] = useState("");
    const [active, setActive] = useState("");
    const [selected, setSelected] = useState<SubjectSearchResult | null>(null);
    const [debounced, setDebounced] = useState("");
    const { items, scope, term } = planSearch(query, history);
    const remote = isOpen && !selected && term.length >= 4;
    useEffect(() => {
        setDebounced("");
        if (!remote) return;
        const timer = setTimeout(() => setDebounced(term), 500);
        return () => clearTimeout(timer);
    }, [term, remote]);

    const enabled = remote && term === debounced;
    const results = useQuery<SubjectSearchResult[]>({
        queryKey: ["search", term],
        enabled,
        queryFn: () => search({ query: term }),
        retry: false,
    });
    const subjects: SubjectSearchResult[] = enabled
        ? (results.data ?? []).filter((s: SubjectSearchResult) =>
              matchesScope(s, scope)
          )
        : [];
    const loading = remote && (!enabled || results.isFetching);

    useEffect(() => {
        const down = (event: KeyboardEvent) => {
            if (
                isOpen ||
                !(
                    event.key === "/" ||
                    (event.key.toLowerCase() === "k" &&
                        (event.metaKey || event.ctrlKey))
                )
            )
                return;
            if (
                event.target instanceof HTMLElement &&
                (event.target.isContentEditable ||
                    event.target.matches("input, textarea, select"))
            )
                return;
            event.preventDefault();
            onOpen();
        };
        document.addEventListener("keydown", down);
        return () => document.removeEventListener("keydown", down);
    }, [isOpen, onOpen]);

    function change(value: string) {
        setQuery(value);
        setActive("");
        setSelected(null);
    }

    function close() {
        change("");
        onClose();
    }

    function visit(path: string, remember = false) {
        if (remember)
            setHistory((prev) =>
                [path, ...prev.filter((p) => p !== path)].slice(0, 7)
            );
        close();
        router.push(path);
    }

    function choose(item: Completion) {
        if (item.path) return visit(item.path, item.group === "History");
        close();
        switch (item.id) {
            case "ai":
                ai?.completion.onOpen();
                break;
            case "mock":
                ai?.mock.onOpen();
                break;
            case "feedback":
                feedback.onOpen();
                break;
            case "github":
                window.open(repo, "_blank", "noopener,noreferrer");
                break;
            case "instagram":
                window.open(
                    "https://www.instagram.com/syllabusx_.live/",
                    "_blank",
                    "noopener,noreferrer"
                );
                break;
            case "bug":
                window.open(
                    repo + "/issues/new?template=bug-report.yml",
                    "_blank",
                    "noopener,noreferrer"
                );
                break;
            case "feature":
                window.open(
                    repo + "/issues/new?template=feature-request.yml",
                    "_blank",
                    "noopener,noreferrer"
                );
                break;
        }
    }

    function openSubject(subject: SubjectSearchResult, dept?: Departments) {
        const { content } = subject;
        const departments = content.dept ?? [];
        const branch = dept ?? departments.find((d) => d === scope.department);
        if (!branch && departments.length > 1) {
            setSelected(subject);
            setActive("");
            return;
        }
        const path = [
            content.course,
            semesterLabel(content.sem),
            branch ?? departments[0],
            content.name.replace(/ /g, "-"),
        ];
        visit(
            "/courses/" +
                path
                    .filter((s): s is string => Boolean(s))
                    .map((s) => encodeURIComponent(s.toLowerCase()))
                    .join("/"),
            true
        );
    }

    const current = selected
        ? active || "back"
        : active || items[0]?.id || subjects[0]?.id || "";
    const groups = query.trim()
        ? ["Completions"]
        : ["History", "AI", "Miscellaneous"];
    return (
        <CommandDialog
            open={isOpen}
            onOpenChange={(open) => {
                if (!open) close();
            }}
            shouldFilter={false}
            value={current}
            onValueChange={setActive}
            className="[&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-2"
            dialogClassName="border-none outline-none"
        >
            <CommandInput
                aria-label="Search subjects and commands"
                placeholder="Search subjects or try btech 1st cse"
                value={query}
                onValueChange={change}
                isLoading={loading}
                containerClassName="border-none"
                onKeyDown={(e) => {
                    if (selected && e.key === "Backspace") {
                        e.preventDefault();
                        change(query);
                        return;
                    }
                    if (
                        e.key !== "Tab" ||
                        e.shiftKey ||
                        e.ctrlKey ||
                        e.altKey ||
                        e.metaKey ||
                        e.nativeEvent.isComposing ||
                        selected ||
                        !query.trim()
                    )
                        return;
                    const item = items.find((i) => i.id === current);
                    if (item) {
                        const next = item.text + " ";
                        if (next !== query) {
                            e.preventDefault();
                            change(next);
                        }
                    } else {
                        const subject = subjects.find(
                            (s: SubjectSearchResult) => s.id === current
                        );
                        if (subject) {
                            e.preventDefault();
                            openSubject(subject);
                        }
                    }
                }}
            />
            <CommandList>
                {selected ? (
                    <>
                        <CommandItem
                            value="back"
                            onSelect={() => change(query)}
                        >
                            <ArrowLeft />
                            Back to search results
                        </CommandItem>
                        <CommandGroup
                            heading={
                                "Choose a department for " +
                                selected.content.name
                            }
                        >
                            {selected.content.dept?.map((d) => (
                                <CommandItem
                                    key={d}
                                    value={d}
                                    onSelect={() => openSubject(selected, d)}
                                >
                                    {d}
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </>
                ) : (
                    <>
                        {groups.map((group) => {
                            const options = items.filter(
                                (i) =>
                                    group === "Completions" || i.group === group
                            );
                            if (!options.length) return null;
                            return (
                                <CommandGroup key={group} heading={group}>
                                    {options.map((item) => {
                                        const Icon =
                                            icons[item.id] ??
                                            (item.group === "History"
                                                ? Clock
                                                : GraduationCap);
                                        return (
                                            <CommandItem
                                                key={item.id}
                                                value={item.id}
                                                onSelect={() => choose(item)}
                                                className="cursor-pointer"
                                            >
                                                <Icon />
                                                <span className="truncate">
                                                    {item.label}
                                                </span>
                                                {group === "Completions" && (
                                                    <CommandShortcut>
                                                        {item.group}
                                                    </CommandShortcut>
                                                )}
                                            </CommandItem>
                                        );
                                    })}
                                </CommandGroup>
                            );
                        })}
                        {subjects.length > 0 && (
                            <CommandGroup heading="Subjects">
                                {subjects.map(
                                    (subject: SubjectSearchResult) => {
                                        const c = subject.content;
                                        return (
                                            <CommandItem
                                                key={subject.id}
                                                value={subject.id}
                                                onSelect={() =>
                                                    openSubject(subject)
                                                }
                                                className="cursor-pointer"
                                            >
                                                <div className="min-w-0">
                                                    <p className="font-medium">
                                                        {c.name}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground">
                                                        {[
                                                            c.course,
                                                            semesterLabel(
                                                                c.sem
                                                            ),
                                                            c.dept?.join(", "),
                                                            c.theorypapercode,
                                                            c.labpapercode,
                                                        ]
                                                            .filter(Boolean)
                                                            .join(" · ")}
                                                    </p>
                                                </div>
                                            </CommandItem>
                                        );
                                    }
                                )}
                            </CommandGroup>
                        )}
                        {!items.length && !subjects.length && (
                            <div
                                role="status"
                                className="p-6 text-center text-sm text-muted-foreground"
                            >
                                {loading
                                    ? "Searching subjects…"
                                    : enabled && results.isError
                                      ? "Search is unavailable. Try again later."
                                      : term && term.length < 4
                                        ? "Type at least four characters to search subjects."
                                        : "No results found."}
                            </div>
                        )}
                    </>
                )}
            </CommandList>
            {!selected && !query && history.length > 0 && (
                <button
                    type="button"
                    className="mx-4 mb-2 w-fit text-xs text-muted-foreground underline hover:text-foreground"
                    onClick={() => {
                        setHistory([]);
                        setActive("");
                    }}
                >
                    Clear recent subjects
                </button>
            )}
            <div className="border-t px-4 py-2 text-xs text-muted-foreground">
                {selected
                    ? "Backspace to return"
                    : "↑ ↓ to choose · Tab to complete · Enter to open"}
            </div>
        </CommandDialog>
    );
}
