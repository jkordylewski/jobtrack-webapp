<script lang="ts">
  import { onMount } from "svelte";
  import { type Application } from "./types.js";
  import { appState, restoreSession } from "./state.svelte.js";
  import AuthView from "./AuthView.svelte";
  import DashboardView from "./DashboardView.svelte";
  import ProfileView from "./ProfileView.svelte";
  import AccountView from "./AccountView.svelte";
  import AnalysisView from "./AnalysisView.svelte";
  import VerifyEmailView from "./VerifyEmailView.svelte";
  import ResetPasswordView from "./ResetPasswordView.svelte";

  // Which application DashboardView's "Analyze" button opened, and the
  // reverse handoff for AnalysisView's "Edit this application" link --
  // both navigation-scoped values that only matter to these two sibling
  // views, so they live here in the shell rather than in appState.
  let viewedApplication = $state<Application | null>(null);
  let pendingEditApplicationId = $state<string | null>(null);

  onMount(() => {
    // The verification/reset emails link straight to these paths with a
    // token in the query string -- there's no real router, so this is the
    // one place the shell looks at the URL at all, to route into one of
    // those two views instead of the normal session check.
    if (window.location.pathname === "/verify-email") {
      appState.page = "verify-email";
    } else if (window.location.pathname === "/reset-password") {
      appState.page = "reset-password";
    } else {
      void restoreSession();
    }
  });

  function openAnalysis(application: Application) {
    viewedApplication = application;
    appState.page = "analysis";
  }
</script>

<svelte:head>
  <title>
    {appState.page === "dashboard" ? "Dashboard | Jobtrack" : "Sign in | Jobtrack"}
  </title>
</svelte:head>

{#if appState.page === "checking"}
  <main class="dashboard-loading" aria-live="polite">
    <span class="loading-mark" aria-hidden="true"></span>
    <p>Checking your session...</p>
  </main>
{:else if appState.page === "dashboard"}
  <DashboardView
    onAnalyze={openAnalysis}
    editApplicationId={pendingEditApplicationId}
    onEditApplicationConsumed={() => (pendingEditApplicationId = null)}
  />
{:else if appState.page === "profile"}
  <ProfileView />
{:else if appState.page === "account"}
  <AccountView />
{:else if appState.page === "analysis" && viewedApplication}
  <AnalysisView
    application={viewedApplication}
    onEditApplication={(applicationId) => {
      pendingEditApplicationId = applicationId;
      appState.page = "dashboard";
    }}
  />
{:else if appState.page === "auth"}
  <AuthView />
{:else if appState.page === "verify-email"}
  <VerifyEmailView />
{:else if appState.page === "reset-password"}
  <ResetPasswordView />
{/if}
