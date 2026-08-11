import { applicationDefault, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';

let app: App | undefined;

export function getFirebaseAdminApp(): App {
  if (app) return app;
  if (getApps().length > 0) {
    app = getApp();
    return app;
  }

  app = initializeApp({
    credential: applicationDefault(),
    ...(process.env.FIREBASE_PROJECT_ID ? { projectId: process.env.FIREBASE_PROJECT_ID } : {}),
  });
  return app;
}
