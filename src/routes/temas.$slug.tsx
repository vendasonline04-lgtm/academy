import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/temas/$slug")({
  component: () => <Navigate to="/dashboard" />,
});
