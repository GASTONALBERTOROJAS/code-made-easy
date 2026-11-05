import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/internals/contracts/")({
  beforeLoad: () => {
    throw redirect({ to: "/internals/pricelists" });
  },
  component: () => null,
});
