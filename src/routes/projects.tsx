import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderPage } from "@/components/placeholder-page";

export const Route = createFileRoute("/projects")({
  component: () => <PlaceholderPage titleKey="nav.projects" />,
});
