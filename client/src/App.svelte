<script lang="ts">
  type AuthScreen = "signin" | "signup";

  let screen = $state<AuthScreen>("signin");
  let name = $state("");
  let email = $state("");
  let password = $state("");
  let passwordVisible = $state(false);
  let statusMessage = $state("");

  // function handleSubmit(event: SubmitEvent) {
  //   event.preventDefault()
  //   statusMessage =
  //     screen === 'signin'
  //       ? "Sign-in isn't connected yet. This screen is ready to connect to the login API."
  //       : "Account creation isn't connected yet. This screen is ready to connect to the signup API."
  // }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();

    if (screen !== "signin") {
      statusMessage = "Account creation isn't connected yet.";
      return;
    }

    statusMessage = "Signing in...";

    try {
      const response = await fetch("http://localhost:3000/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });

      const result = await response.json();

      if (!response.ok) {
        statusMessage = result.error ?? "Sign-in failed.";
        return;
      }

      statusMessage = `Signed in as ${result.email}.`;
    } catch {
      statusMessage =
        "Could not reach the API. Check that the backend is running.";
    }
  }

  function showScreen(nextScreen: AuthScreen) {
    screen = nextScreen;
    password = "";
    passwordVisible = false;
    statusMessage = "";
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
