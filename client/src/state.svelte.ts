// Shared reactive state, Svelte 5 style: a single $state-wrapped object,
// exported and mutated in place (never reassigned) so every importer sees
// the same live state without prop-drilling or a classic store's
// writable/subscribe API. Only what genuinely crosses view boundaries
// lives here -- everything else (form fields, per-view loading/message
// state) stays local to whichever view owns it, and gets reset for free
// when Svelte unmounts that view (switching `page` away from it).
import type { Page, User, Application } from "./types.js";
import { apiFetch } from "./api.js";

export const appState = $state<{
  page: Page;
  user: User | null;
  applications: Application[];
  statusMessage: string;
}>({
  page: "checking",
  user: null,
  applications: [],
  statusMessage: "",
});

export async function loadDashboard(): Promise<boolean> {
  const userResponse = await apiFetch("/me");

  if (userResponse.status === 401) {
    return false;
  }
  if (!userResponse.ok) {
    throw new Error("Could not load the current user.");
  }

  const applicationsResponse = await apiFetch("/applications");

  if (applicationsResponse.status === 401) {
    return false;
  }
  if (!applicationsResponse.ok) {
    throw new Error("Could not load applications.");
  }

  appState.user = await userResponse.json();
  appState.applications = await applicationsResponse.json();
  return true;
}

export async function restoreSession() {
  try {
    appState.page = (await loadDashboard()) ? "dashboard" : "auth";
  } catch {
    appState.page = "auth";
    appState.statusMessage =
      "Could not check your session. Make sure the API is running.";
  }
}

// Only resets the state shared across views -- any view-local state
// (form fields, timers, etc.) is reset for free when Svelte unmounts
// that view as `page` flips away from it.
export function handleSessionExpired() {
  appState.user = null;
  appState.applications = [];
  appState.page = "auth";
  appState.statusMessage = "Your session has expired. Please sign in again.";
}
