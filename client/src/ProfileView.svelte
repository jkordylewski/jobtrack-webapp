<script lang="ts">
  import { apiFetch } from "./api.js";
  import { appState, handleSessionExpired } from "./state.svelte.js";

  // Seeded from shared state once, at creation -- this component is
  // unmounted/remounted fresh each time appState.page moves away from and
  // back to "profile", so there's no separate "open profile" step needed
  // to pre-populate this.
  let savedCareerFacts = appState.user?.career_facts ?? "";
  let careerFacts = $state(savedCareerFacts);
  let careerFactsMessage = $state("");
  let isSavingCareerFacts = $state(false);

  function handleCancel() {
    careerFacts = savedCareerFacts;
    careerFactsMessage = "";
  }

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
      // Same as before this extraction: sign-out failures here aren't
      // surfaced anywhere, since nothing renders a message on this page.
    }
  }

  async function handleSaveCareerFacts(event: SubmitEvent) {
    event.preventDefault();
    if (isSavingCareerFacts) {
      return;
    }

    isSavingCareerFacts = true;
    careerFactsMessage = "Saving...";

    try {
      const response = await apiFetch("/me", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ career_facts: careerFacts }),
      });

      if (response.status === 401) {
        handleSessionExpired();
        return;
      }

      const result = await response.json();
      if (!response.ok) {
        careerFactsMessage =
          result.error ?? "Could not save your career facts.";
        return;
      }

      appState.user = result;
      savedCareerFacts = careerFacts;
      careerFactsMessage = "Saved.";
    } catch {
      careerFactsMessage =
        "Could not reach the API. Check that the backend is running.";
    } finally {
      isSavingCareerFacts = false;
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

  <section class="dashboard-welcome" aria-labelledby="profile-title">
    <p class="dashboard-kicker">YOUR BACKGROUND</p>
    <h1 id="profile-title">Career facts</h1>
    <p>
      Paste your resume, skills, and experience here. This is what your
      applications get matched against.
    </p>
  </section>

  <section class="dashboard-applications" aria-labelledby="profile-form-title">
    <form onsubmit={handleSaveCareerFacts}>
      <div class="field">
        <label for="career-facts" id="profile-form-title">
          Career facts
        </label>
        <textarea
          id="career-facts"
          name="career_facts"
          placeholder="e.g. 5 years as a frontend engineer, React, TypeScript..."
          bind:value={careerFacts}
          style="height: 320px;"
        ></textarea>
      </div>
      <div class="application-form-footer">
        <p
          class="application-form-message"
          role="status"
          aria-live="polite"
        >
          {careerFactsMessage}
        </p>
        <div class="profile-form-actions">
          <button
            class="save-application-button"
            type="submit"
            disabled={isSavingCareerFacts}
          >
            {isSavingCareerFacts ? "Saving..." : "Save"}
          </button>
          <button
            class="signout-button"
            type="button"
            disabled={isSavingCareerFacts}
            onclick={handleCancel}
          >
            Cancel
          </button>
        </div>
      </div>
    </form>
  </section>
</main>

<style>
  .profile-form-actions {
    display: flex;
    gap: 10px;
  }
</style>
