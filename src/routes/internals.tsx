import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderPage } from "@/components/placeholder-page";

export const Route = createFileRoute("/internals")({
  component: () => <PlaceholderPage titleKey="nav.internals" />,
});
