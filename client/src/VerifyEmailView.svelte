<script lang="ts">
  import { onMount } from "svelte";
  import { apiFetch } from "./api.js";
  import { appState, loadDashboard } from "./state.svelte.js";

  let message = $state("Verifying your email...");
  let failed = $state(false);

  onMount(async () => {
    const token = new URLSearchParams(window.location.search).get("token");

    if (!token) {
      message = "This verification link is invalid.";
      failed = true;
      return;
    }

    try {
      const response = await apiFetch("/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });

      const result = await response.json();

      if (!response.ok) {
        message = result.error ?? "Could not verify your email.";
        failed = true;
        return;
      }

      // A successful verification also logs the user in server-side
      // (see src/app.ts's /verify-email handler), so this can go
      // straight to the dashboard instead of back to sign-in.
      if (!(await loadDashboard())) {
        message =
          "Your email was verified, but your session could not be loaded. Please sign in.";
        failed = true;
        return;
      }

      appState.page = "dashboard";
    } catch {
      message = "Could not reach the API. Check that the backend is running.";
      failed = true;
    }
  });
</script>

<main class="dashboard-loading">
  {#if !failed}
    <span class="loading-mark" aria-hidden="true"></span>
  {/if}
  <p>{message}</p>
  {#if failed}
    <button
      class="signout-button"
      type="button"
      onclick={() => (appState.page = "auth")}
    >
      Go to sign in
    </button>
  {/if}
</main>
