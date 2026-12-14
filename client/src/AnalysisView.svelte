<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { Application, FitTag, Analysis } from "./types.js";
  import { apiFetch } from "./api.js";
  import { appState, handleSessionExpired } from "./state.svelte.js";

  // "Edit this application" (shown when an analysis has no job description)
  // needs DashboardView's edit form opened once it navigates back -- that
  // handoff still goes through the shell, the same way DashboardView's own
  // editApplicationId prop works. Everything else here is local.
  let {
    application,
    onEditApplication,
  }: {
    application: Application;
    onEditApplication: (applicationId: string) => void;
  } = $props();

  let analyses = $state<Analysis[]>([]);
  let isRequestingAnalysis = $state(false);
  let analysisMessage = $state("");
  // Not $state -- this is a timer handle, not UI data. Reassigning it
  // shouldn't trigger a re-render.
  let pollTimeoutId: ReturnType<typeof setTimeout> | null = null;

  function clearAnalysisPoll() {
    if (pollTimeoutId) {
      clearTimeout(pollTimeoutId);
      pollTimeoutId = null;
    }
  }

  // A plain setTimeout isn't tied to this component's lifecycle the way
  // the DOM/state it touches is -- unmounting alone wouldn't cancel a
  // pending poll, so it's cancelled explicitly on destroy instead.
  onDestroy(() => clearAnalysisPoll());

  function schedulePoll(applicationId: string) {
    clearAnalysisPoll();
    pollTimeoutId = setTimeout(() => {
      void loadAnalyses(applicationId);
    }, 3000);
  }

  async function loadAnalyses(applicationId: string) {
    try {
      const response = await apiFetch(
        `/applications/${applicationId}/analyses`,
      );

      if (response.status === 401) {
        handleSessionExpired();
        return;
      }
      if (!response.ok) {
        analysisMessage = "Could not load analyses for this application.";
        return;
      }

      analyses = await response.json();
      if (analyses[0]?.status === "pending") {
        schedulePoll(applicationId);
      }
    } catch {
      analysisMessage =
        "Could not reach the API. Check that the backend is running.";
    }
  }

  onMount(() => {
    void loadAnalyses(application.id);
  });

  async function handleRequestAnalysis() {
    if (isRequestingAnalysis) {
      return;
    }

    isRequestingAnalysis = true;
    analysisMessage = "Starting analysis...";

    try {
      const response = await apiFetch(
        `/applications/${application.id}/analyze`,
        { method: "POST" },
      );

      if (response.status === 401) {
        handleSessionExpired();
        return;
      }

      const result = await response.json();
      if (!response.ok) {
        analysisMessage = result.error ?? "Could not start analysis.";
        return;
      }

      analysisMessage = "";
      analyses = [result, ...analyses];
      schedulePoll(application.id);
    } catch {
      analysisMessage =
        "Could not reach the API. Check that the backend is running.";
    } finally {
      isRequestingAnalysis = false;
    }
  }

  function formatFitTag(fitTag: FitTag): string {
    return fitTag
      .split("_")
      .map((word) => word[0].toUpperCase() + word.slice(1))
      .join(" ");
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

  <section class="dashboard-welcome" aria-labelledby="analysis-title">
    <p class="dashboard-kicker">JOB FIT</p>
    <h1 id="analysis-title">
      {application.job_title} at {application.company}
    </h1>
    <p>Compares this job's description against your career facts.</p>

    {#if !appState.user?.career_facts}
      <p class="dashboard-message" role="alert">
        You haven't added any career facts yet, so analysis isn't
        available.
        <button
          class="edit-application-button analysis-fix-button"
          type="button"
          onclick={() => (appState.page = "profile")}
        >
          Add career facts
        </button>
      </p>
    {:else if !application.job_description}
      <p class="dashboard-message" role="alert">
        This application has no job description saved, so analysis
        isn't available.
        <button
          class="edit-application-button analysis-fix-button"
          type="button"
          onclick={() => onEditApplication(application.id)}
        >
          Edit this application
        </button>
      </p>
    {/if}
  </section>

  <section
    class="dashboard-applications"
    aria-labelledby="analysis-results-title"
  >
    <div class="applications-heading">
      <div>
        <p class="dashboard-kicker">RESULTS</p>
        <h2 id="analysis-results-title">Analysis history</h2>
      </div>
      <button
        class="add-application-button"
        class:unavailable={!appState.user?.career_facts ||
          !application.job_description}
        type="button"
        onclick={handleRequestAnalysis}
        disabled={isRequestingAnalysis ||
          !appState.user?.career_facts ||
          !application.job_description}
      >
        {isRequestingAnalysis ? "Starting..." : "Run new analysis"}
      </button>
    </div>

    {#if analysisMessage}
      <p class="dashboard-message" role="alert">{analysisMessage}</p>
    {/if}

    {#if analyses.length === 0}
      <div class="empty-applications">
        <span class="empty-icon" aria-hidden="true">↗</span>
        <h3>No analyses yet</h3>
        <p>Run your first analysis to see how you match up.</p>
      </div>
    {:else}
      <ul class="application-list">
        {#each analyses as analysis (analysis.id)}
          <li class="application-item analysis-item">
            <div class="analysis-item-header">
              <span
                class="application-status"
                data-status={analysis.status}
              >
                {analysis.status}
              </span>
              {#if analysis.fit_tag}
                <span class="application-status" data-status="applied">
                  {formatFitTag(analysis.fit_tag)}
                </span>
              {/if}
              {#if analysis.coverage_pct !== null}
                <span class="field-hint"
                  >Evidence coverage: {analysis.coverage_pct}%</span
                >
              {/if}
              {#if analysis.ats_pct !== null}
                <span class="field-hint"
                  >Keyword match: {analysis.ats_pct}%</span
                >
              {/if}
            </div>

            {#if analysis.status === "pending"}
              <p class="field-hint">Analyzing... this usually takes a few seconds.</p>
            {:else if analysis.status === "failed"}
              <p class="field-hint">{analysis.error_message}</p>
            {:else if analysis.status === "completed"}
              {#if analysis.gap_summary}
                <p>{analysis.gap_summary}</p>
              {/if}

              {#if analysis.coverage_table && analysis.coverage_table.length > 0}
                <div class="analysis-coverage-table">
                  {#each analysis.coverage_table as row}
                    <div
                      class="analysis-coverage-row"
                      data-strength={row.strength}
                    >
                      <strong>{row.requirement}</strong>
                      <span>{row.evidence}</span>
                    </div>
                  {/each}
                </div>
              {/if}

              {#if analysis.talking_points && analysis.talking_points.length > 0}
                <div class="field">
                  <label for={`talking-points-${analysis.id}`}
                    >Talking points</label
                  >
                  <ul id={`talking-points-${analysis.id}`}>
                    {#each analysis.talking_points as point}
                      <li>{point}</li>
                    {/each}
                  </ul>
                </div>
              {/if}

              {#if analysis.ats_missing && analysis.ats_missing.length > 0}
                <p class="field-hint">
                  Missing keywords: {analysis.ats_missing.join(", ")}
                </p>
              {/if}
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</main>
