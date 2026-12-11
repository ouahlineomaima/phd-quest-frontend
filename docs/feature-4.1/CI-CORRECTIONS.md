# Release CI corrections

PR6 passed its build, then ESLint rejected the bare innerWidth reference in the B4 browser fixture. Use window.innerWidth with the already declared browser global; viewport assertion semantics and application behavior remain unchanged. Do not disable no-undef or broaden CI exclusions.

Recheck only ESLint on the affected browser file; do not repeat the successful frontend build or browser/regression suites. Help & Guide impact: this is a test-only reference correction, so no in-app documentation change is needed. Existing acceptance and deployment gates remain unchanged.
