import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderPage } from "@/components/placeholder-page";

export const Route = createFileRoute("/users")({
  component: () => <PlaceholderPage titleKey="nav.users" />,
});
