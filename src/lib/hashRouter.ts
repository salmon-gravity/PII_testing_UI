export type AppRoute =
  | { name: "run" }
  | { name: "history" }
  | { name: "details"; runId: string }
  | { name: "stats" }
  | { name: "settings" };

export function parseHashRoute(hash: string): AppRoute {
  const normalized = hash.replace(/^#\/?/, "");
  const [first, second] = normalized.split("/");

  if (first === "history" && second) {
    return { name: "details", runId: decodeURIComponent(second) };
  }

  if (first === "history") {
    return { name: "history" };
  }

  if (first === "stats") {
    return { name: "stats" };
  }

  if (first === "settings") {
    return { name: "settings" };
  }

  return { name: "run" };
}

export function routeToHash(route: AppRoute): string {
  switch (route.name) {
    case "history":
      return "#/history";
    case "details":
      return `#/history/${encodeURIComponent(route.runId)}`;
    case "stats":
      return "#/stats";
    case "settings":
      return "#/settings";
    default:
      return "#/run";
  }
}
