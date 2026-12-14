<script lang="ts">
  import { apiFetch } from "./api.js";
  import { appState } from "./state.svelte.js";

  const token = new URLSearchParams(window.location.search).get("token");

  let newPassword = $state("");
  let passwordVisible = $state(false);
  let isSaving = $state(false);
  let succeeded = $state(false);
  let message = $state(token ? "" : "This password reset link is invalid.");

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!token || isSaving) {
      return;
    }

    isSaving = true;
    message = "Saving...";

    try {
      const response = await apiFetch("/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });

      const result = await response.json();

      if (!response.ok) {
        message = result.error ?? "Could not reset your password.";
        return;
      }

      succeeded = true;
      message = "Your password has been reset. You can now sign in.";
    } catch {
      message = "Could not reach the API. Check that the backend is running.";
    } finally {
      isSaving = false;
    }
  }
</script>

<main class="dashboard-loading">
  <div class="reset-password-card">
    <h1>Reset your password</h1>

    {#if token && !succeeded}
      <form onsubmit={handleSubmit}>
        <div class="field">
          <label for="new-password">New password</label>
          <div class="password-input">
            <input
              id="new-password"
              name="new-password"
              type={passwordVisible ? "text" : "password"}
              autocomplete="new-password"
              placeholder="Enter a new password"
              bind:value={newPassword}
              required
            />
            <button
              class="visibility-toggle"
              type="button"
              aria-label={passwordVisible ? "Hide password" : "Show password"}
              aria-pressed={passwordVisible}
              onclick={() => (passwordVisible = !passwordVisible)}
            >
              {passwordVisible ? "Hide" : "Show"}
            </button>
          </div>
        </div>
        <button class="save-application-button" type="submit" disabled={isSaving}>
          {isSaving ? "Saving..." : "Reset password"}
        </button>
      </form>
    {/if}

    <p class="application-form-message" role="status" aria-live="polite">
      {message}
    </p>

    {#if succeeded || !token}
      <button
        class="signout-button"
        type="button"
        onclick={() => (appState.page = "auth")}
      >
        Go to sign in
      </button>
    {/if}
  </div>
</main>

<style>
  .reset-password-card {
    width: min(360px, 90vw);
    text-align: left;
  }

  .reset-password-card h1 {
    margin: 0 0 16px;
    font-size: 18px;
    color: #17251f;
  }
</style>
