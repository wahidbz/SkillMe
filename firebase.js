let firebaseModules = null;

export async function initFirebaseIfConfigured() {
  if (firebaseModules) return firebaseModules;

  const config = window.FIREBASE_CONFIG || {};
  if (!config.apiKey || !config.projectId || !config.appId) {
    firebaseModules = {
      enabled: false,
      app: null,
      auth: null,
      db: null,
      authApi: null,
      firestoreApi: null,
      config
    };
    return firebaseModules;
  }

  const [{ initializeApp }, authApi, firestoreApi] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')
  ]);

  const app = initializeApp(config);
  const auth = authApi.getAuth(app);
  const db = firestoreApi.getFirestore(app);

  firebaseModules = {
    enabled: true,
    app,
    auth,
    db,
    authApi,
    firestoreApi,
    config
  };

  return firebaseModules;
}
