<script lang="ts">
  import {
    APPLICATION_STATUSES,
    type ApplicationStatus,
    type Application,
  } from "./types.js";
  import { apiFetch } from "./api.js";
  import { appState, handleSessionExpired } from "./state.svelte.js";

  // viewedApplication (which application analysis is being requested for)
  // still lives in the App.svelte shell for now, since AnalysisView hasn't
  // been extracted yet -- this callback hands the chosen application up to
  // it rather than growing appState with a one-off navigation field.
  //
  // editApplicationId/onEditApplicationConsumed cover the reverse trip: the
  // shell's "Edit this application" link (shown when an analysis has no job
  // description) needs this component's own edit form opened and
  // pre-filled once, right after it mounts. The effect below consumes the
  // id exactly once and tells the parent to clear it, so a later unrelated
  // remount of this component doesn't reopen the form.
  let {
    onAnalyze,
    editApplicationId,
    onEditApplicationConsumed,
  }: {
    onAnalyze: (application: Application) => void;
    editApplicationId: string | null;
    onEditApplicationConsumed: () => void;
  } = $props();

  let dashboardMessage = $state("");
  let applicationMessage = $state("");
  let editingApplicationId = $state<string | null>(null);
  let pendingDeleteApplicationId = $state<string | null>(null);
  let deletingApplicationId = $state<string | null>(null);
  let isApplicationFormOpen = $state(false);
  let isSavingApplication = $state(false);
  let company = $state("");
  let jobTitle = $state("");
  let jobUrl = $state("");
  let jobDescription = $state("");
  let applicationStatus = $state<ApplicationStatus>("considering");
  let applicationAnalyzed = $state(false);

  async function handleSignOut() {
    dashboardMessage = "";

    try {
      const response = await apiFetch("/logout", { method: "POST" });

      if (!response.ok) {
        const result = await response.json();
        dashboardMessage =
          result.error ?? "Could not sign out. Please try again.";
        return;
      }

      appState.user = null;
      appState.applications = [];
      appState.page = "auth";
      appState.statusMessage = "You have signed out.";
    } catch {
      dashboardMessage = "Could not confirm sign-out. Please try again.";
    }
  }

  function normalizeJobUrl(value: string): string | null {
    const input = value.trim();
    const hasHttpProtocol = /^https?:\/\//i.test(input);
    const hasUnsupportedProtocol = /^[a-z][a-z\d+.-]*:\/\//i.test(input);

    if (!input || (hasUnsupportedProtocol && !hasHttpProtocol)) {
      return null;
    }

    try {
      const url = new URL(hasHttpProtocol ? input : `http://${input}`);
      const hasValidHost =
        url.hostname === "localhost" || url.hostname.includes(".");

      if (
        (url.protocol !== "http:" && url.protocol !== "https:") ||
        !hasValidHost ||
        url.username ||
        url.password
      ) {
        return null;
      }

      return url.toString();
    } catch {
      return null;
    }
  }

  function closeApplicationForm() {
    isApplicationFormOpen = false;
    editingApplicationId = null;
    company = "";
    jobTitle = "";
    jobUrl = "";
    jobDescription = "";
    applicationStatus = "considering";
    applicationAnalyzed = false;
    applicationMessage = "";
  }

  async function handleSaveApplication(event: SubmitEvent) {
    event.preventDefault();
    if (isSavingApplication) {
      return;
    }

    const normalizedJobUrl = normalizeJobUrl(jobUrl);
    if (!normalizedJobUrl) {
      applicationMessage =
        "Enter a valid web address, such as example.com/jobs/123.";
      return;
    }

    isSavingApplication = true;
    const isEditing = editingApplicationId !== null;
    applicationMessage = isEditing
      ? "Saving changes..."
      : "Saving application...";

    try {
      const response = await apiFetch(
        isEditing ? `/applications/${editingApplicationId}` : "/applications",
        {
          method: isEditing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            company,
            job_title: jobTitle,
            job_url: normalizedJobUrl,
            job_description: jobDescription,
            ...(isEditing
              ? { status: applicationStatus, analyzed: applicationAnalyzed }
              : {}),
          }),
        },
      );

      if (response.status === 401) {
        handleSessionExpired();
        return;
      }

      const result = await response.json();
      if (!response.ok) {
        applicationMessage =
          result.error ??
          (isEditing
            ? "Could not update this application."
            : "Could not save this application.");
        return;
      }

      if (isEditing) {
        appState.applications = appState.applications.map((application) =>
          application.id === result.id ? result : application,
        );
      } else {
        appState.applications = [result, ...appState.applications];
      }
      closeApplicationForm();
    } catch {
      applicationMessage =
        "Could not reach the API. Check that the backend is running.";
    } finally {
      isSavingApplication = false;
    }
  }

  async function handleDeleteApplication(application: Application) {
    if (deletingApplicationId !== null) {
      return;
    }

    dashboardMessage = "";
    deletingApplicationId = application.id;

    try {
      const response = await apiFetch(`/applications/${application.id}`, {
        method: "DELETE",
      });

      if (response.status === 401) {
        handleSessionExpired();
        return;
      }

      if (!response.ok) {
        const result = await response.json();
        dashboardMessage =
          result.error ??
          "Could not delete this application. Please try again.";
        return;
      }

      appState.applications = appState.applications.filter(
        (item) => item.id !== application.id,
      );
      pendingDeleteApplicationId = null;
    } catch {
      dashboardMessage =
        "Could not reach the API. Check that the backend is running.";
    } finally {
      deletingApplicationId = null;
    }
  }

  function startAddingApplication() {
    dashboardMessage = "";
    pendingDeleteApplicationId = null;
    closeApplicationForm();
    isApplicationFormOpen = true;
  }

  function startEditingApplication(application: Application) {
    dashboardMessage = "";
    pendingDeleteApplicationId = null;
    isApplicationFormOpen = true;
    editingApplicationId = application.id;
    company = application.company;
    jobTitle = application.job_title;
    jobUrl = application.job_url;
    jobDescription = application.job_description || "";
    applicationStatus = application.status;
    applicationAnalyzed = application.analyzed;
    applicationMessage = "";
  }

  function toggleApplicationForm() {
    if (isApplicationFormOpen) {
      closeApplicationForm();
    } else {
      startAddingApplication();
    }
  }

  function formatApplicationStatus(status: ApplicationStatus): string {
    return status.charAt(0).toUpperCase() + status.slice(1);
  }

  $effect(() => {
    if (editApplicationId) {
      const application = appState.applications.find(
        (item) => item.id === editApplicationId,
      );
      if (application) {
        startEditingApplication(application);
      }
      onEditApplicationConsumed();
    }
  });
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
        onclick={() => (appState.page = "profile")}
      >
        Career facts
      </button>
      <button
        class="signout-button"
        type="button"
        onclick={() => (appState.page = "account")}
      >
        Account
      </button>
      <button
        class="signout-button coming-soon"
        type="button"
        disabled
        title="Coming soon"
      >
        Resume
      </button>
      <button class="signout-button" type="button" onclick={handleSignOut}>
        Sign out
      </button>
    </div>
  </header>

  {#if dashboardMessage}
    <p class="dashboard-message" role="alert">{dashboardMessage}</p>
  {/if}

  <section class="dashboard-welcome" aria-labelledby="dashboard-title">
    <p class="dashboard-kicker">YOUR JOB SEARCH, AT A GLANCE</p>
    <h1 id="dashboard-title">Welcome, {appState.user?.name || "there"}.</h1>
    <p>Keep track of your opportunities and what comes next.</p>
  </section>

  <section
    class="dashboard-applications"
    aria-labelledby="applications-title"
  >
    <div class="applications-heading">
      <div>
        <p class="dashboard-kicker">STAY ORGANIZED</p>
        <h2 id="applications-title">Your applications</h2>
      </div>
      <div class="applications-actions">
        <span class="application-count">
          {appState.applications.length}
          {appState.applications.length === 1 ? " application" : " applications"}
        </span>
        <button
          class="add-application-button"
          type="button"
          onclick={toggleApplicationForm}
          disabled={isSavingApplication}
        >
          {#if isApplicationFormOpen}
            Cancel
          {:else}
            <span aria-hidden="true">+</span>
            Add application
          {/if}
        </button>
      </div>
    </div>

    {#if isApplicationFormOpen}
      <form class="application-form" onsubmit={handleSaveApplication}>
        <h3>
          {editingApplicationId === null
            ? "Add a job application"
            : "Edit application"}
        </h3>
        <div class="application-form-fields">
          <div class="field">
            <label for="application-company">Company</label>
            <input
              id="application-company"
              name="company"
              type="text"
              autocomplete="organization"
              bind:value={company}
              required
            />
          </div>
          <div class="field">
            <label for="application-job-title">Job title</label>
            <input
              id="application-job-title"
              name="job_title"
              type="text"
              autocomplete="organization-title"
              bind:value={jobTitle}
              required
            />
          </div>
          {#if editingApplicationId !== null}
            <div class="field">
              <label for="application-status">Status</label>
              <select
                id="application-status"
                name="status"
                bind:value={applicationStatus}
                required
              >
                {#each APPLICATION_STATUSES as status}
                  <option value={status}>
                    {formatApplicationStatus(status)}
                  </option>
                {/each}
              </select>
            </div>
            <div class="field analyzed-field">
              <label for="application-analyzed">
                <input
                  id="application-analyzed"
                  name="analyzed"
                  type="checkbox"
                  bind:checked={applicationAnalyzed}
                />
                Analyzed
              </label>
            </div>
          {/if}
          <div class="field application-url-field">
            <label for="application-job-url">Job posting URL</label>
            <input
              id="application-job-url"
              name="job_url"
              type="text"
              inputmode="url"
              autocomplete="url"
              autocapitalize="off"
              spellcheck={false}
              placeholder="https://example.com/jobs/123"
              aria-describedby="application-url-hint"
              bind:value={jobUrl}
              required
            />
            <p class="field-hint" id="application-url-hint">
              You can omit http://; we'll add it when saving.
            </p>
          </div>
          <div class="field application-url-field">
            <label for="application-job-description">Job Description</label>
            <textarea
              id="application-job-description"
              name="job_description"
              autocapitalize="off"
              spellcheck={false}
              placeholder="Enter job description here..."
              aria-describedby="application-description-hint"
              bind:value={jobDescription}></textarea>
            <p class="field-hint" id="application-description-hint">
              Enter the job description for this application.
            </p>
          </div>
        </div>
        <div class="application-form-footer">
          <p
            class="application-form-message"
            role="status"
            aria-live="polite"
          >
            {applicationMessage}
          </p>
          <button
            class="save-application-button"
            type="submit"
            disabled={isSavingApplication}
          >
            {isSavingApplication
              ? "Saving..."
              : editingApplicationId === null
                ? "Save application"
                : "Save changes"}
          </button>
        </div>
      </form>
    {/if}

    {#if appState.applications.length === 0 && !isApplicationFormOpen}
      <div class="empty-applications">
        <span class="empty-icon" aria-hidden="true">↗</span>
        <h3>No applications yet</h3>
        <p>
          When you add a job application, it will show up here. Your next
          opportunity starts with one step.
        </p>
      </div>
    {:else if appState.applications.length > 0 && !editingApplicationId}
      <ul class="application-list">
        {#each appState.applications as application (application.id)}
          <li class="application-item">
            <span class="application-mark" aria-hidden="true">
              {application.company.slice(0, 1).toUpperCase()}
            </span>
            <div class="application-details">
              <h3>{application.job_title}</h3>
              <div class="application-meta">
                <p>{application.company}</p>
                <span
                  class="application-status"
                  data-status={application.status}
                >
                  {formatApplicationStatus(application.status)}
                </span>
                <span
                  class="application-status"
                  data-analyzed={application.analyzed}
                >
                  {application.analyzed ? "Analyzed" : "Not analyzed"}
                </span>
              </div>
            </div>
            <div class="application-item-actions">
              <a href={application.job_url} target="_blank" rel="noreferrer">
                View posting <span aria-hidden="true">↗</span>
              </a>
              <button
                class="edit-application-button"
                type="button"
                onclick={() => onAnalyze(application)}
              >
                Analyze
              </button>
              {#if pendingDeleteApplicationId === application.id}
                <div
                  class="delete-confirmation"
                  role="group"
                  aria-label={`Confirm deleting ${application.job_title} at ${application.company}`}
                >
                  <span>Delete?</span>
                  <button
                    class="confirm-delete-button"
                    type="button"
                    onclick={() => handleDeleteApplication(application)}
                    disabled={deletingApplicationId !== null}
                  >
                    {deletingApplicationId === application.id
                      ? "Deleting..."
                      : "Confirm"}
                  </button>
                  <button
                    class="cancel-delete-button"
                    type="button"
                    onclick={() => (pendingDeleteApplicationId = null)}
                    disabled={deletingApplicationId !== null}
                  >
                    Cancel
                  </button>
                </div>
              {:else}
                <button
                  class="edit-application-button"
                  type="button"
                  aria-label={`Edit ${application.job_title} at ${application.company}`}
                  onclick={() => startEditingApplication(application)}
                  disabled={isApplicationFormOpen ||
                    deletingApplicationId !== null}
                >
                  Edit
                </button>
                <button
                  class="delete-application-button"
                  type="button"
                  aria-label={`Delete ${application.job_title} at ${application.company}`}
                  onclick={() => {
                    dashboardMessage = "";
                    pendingDeleteApplicationId = application.id;
                  }}
                  disabled={isApplicationFormOpen ||
                    deletingApplicationId !== null}
                >
                  Delete
                </button>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</main>

<style>
  .analyzed-field label {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
  }

  .analyzed-field input {
    width: auto;
  }
</style>
