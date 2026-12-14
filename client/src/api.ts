// In dev, Vite serves the frontend on its own port (5173) while the API
// runs separately on 3000, so requests need an absolute URL. In a
// production build, Express serves this frontend itself, so the API is
// same-origin -- a relative (empty) base just works.
const API_BASE_URL = import.meta.env.DEV ? "http://localhost:3000" : "";

// Every request to our own API needs the session cookie sent along, and
// every caller was repeating `credentials: "include"` plus building the
// full URL by hand. This is just that boilerplate factored out -- callers
// still handle status codes and JSON parsing themselves, since those
// differ per endpoint (success shape, which error cases matter, etc.).
export function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  return fetch(`${API_BASE_URL}${path}`, {
    credentials: "include",
    ...options,
  });
}
