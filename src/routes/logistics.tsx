import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/logistics")({
  validateSearch: (search: Record<string, unknown>) => ({
    project: (search.project as string) || "",
  }),
  beforeLoad: ({ search }) => {
    throw redirect({
      to: "/portal/logistics",
      search: { project: search.project || "" },
    });
  },
});
