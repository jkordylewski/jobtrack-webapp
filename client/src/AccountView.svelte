<script lang="ts">
  import { apiFetch } from "./api.js";
  import { appState, handleSessionExpired } from "./state.svelte.js";

  let savedName = appState.user?.name ?? "";
  let name = $state(savedName);
  let nameMessage = $state("");
  let isSavingName = $state(false);

  let currentPassword = $state("");
  let newPassword = $state("");
  let currentPasswordVisible = $state(false);
  let newPasswordVisible = $state(false);
  let passwordMessage = $state("");
  let isChangingPassword = $state(false);

  async function handleSignOut() {
    try {
      const response = await apiFetch("/logout", { method: "POST" });

      if (!response.ok) {
        return;
      }

      appState.user = null;
      appState.applications = [];
      appState.page = "auth";
      appState.statusMessage = "You have signed out.";
    } catch {
      // Same as the other views: sign-out failures here aren't surfaced
      // anywhere, since nothing renders a message on this page.
    }
  }

  function handleCancelName() {
    name = savedName;
    nameMessage = "";
  }

  async function handleSaveName(event: SubmitEvent) {
    event.preventDefault();
    if (isSavingName) {
      return;
    }

    isSavingName = true;
    nameMessage = "Saving...";

    try {
      const response = await apiFetch("/me", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });

      if (response.status === 401) {
        handleSessionExpired();
        return;
      }

      const result = await response.json();
      if (!response.ok) {
        nameMessage = result.error ?? "Could not save your name.";
        return;
      }

      appState.user = result;
      savedName = name;
      nameMessage = "Saved.";
    } catch {
      nameMessage = "Could not reach the API. Check that the backend is running.";
    } finally {
      isSavingName = false;
    }
  }

  async function handleChangePassword(event: SubmitEvent) {
    event.preventDefault();
    if (isChangingPassword) {
      return;
    }

    isChangingPassword = true;
    passwordMessage = "Saving...";

    try {
      const response = await apiFetch("/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const result = await response.json();

      // A 401 here means either "wrong current password" or "session
      // expired" (requireAuth) -- /change-password's own body is the only
      // way to tell them apart, since both use the same status code.
      if (response.status === 401) {
        if (result.error === "current password is incorrect") {
          passwordMessage = result.error;
          return;
        }
        handleSessionExpired();
        return;
      }

      if (!response.ok) {
        passwordMessage = result.error ?? "Could not change your password.";
        return;
      }

      currentPassword = "";
      newPassword = "";
      passwordMessage = "Password changed.";
    } catch {
      passwordMessage =
        "Could not reach the API. Check that the backend is running.";
    } finally {
      isChangingPassword = false;
    }
  }
</script>

<main class="dashboard-page">
  <header class="dashboard-header">
    <a class="dashboard-wordmark" href="/" aria-label="Jobtrack home">
      <span class="brand-icon" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          <path d="M7 23.5 13.2 17l4.3 4.2L26 11.5" />
          <path d="M19.5 11.5H26V18" />
        </svg>
      </span>
      <span>jobtrack</span>
    </a>
    <div class="dashboard-account">
      <p class="dashboard-user">{appState.user?.name || appState.user?.email}</p>
      <button
        class="signout-button"
        type="button"
        onclick={() => (appState.page = "dashboard")}
      >
        Back to dashboard
      </button>
      <button class="signout-button" type="button" onclick={handleSignOut}>
        Sign out
      </button>
    </div>
  </header>

  <section class="dashboard-welcome" aria-labelledby="account-title">
    <p class="dashboard-kicker">YOUR ACCOUNT</p>
    <h1 id="account-title">Account settings</h1>
    <p>Update your name or change your password.</p>
  </section>

  <section
    class="dashboard-applications account-section"
    aria-labelledby="account-name-title"
  >
    <div class="applications-heading">
      <div>
        <p class="dashboard-kicker">PROFILE</p>
        <h2 id="account-name-title">Name</h2>
      </div>
    </div>
    <form onsubmit={handleSaveName}>
      <div class="field">
        <label for="account-name">Name</label>
        <input id="account-name" name="name" type="text" bind:value={name} required />
      </div>
      <div class="application-form-footer">
        <p class="application-form-message" role="status" aria-live="polite">
          {nameMessage}
        </p>
        <div class="account-form-actions">
          <button
            class="save-application-button"
            type="submit"
            disabled={isSavingName}
          >
            {isSavingName ? "Saving..." : "Save"}
          </button>
          <button
            class="signout-button"
            type="button"
            disabled={isSavingName}
            onclick={handleCancelName}
          >
            Cancel
          </button>
        </div>
      </div>
    </form>
  </section>

  <section
    class="dashboard-applications account-section"
    aria-labelledby="account-password-title"
  >
    <div class="applications-heading">
      <div>
        <p class="dashboard-kicker">SECURITY</p>
        <h2 id="account-password-title">Change password</h2>
      </div>
    </div>
    <form onsubmit={handleChangePassword}>
      <div class="field">
        <div class="password-label">
          <label for="current-password">Current password</label>
        </div>
        <div class="password-input">
          <input
            id="current-password"
            name="current-password"
            type={currentPasswordVisible ? "text" : "password"}
            autocomplete="current-password"
            placeholder="Enter your current password"
            bind:value={currentPassword}
            required
          />
          <button
            class="visibility-toggle"
            type="button"
            aria-label={currentPasswordVisible ? "Hide password" : "Show password"}
            aria-pressed={currentPasswordVisible}
            onclick={() => (currentPasswordVisible = !currentPasswordVisible)}
          >
            {currentPasswordVisible ? "Hide" : "Show"}
          </button>
        </div>
      </div>

      <div class="field">
        <div class="password-label">
          <label for="new-password">New password</label>
        </div>
        <div class="password-input">
          <input
            id="new-password"
            name="new-password"
            type={newPasswordVisible ? "text" : "password"}
            autocomplete="new-password"
            placeholder="Enter a new password"
            bind:value={newPassword}
            required
          />
          <button
            class="visibility-toggle"
            type="button"
            aria-label={newPasswordVisible ? "Hide password" : "Show password"}
            aria-pressed={newPasswordVisible}
            onclick={() => (newPasswordVisible = !newPasswordVisible)}
          >
            {newPasswordVisible ? "Hide" : "Show"}
          </button>
        </div>
      </div>

      <div class="application-form-footer">
        <p class="application-form-message" role="status" aria-live="polite">
          {passwordMessage}
        </p>
        <button
          class="save-application-button"
          type="submit"
          disabled={isChangingPassword}
        >
          {isChangingPassword ? "Saving..." : "Change password"}
        </button>
      </div>
    </form>
  </section>

  <section
    class="dashboard-applications account-section"
    aria-labelledby="account-delete-title"
  >
    <div class="applications-heading">
      <div>
        <p class="dashboard-kicker">DANGER ZONE</p>
        <h2 id="account-delete-title">Delete account</h2>
      </div>
    </div>
    <p class="field-hint">
      Permanently delete your account and all of your data, including your
      applications and career facts. This can't be undone. Not available
      yet.
    </p>
    <button
      class="delete-account-button"
      type="button"
      disabled
      title="Coming soon"
    >
      Delete account
    </button>
  </section>
</main>

<style>
  .account-form-actions {
    display: flex;
    gap: 10px;
  }

  .account-section + .account-section {
    margin-top: 32px;
  }

  .delete-account-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 38px;
    margin-top: 16px;
    padding: 0 14px;
    border: 1px solid #9a4c44;
    border-radius: 8px;
    background: transparent;
    color: #9a4c44;
    cursor: pointer;
    font: inherit;
    font-size: 11px;
    font-weight: 650;
  }

  .delete-account-button:hover:not(:disabled) {
    background: #fff1ef;
    color: #7d332c;
  }

  .delete-account-button:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
</style>
