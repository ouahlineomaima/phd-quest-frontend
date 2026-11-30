export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  status: 'active' | 'pending_verification' | 'disabled';
  emailVerifiedAt: string | null;
  timezone: string;
}
export interface PersonalWorkspace {
  id: string;
  name: string;
  type: 'PERSONAL';
  role: 'OWNER';
}
export interface InitializationStatus {
  state: 'not_requested' | 'initialized' | 'restored' | 'empty';
  templateVersion: 1 | null;
  initializedAt: string | null;
  canInitialize: boolean;
}
export type AuthState =
  | { kind: 'unknown' | 'bootstrapping' | 'unauthenticated' }
  | {
      kind: 'authenticated';
      user: AuthUser;
      workspace: PersonalWorkspace;
      initialization: InitializationStatus;
      methods: readonly ('password' | 'google')[];
      sessionId: string;
    }
  | { kind: 'workspace-denied'; user: AuthUser }
  | { kind: 'error'; message: string };

// Only the isolated /app namespace can be a post-authentication destination.
export function safeReturnUrl(value: string | null | undefined): string {
  if (
    !value ||
    !/^\/app(?:\/|\?|$)/.test(value) ||
    /[\\%#]/.test(value) ||
    Array.from(value).some((character) => character.charCodeAt(0) <= 32) ||
    /\/\.|\/\//.test(value)
  )
    return '/app';
  return value;
}
export function newPasswordProblem(password: string, confirmation: string): string | null {
  const count = Array.from(password).length;
  if (
    count < 15 ||
    count > 128 ||
    new TextEncoder().encode(password).length > 1024 ||
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(password)
  )
    return 'Use 15–128 characters. Spaces and Unicode are welcome; passwords are kept exactly as entered.';
  return password === confirmation ? null : 'The passwords do not match.';
}
