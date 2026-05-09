import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderPage } from "@/components/placeholder-page";

export const Route = createFileRoute("/steel")({
  component: () => <PlaceholderPage titleKey="nav.steel" />,
});
