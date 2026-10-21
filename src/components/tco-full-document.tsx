import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ChevronDown, FileText, Loader2, MinusCircle, Search, StickyNote } from "lucide-react";
import { getProjectTcoFull, type TcoFullItem, type TcoFullSection } from "@/functions/tco";

interface TcoFullDocumentViewProps {
  projectName: string;
  projectKey?: string;
  /** File currently linked to the project (shown as source reference) */
  sourceFile?: string | null;
}

function itemMatches(item: TcoFullItem, q: string): boolean {
  if (!q) return true;
  const hay = `${item.name} ${item.info} ${item.lines.join(" ")}`.toLowerCase();
  return hay.includes(q);
}

/**
 * Complete, section-by-section rendering of the project's TCO (Word) document:
 * every selected option (YES), every discarded option (NO), every free-text annotation
 * and every filled configuration field, so buyers never have to open the .docx.
 */
export function TcoFullDocumentView({ projectName, projectKey, sourceFile }: TcoFullDocumentViewProps) {
  const [search, setSearch] = useState<string>("");
  const [showNo, setShowNo] = useState<boolean>(true);
  const [onlyYes, setOnlyYes] = useState<boolean>(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["tco-full", projectName, projectKey ?? ""],
    queryFn: () => getProjectTcoFull({ data: { projectName, projectKey } }),
    staleTime: 5 * 60 * 1000,
  });

  const q = search.trim().toLowerCase();

  const stats = useMemo(() => {
    let yes = 0;
    let no = 0;
    let notes = 0;
    for (const s of data?.sections ?? []) {
      notes += s.notes.length;
      for (const i of s.items) {
        if (i.status === "YES") yes++;
        else if (i.status === "NO") no++;
        if (i.lines.some((l) => l.toLowerCase().startsWith("comment"))) notes++;
      }
    }
    return { yes, no, notes };
  }, [data]);

  const visible: TcoFullSection[] = useMemo(() => {
    return (data?.sections ?? [])
      .map((s) => {
        const items = s.items.filter((i) => {
          if (onlyYes && i.status !== "YES") return false;
          if (!showNo && i.status === "NO") return false;
          return itemMatches(i, q);
        });
        const notes = onlyYes ? [] : s.notes.filter((n) => !q || n.toLowerCase().includes(q));
        return { ...s, items, notes };
      })
      .filter((s) => s.items.length > 0 || s.notes.length > 0);
  }, [data, q, showNo, onlyYes]);

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground p-4">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading complete TCO document...
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground">
        No TCO document is linked to this project yet.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-background/80 overflow-hidden" id="tco-full-document">
      <div className="p-4 border-b border-border bg-muted/30 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-bold">Complete TCO Document (all sections, YES options &amp; annotations)</h3>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-semibold">
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/30">
              {stats.yes} YES
            </span>
            <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-border">
              {stats.no} NO
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/30">
              {stats.notes} notes
            </span>
          </div>
        </div>
        <p className="text-[10px] text-muted-foreground font-mono truncate" title={sourceFile || data.file}>
          Source: {sourceFile || data.file}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              id="tco-full-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search any TCO field (ice, Winergy, CSA, lift, 60 Hz...)"
              className="w-full h-8 pl-8 pr-2 rounded-lg border border-border bg-background text-xs outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <button
            type="button"
            id="tco-full-only-yes"
            onClick={() => setOnlyYes((v) => !v)}
            className={`h-8 px-3 rounded-lg border text-[11px] font-semibold transition-colors ${
              onlyYes
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-700"
                : "bg-background border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            Only YES
          </button>
          <button
            type="button"
            id="tco-full-show-no"
            onClick={() => setShowNo((v) => !v)}
            className={`h-8 px-3 rounded-lg border text-[11px] font-semibold transition-colors ${
              showNo
                ? "bg-background border-border text-foreground"
                : "bg-muted border-border text-muted-foreground"
            }`}
          >
            {showNo ? "Hide NO options" : "Show NO options"}
          </button>
        </div>
      </div>

      <div className="divide-y divide-border">
        {visible.length === 0 && (
          <div className="p-4 text-xs text-muted-foreground">No TCO field matches the current filter.</div>
        )}
        {visible.map((section, idx) => {
          const yesCount = section.items.filter((i) => i.status === "YES").length;
          return (
            <details
              key={`${section.title}-${idx}`}
              open={Boolean(q) || yesCount > 0 || section.notes.length > 0 || !section.isOptions}
              className="group"
            >
              <summary className="flex items-center justify-between gap-2 px-4 py-2.5 cursor-pointer select-none hover:bg-muted/40 list-none">
                <span className="text-xs font-bold uppercase tracking-wide text-foreground">{section.title}</span>
                <span className="flex items-center gap-2 text-[10px] text-muted-foreground">
                  {yesCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 font-semibold">
                      {yesCount} YES
                    </span>
                  )}
                  <span>{section.items.length} fields</span>
                  <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                </span>
              </summary>
              <div className="px-4 pb-3 space-y-2">
                {section.notes.map((n, i) => (
                  <div
                    key={`note-${i}`}
                    className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 text-[11px] text-amber-800 dark:text-amber-300"
                  >
                    <StickyNote className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>{n}</span>
                  </div>
                ))}
                {section.items.map((item, i) => (
                  <div
                    key={`${item.name}-${i}`}
                    className={`rounded-lg border p-2.5 ${
                      item.status === "YES"
                        ? "border-emerald-500/30 bg-emerald-500/5"
                        : item.status === "NO"
                          ? "border-border bg-muted/30 opacity-80"
                          : "border-border bg-background"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {item.status === "YES" && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />}
                      {item.status === "NO" && <MinusCircle className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-foreground">{item.name}</span>
                          {item.status && (
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                item.status === "YES"
                                  ? "bg-emerald-600 text-white"
                                  : item.status === "NO"
                                    ? "bg-muted-foreground/20 text-muted-foreground"
                                    : "bg-amber-500/20 text-amber-700"
                              }`}
                            >
                              {item.status}
                            </span>
                          )}
                        </div>
                        {item.info && <p className="text-[10px] text-muted-foreground mt-0.5 break-words">{item.info}</p>}
                        {item.lines.map((l, k) => (
                          <p
                            key={k}
                            className={`text-[11px] mt-1 break-words ${
                              l.toLowerCase().startsWith("comment")
                                ? "text-amber-800 dark:text-amber-300 font-medium"
                                : "text-foreground/90"
                            }`}
                          >
                            {l}
                          </p>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}
