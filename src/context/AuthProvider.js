import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createAuthRuntime } from '../services/authRuntime';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const runtime = useMemo(() => createAuthRuntime(), []);
  const requestInProgress = useRef(false);
  const [status, setStatus] = useState('loading');
  const [user, setUser] = useState(null);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const initialize = useCallback(async () => {
    setStatus('loading');
    setError(null);
    const initialized = await runtime.storage.initializeStorage();
    if (!initialized.ok) {
      setError(initialized.error.message);
      setStatus('error');
      return;
    }

    const reconciled = await runtime.storage.reconcileJournal();
    if (!reconciled.ok) {
      setError(reconciled.error.message);
      setStatus('error');
      return;
    }

    const bootstrap = await runtime.bootstrapService.getState();
    if (!bootstrap.ok) {
      setError(bootstrap.error.message);
      setStatus('error');
      return;
    }
    if (bootstrap.data.state === 'required') {
      setUser(null);
      setStatus('bootstrapRequired');
      return;
    }

    const restored = await runtime.sessionService.restore();
    if (!restored.ok) {
      setError(restored.error.message);
      setStatus('error');
      return;
    }
    setUser(restored.data.user);
    setStatus(restored.data.state);
  }, [runtime]);

  useEffect(() => {
    initialize();
  }, [initialize]);

  const execute = useCallback(
    async (operation, successStatus) => {
      if (requestInProgress.current) {
        return { ok: false, error: { message: 'A request is already in progress.' } };
      }
      requestInProgress.current = true;
      setIsSubmitting(true);
      setError(null);
      try {
        const result = await operation();
        if (result.ok) {
          setUser(result.data.user || null);
          setStatus(successStatus(result));
        } else {
          setError(result.error.message);
        }
        return result;
      } finally {
        requestInProgress.current = false;
        setIsSubmitting(false);
      }
    },
    [],
  );

  const login = useCallback(
    (input) =>
      execute(
        () => runtime.authenticationService.login(input),
        () => 'authenticated',
      ),
    [execute, runtime],
  );
  const register = useCallback(
    (input) =>
      execute(
        () => runtime.authenticationService.register(input),
        () => 'authenticated',
      ),
    [execute, runtime],
  );
  const createAdministrator = useCallback(
    async (input) => {
      const result = await execute(
        () => runtime.bootstrapService.createAdministrator(input),
        () => 'authenticated',
      );
      if (!result.ok && result.error.code === 'SESSION_CREATION_FAILED') {
        setUser(null);
        setStatus('loginRequired');
      } else if (!result.ok) {
        const bootstrap = await runtime.bootstrapService.getState();
        if (bootstrap.ok && bootstrap.data.state === 'complete') {
          setUser(null);
          setStatus('loginRequired');
        }
      }
      return result;
    },
    [execute, runtime],
  );
  const logout = useCallback(async () => {
    if (requestInProgress.current) return;
    requestInProgress.current = true;
    setIsSubmitting(true);
    const result = await runtime.sessionService.logout();
    if (result.ok) {
      setUser(null);
      setStatus('signedOut');
    }
    setError(result.ok ? null : result.error.message);
    requestInProgress.current = false;
    setIsSubmitting(false);
    return result;
  }, [runtime]);

  const value = useMemo(
    () => ({
      clearError: () => setError(null),
      createAdministrator,
      error,
      initialize,
      isSubmitting,
      login,
      logout,
      register,
      status,
      user,
    }),
    [
      createAdministrator,
      error,
      initialize,
      isSubmitting,
      login,
      logout,
      register,
      status,
      user,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used within AuthProvider.');
  return value;
}
