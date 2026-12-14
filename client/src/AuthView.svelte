<script lang="ts">
  import type { AuthScreen } from "./types.js";
  import { apiFetch } from "./api.js";
  import { appState, loadDashboard } from "./state.svelte.js";

  let screen = $state<AuthScreen>("signin");
  let name = $state("");
  let email = $state("");
  let password = $state("");
  let passwordVisible = $state(false);
  let forgotPasswordEmail = $state("");
  let isSendingResetEmail = $state(false);

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();

    const isSignup = screen === "signup";
    appState.statusMessage = isSignup ? "Creating account..." : "Signing in...";

    try {
      const response = await apiFetch(`/${isSignup ? "signup" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isSignup ? { name, email, password } : { email, password },
        ),
      });

      const result = await response.json();

      if (!response.ok) {
        appState.statusMessage =
          result.error ??
          (isSignup ? "Account creation failed." : "Sign-in failed.");
        return;
      }

      if (isSignup) {
        // Signup never creates a session -- the account has to be
        // verified by email first (see src/app.ts's /signup handler).
        showScreen("signin");
        appState.statusMessage =
          "Account created. Check your email to verify your address before signing in.";
        return;
      }

      if (!(await loadDashboard())) {
        appState.statusMessage =
          "Authentication succeeded, but your session could not be loaded. Please try again.";
        return;
      }

      password = "";
      appState.page = "dashboard";
    } catch {
      appState.statusMessage =
        "Could not reach the API. Check that the backend is running.";
    }
  }

  async function handleForgotPassword(event: SubmitEvent) {
    event.preventDefault();
    if (isSendingResetEmail) {
      return;
    }

    isSendingResetEmail = true;
    appState.statusMessage = "Sending...";

    try {
      const response = await apiFetch("/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotPasswordEmail }),
      });

      const result = await response.json();

      // The backend always responds 200 here regardless of whether the
      // email exists, so it can't reveal which emails are registered.
      appState.statusMessage = response.ok
        ? (result.message ?? "If that email exists, a reset link has been sent.")
        : (result.error ?? "Could not send a reset email.");
    } catch {
      appState.statusMessage =
        "Could not reach the API. Check that the backend is running.";
    } finally {
      isSendingResetEmail = false;
    }
  }

  function showScreen(nextScreen: AuthScreen) {
    screen = nextScreen;
    password = "";
    passwordVisible = false;
    forgotPasswordEmail = "";
    appState.statusMessage = "";
  }
</script>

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
          <div class="chart-lines">
            <span></span><span></span><span></span>
          </div>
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
          {#if screen === "signin"}
            WELCOME BACK
          {:else if screen === "signup"}
            GET STARTED
          {:else}
            RESET YOUR PASSWORD
          {/if}
        </p>
        <h2 id="welcome-heading">
          {#if screen === "signin"}
            Sign in to Jobtrack
          {:else if screen === "signup"}
            Create your account
          {:else}
            Forgot your password?
          {/if}
        </h2>
        <p class="form-intro">
          {#if screen === "signin"}
            Pick up where you left off in your job search.
          {:else if screen === "signup"}
            Create an account to keep your job search organized.
          {:else}
            Enter your email and we'll send you a link to reset it.
          {/if}
        </p>

        {#if screen === "forgot-password"}
          <form onsubmit={handleForgotPassword}>
            <div class="field">
              <label for="forgot-password-email">Email address</label>
              <input
                id="forgot-password-email"
                name="email"
                type="email"
                autocomplete="email"
                placeholder="you@example.com"
                bind:value={forgotPasswordEmail}
                required
              />
            </div>

            <button
              class="submit-button"
              type="submit"
              disabled={isSendingResetEmail}
            >
              {isSendingResetEmail ? "Sending..." : "Send reset link"}
              <span aria-hidden="true">→</span>
            </button>

            <p class="status-message" role="status" aria-live="polite">
              {appState.statusMessage}
            </p>
          </form>

          <p class="signup-prompt">
            <button type="button" onclick={() => showScreen("signin")}>
              Back to sign in
            </button>
          </p>
        {:else}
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
                {#if screen === "signin"}
                  <button
                    type="button"
                    class="forgot-password-link"
                    onclick={() => showScreen("forgot-password")}
                  >
                    Forgot password?
                  </button>
                {/if}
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
              {appState.statusMessage}
            </p>
          </form>

          <p class="signup-prompt">
            {#if screen === "signin"}
              New to Jobtrack?
              <button type="button" onclick={() => showScreen("signup")}>
                Create an account
              </button>
            {:else}
              Already have an account?
              <button type="button" onclick={() => showScreen("signin")}>
                Sign in
              </button>
            {/if}
          </p>
        {/if}
      </div>

      <p class="form-footer">Your job search deserves a little less chaos.</p>
    </section>
  </div>
</main>

<style>
  .password-label {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }

  .forgot-password-link {
    padding: 0;
    border: 0;
    background: transparent;
    color: #476d52;
    cursor: pointer;
    font: inherit;
    font-size: 11px;
    font-weight: 600;
  }

  .forgot-password-link:hover {
    color: #245c37;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .forgot-password-link:focus-visible {
    border-radius: 2px;
    outline: 2px solid rgba(74, 138, 93, 0.5);
    outline-offset: 3px;
  }
</style>
