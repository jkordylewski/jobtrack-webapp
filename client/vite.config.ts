import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [
    svelte({
      onwarn(warning, defaultHandler) {
        // The Svelte compiler's own a11y_* warnings are the project's
        // accessibility check. Promote them to build failures so a
        // production build (and CI) can't ship a new a11y regression;
        // leave them as non-fatal console warnings in dev.
        if (command === 'build' && warning.code?.startsWith('a11y')) {
          throw new Error(
            `Accessibility issue (${warning.code}): ${warning.message}\n  at ${warning.filename}:${warning.start?.line}:${warning.start?.column}`,
          )
        }
        defaultHandler(warning)
      },
    }),
  ],
}))
