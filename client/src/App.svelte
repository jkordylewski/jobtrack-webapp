<script lang="ts">
  import { onMount } from "svelte";

  type AuthScreen = "signin" | "signup";
  type Page = "checking" | "auth" | "dashboard";
  const APPLICATION_STATUSES = [
    "applied",
    "screening",
    "interviewing",
    "offer",
    "rejected",
    "withdrawn",
    "passed",
    "closed",
  ] as const;
  type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

  type User = {
    id: number;
    name: string | null;
    email: string;
  };

  type Application = {
    id: number;
    company: string;
    job_title: string;
    job_url: string;
    status: ApplicationStatus;
  };

  // In dev, Vite serves the frontend on its own port (5173) while the API
  // runs separately on 3000, so requests need an absolute URL. In a
  // production build, Express serves this frontend itself, so the API is
  // same-origin -- a relative (empty) base just works.
  const API_BASE_URL = import.meta.env.DEV ? "http://localhost:3000" : "";

  let page = $state<Page>("checking");
  let screen = $state<AuthScreen>("signin");
  let name = $state("");
  let email = $state("");
  let password = $state("");
  let passwordVisible = $state(false);
  let statusMessage = $state("");
  let dashboardMessage = $state("");
  let applicationMessage = $state("");
  let user = $state<User | null>(null);
  let applications = $state<Application[]>([]);
  let editingApplicationId = $state<number | null>(null);
  let pendingDeleteApplicationId = $state<number | null>(null);
  let deletingApplicationId = $state<number | null>(null);
  let isApplicationFormOpen = $state(false);
  let isSavingApplication = $state(false);
  let company = $state("");
  let jobTitle = $state("");
  let jobUrl = $state("");
  let applicationStatus = $state<ApplicationStatus>("applied");

  async function loadDashboard(): Promise<boolean> {
    const userResponse = await fetch(`${API_BASE_URL}/me`, {
      credentials: "include",
    });

    if (userResponse.status === 401) {
      return false;
    }
    if (!userResponse.ok) {
      throw new Error("Could not load the current user.");
    }

    const applicationsResponse = await fetch(`${API_BASE_URL}/applications`, {
      credentials: "include",
    });

    if (applicationsResponse.status === 401) {
      return false;
    }
    if (!applicationsResponse.ok) {
      throw new Error("Could not load applications.");
    }

    user = await userResponse.json();
    applications = await applicationsResponse.json();
    return true;
  }

  async function restoreSession() {
    try {
      page = (await loadDashboard()) ? "dashboard" : "auth";
    } catch {
      page = "auth";
      statusMessage = "Could not check your session. Make sure the API is running.";
    }
  }

  onMount(() => {
    void restoreSession();
  });

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();

    const isSignup = screen === "signup";
    statusMessage = isSignup ? "Creating account..." : "Signing in...";

    try {
      const response = await fetch(
        `${API_BASE_URL}/${isSignup ? "signup" : "login"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(
            isSignup ? { name, email, password } : { email, password },
          ),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        statusMessage =
          result.error ??
          (isSignup ? "Account creation failed." : "Sign-in failed.");
        return;
      }

      if (!(await loadDashboard())) {
        statusMessage =
          "Authentication succeeded, but your session could not be loaded. Please try again.";
        return;
      }

      password = "";
      page = "dashboard";
    } catch {
      statusMessage =
        "Could not reach the API. Check that the backend is running.";
    }
  }

  async function handleSignOut() {
    dashboardMessage = "";

    try {
      const response = await fetch(`${API_BASE_URL}/logout`, {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok) {
        const result = await response.json();
        dashboardMessage = result.error ?? "Could not sign out. Please try again.";
        return;
      }

      user = null;
      applications = [];
      pendingDeleteApplicationId = null;
      closeApplicationForm();
      password = "";
      passwordVisible = false;
      screen = "signin";
      page = "auth";
      statusMessage = "You have signed out.";
    } catch {
      dashboardMessage = "Could not confirm sign-out. Please try again.";
    }
  }

  function handleSessionExpired() {
    user = null;
    applications = [];
    pendingDeleteApplicationId = null;
    closeApplicationForm();
    password = "";
    passwordVisible = false;
    screen = "signin";
    page = "auth";
    statusMessage = "Your session has expired. Please sign in again.";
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
      const response = await fetch(
        isEditing
          ? `${API_BASE_URL}/applications/${editingApplicationId}`
          : `${API_BASE_URL}/applications`,
        {
          method: isEditing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            company,
            job_title: jobTitle,
            job_url: normalizedJobUrl,
            ...(isEditing ? { status: applicationStatus } : {}),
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
        applications = applications.map((application) =>
          application.id === result.id ? result : application,
        );
      } else {
        applications = [result, ...applications];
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
      const response = await fetch(
        `${API_BASE_URL}/applications/${application.id}`,
        {
          method: "DELETE",
          credentials: "include",
        },
      );

      if (response.status === 401) {
        handleSessionExpired();
        return;
      }

      if (!response.ok) {
        const result = await response.json();
        dashboardMessage =
          result.error ?? "Could not delete this application. Please try again.";
        return;
      }

      applications = applications.filter((item) => item.id !== application.id);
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
    applicationStatus = application.status;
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
    applicationStatus = "applied";
    applicationMessage = "";
  }

  function showScreen(nextScreen: AuthScreen) {
    screen = nextScreen;
    password = "";
    passwordVisible = false;
    statusMessage = "";
  }
</script>

<svelte:head>
  <title>
    {page === "dashboard" ? "Dashboard | Jobtrack" : "Sign in | Jobtrack"}
  </title>
</svelte:head>

{#if page === "checking"}
  <main class="dashboard-loading" aria-live="polite">
    <span class="loading-mark" aria-hidden="true"></span>
    <p>Checking your session...</p>
  </main>
{:else if page === "dashboard"}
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
        <p class="dashboard-user">{user?.name || user?.email}</p>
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
      <h1 id="dashboard-title">Welcome, {user?.name || "there"}.</h1>
      <p>Keep track of your opportunities and what comes next.</p>
    </section>

    <section class="dashboard-applications" aria-labelledby="applications-title">
      <div class="applications-heading">
        <div>
          <p class="dashboard-kicker">STAY ORGANIZED</p>
          <h2 id="applications-title">Your applications</h2>
        </div>
        <div class="applications-actions">
          <span class="application-count">
            {applications.length}
            {applications.length === 1 ? " application" : " applications"}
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
                  {#each APPLICATION_STATUSES as status (status)}
                    <option value={status}>{formatApplicationStatus(status)}</option>
                  {/each}
                </select>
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
          </div>
          <div class="application-form-footer">
            <p class="application-form-message" role="status" aria-live="polite">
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

      {#if applications.length === 0 && !isApplicationFormOpen}
        <div class="empty-applications">
          <span class="empty-icon" aria-hidden="true">↗</span>
          <h3>No applications yet</h3>
          <p>
            When you add a job application, it will show up here. Your next
            opportunity starts with one step.
          </p>
        </div>
      {:else if applications.length > 0}
        <ul class="application-list">
          {#each applications as application (application.id)}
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
                </div>
              </div>
              <div class="application-item-actions">
                <a href={application.job_url} target="_blank" rel="noreferrer">
                  View posting <span aria-hidden="true">↗</span>
                </a>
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
                    disabled={isApplicationFormOpen || deletingApplicationId !== null}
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
                    disabled={isApplicationFormOpen || deletingApplicationId !== null}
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
{:else}
<main class="login-page">
  <div class="login-shell">
    <aside class="brand-panel" aria-label="About Jobtrack">
      <a class="wordmark" href="/" aria-label="Jobtrack home">
        <span class="brand-icon" aria-hidden="true">
          <svg viewBox="0 0 32 32" fill="none">
            <path d="M7 23.5 13.2 17l4.3 4.2L26 11.5" />
            <path d="M19.5 11.5H26V18" />
          </svg>
        </span>
        <span>jobtrack</span>
      </a>

      <div class="brand-copy">
        <p class="eyebrow">YOUR CAREER, IN MOTION</p>
        <h1>Make your next move <span>your best one.</span></h1>
        <p class="brand-description">
          Keep every opportunity organized, stay on top of applications, and
          make the job search feel a little more manageable.
        </p>
      </div>

      <div class="preview-card" aria-hidden="true">
        <div class="preview-heading">
          <div>
            <p class="preview-label">YOUR JOB SEARCH</p>
            <p class="preview-title">Looking good</p>
          </div>
          <span class="preview-badge"><span></span> This week</span>
        </div>
        <div class="preview-chart">
          <div class="chart-lines"><span></span><span></span><span></span></div>
          <div class="chart-bars">
            <span style="--bar-height: 34%"></span>
            <span style="--bar-height: 48%"></span>
            <span style="--bar-height: 42%"></span>
            <span style="--bar-height: 69%"></span>
            <span style="--bar-height: 58%"></span>
            <span style="--bar-height: 83%"></span>
            <span class="bar-current" style="--bar-height: 100%"></span>
          </div>
        </div>
        <div class="preview-footer">
          <span>Applications moving forward</span>
          <strong>+4</strong>
        </div>
      </div>

      <p class="brand-footer">A clearer path to your next opportunity.</p>
    </aside>

    <section class="form-panel" aria-labelledby="welcome-heading">
      <div class="mobile-wordmark" aria-hidden="true">
        <span class="brand-icon">
          <svg viewBox="0 0 32 32" fill="none">
            <path d="M7 23.5 13.2 17l4.3 4.2L26 11.5" />
            <path d="M19.5 11.5H26V18" />
          </svg>
        </span>
        <span>jobtrack</span>
      </div>

      <div class="form-content">
        <p class="form-kicker">
          {screen === "signin" ? "WELCOME BACK" : "GET STARTED"}
        </p>
        <h2 id="welcome-heading">
          {screen === "signin" ? "Sign in to Jobtrack" : "Create your account"}
        </h2>
        <p class="form-intro">
          {screen === "signin"
            ? "Pick up where you left off in your job search."
            : "Create an account to keep your job search organized."}
        </p>

        <form onsubmit={handleSubmit}>
          {#if screen === "signup"}
            <div class="field">
              <label for="name">Name</label>
              <input
                id="name"
                name="name"
                type="text"
                autocomplete="name"
                placeholder="Your name"
                bind:value={name}
                required
              />
            </div>
          {/if}

          <div class="field">
            <label for="email">Email address</label>
            <input
              id="email"
              name="email"
              type="email"
              autocomplete={screen === "signin" ? "username" : "email"}
              placeholder="you@example.com"
              bind:value={email}
              required
            />
          </div>

          <div class="field">
            <div class="password-label">
              <label for="password">Password</label>
            </div>
            <div class="password-input">
              <input
                id="password"
                name="password"
                type={passwordVisible ? "text" : "password"}
                autocomplete={screen === "signin"
                  ? "current-password"
                  : "new-password"}
                placeholder="Enter your password"
                bind:value={password}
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

          <button class="submit-button" type="submit">
            {screen === "signin" ? "Sign in" : "Create account"}
            <span aria-hidden="true">→</span>
          </button>

          <p class="status-message" role="status" aria-live="polite">
            {statusMessage}
          </p>
        </form>

        <p class="signup-prompt">
          {#if screen === "signin"}
            New to Jobtrack?
            <button type="button" onclick={() => showScreen("signup")}
              >Create an account</button
            >
          {:else}
            Already have an account?
            <button type="button" onclick={() => showScreen("signin")}
              >Sign in</button
            >
          {/if}
        </p>
      </div>

      <p class="form-footer">Your job search deserves a little less chaos.</p>
    </section>
  </div>
</main>
{/if}
