import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  type Auth,
} from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

/**
 * O Firestore precisa de apiKey, projectId e appId para conectar. As mídias
 * são enviadas ao Cloudinary e não dependem de bucket do Firebase.
 */
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.appId,
);

export class FirebaseNotConfiguredError extends Error {
  constructor() {
    super(
      "Firebase não configurado. Crie um arquivo .env.local com as variáveis " +
        "NEXT_PUBLIC_FIREBASE_* (veja .env.local.example) e reinicie o servidor.",
    );
    this.name = "FirebaseNotConfiguredError";
  }
}

interface FirebaseInstances {
  app: FirebaseApp;
  db: Firestore;
  auth: Auth;
}

const globalForFirebase = globalThis as typeof globalThis & {
  __excursaoFirebase?: FirebaseInstances;
};

function createFirebaseInstances(): FirebaseInstances | null {
  if (!isFirebaseConfigured) {
    return null;
  }

  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

  let db: Firestore;

  if (typeof window !== "undefined") {
    // Em redes móveis (4G/5G) e túneis/proxies o WebChannel às vezes fica
    // preso esperando um stream que nunca abre. O long polling automático
    // troca para requisições HTTP caso o transporte em tempo real falhe.
    const transportSettings = { experimentalAutoDetectLongPolling: true };

    try {
      // Cache persistente em IndexedDB, compartilhado entre abas via
      // persistentMultipleTabManager. Essencial para uso offline e para que
      // o app continue funcionando em conexões instáveis durante a viagem.
      db = initializeFirestore(app, {
        ...transportSettings,
        // Evita "Unsupported field value: undefined" ao salvar documentos
        // com campos opcionais ausentes (ex.: metadados de mídia).
        ignoreUndefinedProperties: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      });
    } catch {
      try {
        // Navegadores em modo privado, com IndexedDB bloqueado ou sem cota
        // podem recusar a persistência. Caímos para memória em vez de deixar
        // a página presa sem instância do Firestore.
        db = initializeFirestore(app, {
          ...transportSettings,
          ignoreUndefinedProperties: true,
          localCache: memoryLocalCache(),
        });
      } catch {
        // Em hot reload o Firestore pode já ter sido inicializado. Nesse
        // caso usamos a instância ativa.
        db = getFirestore(app);
      }
    }
  } else {
    // Durante o SSR/prerender não existe IndexedDB; usamos o cache em memória.
    db = getFirestore(app);
  }

  // Auth só existe no cliente (depende de window/indexedDB para persistência
  // de sessão); no SSR devolvemos uma instância preguiçosa via getAuthClient.
  const auth = getAuth(app);

  return { app, db, auth };
}

const cached =
  globalForFirebase.__excursaoFirebase ?? createFirebaseInstances();

if (typeof window !== "undefined" && cached) {
  globalForFirebase.__excursaoFirebase = cached;
}

export const app: FirebaseApp | null = cached?.app ?? null;
export const db: Firestore | null = cached?.db ?? null;

/** Instância do Firebase Auth (login com Google). Só no cliente. */
export function getAuthClient(): Auth {
  if (!app) {
    throw new FirebaseNotConfiguredError();
  }
  return getAuth(app);
}

/** Provider do Google usado no login por popup. */
export function getGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

/** Retorna a instância do Firestore ou lança um erro amigável. */
export function getDb(): Firestore {
  if (!db) {
    throw new FirebaseNotConfiguredError();
  }
  return db;
}
