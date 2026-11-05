import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/internals/contracts/$id")({
  beforeLoad: () => {
    throw redirect({ to: "/internals/pricelists" });
  },
  component: () => null,
});
