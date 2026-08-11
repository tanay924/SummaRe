import type { FirebaseOptions } from 'firebase/app';
import type { User } from 'firebase/auth/web-extension';

export type ExtensionAuthMode = 'disabled' | 'firebase-anonymous';

const mode = (import.meta.env.VITE_AUTH_MODE ?? 'disabled').toLowerCase();
let userPromise: Promise<User> | undefined;

function authMode(): ExtensionAuthMode {
  if (mode === 'disabled' || mode === 'firebase-anonymous') return mode;
  throw new Error(`Unknown extension authentication mode: ${mode}`);
}

function firebaseOptions(): FirebaseOptions {
  const options: FirebaseOptions = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  };
  const missing = Object.entries(options)
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length > 0) {
    throw new Error(
      `Secure access is not configured in this extension build (missing ${missing.join(', ')}).`,
    );
  }
  return options;
}

async function firebaseUser(): Promise<User> {
  const [{ getApp, getApps, initializeApp }, { getAuth, signInAnonymously }] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth/web-extension'),
  ]);
  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseOptions());
  const auth = getAuth(app);
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser;
  userPromise ??= signInAnonymously(auth).then((credential) => credential.user);
  try {
    return await userPromise;
  } catch (error) {
    userPromise = undefined;
    throw error;
  }
}

export async function accessToken(): Promise<string | null> {
  if (authMode() === 'disabled') return null;
  try {
    return await (await firebaseUser()).getIdToken();
  } catch (error) {
    const detail = error instanceof Error ? ` ${error.message}` : '';
    throw new Error(`Secure access could not be established.${detail}`, { cause: error });
  }
}
