"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";

import {
  getAuthClient,
  getGoogleProvider,
  isFirebaseConfigured,
} from "@/lib/firebase";
import { garantirOrganizador } from "@/services/firestore";
import type { Organizacao } from "@/types";

interface AuthContextValue {
  user: User | null;
  organizador: Organizacao | null;
  carregando: boolean;
  entrarComGoogle: () => Promise<void>;
  sair: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Traduz os códigos de erro do Firebase Auth para português. */
export function mensagemErroAuth(error: unknown): string {
  const codigo =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";

  switch (codigo) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "A janela de login do Google foi fechada antes de concluir. Tente novamente.";
    case "auth/popup-blocked":
      return "O navegador bloqueou o pop-up do Google. Permita pop-ups para este site e tente novamente.";
    case "auth/account-exists-with-different-credential":
      return "Já existe uma conta com este e-mail usando outro método de login. Entre com o Google.";
    case "auth/network-request-failed":
      return "Falha de rede ao falar com o Google. Verifique sua conexão e tente novamente.";
    case "auth/unauthorized-domain":
      return "Este domínio não está autorizado no Firebase Authentication. Adicione-o em Authentication → Settings → Authorized domains.";
    default:
      return error instanceof Error && error.message
        ? error.message
        : "Não foi possível entrar com o Google. Tente novamente.";
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [organizador, setOrganizador] = useState<Organizacao | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setCarregando(false);
      return;
    }

    let ativo = true;

    const unsubscribe = onAuthStateChanged(
      getAuthClient(),
      (usuario) => {
        if (!ativo) return;

        if (!usuario) {
          setUser(null);
          setOrganizador(null);
          setCarregando(false);
          return;
        }

        setUser(usuario);
        setCarregando(false);

        // Provisionamento automático: cria organizadores/{uid} no 1º login.
        void garantirOrganizador({
          uid: usuario.uid,
          nome: usuario.displayName ?? "",
          email: usuario.email ?? "",
          fotoUrl: usuario.photoURL ?? "",
        })
          .then((perfil) => {
            if (ativo) setOrganizador(perfil);
          })
          .catch((error) => {
            console.warn("Falha ao carregar/criar o perfil do organizador:", error);
          });
      },
      (error) => {
        console.warn("Erro no onAuthStateChanged:", error);
        if (ativo) {
          setCarregando(false);
        }
      },
    );

    return () => {
      ativo = false;
      unsubscribe();
    };
  }, []);

  const entrarComGoogle = useCallback(async () => {
    const auth = getAuthClient();
    await signInWithPopup(auth, getGoogleProvider());
  }, []);

  const sair = useCallback(async () => {
    await signOut(getAuthClient());
    setOrganizador(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, organizador, carregando, entrarComGoogle, sair }),
    [user, organizador, carregando, entrarComGoogle, sair],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const contexto = useContext(AuthContext);
  if (!contexto) {
    throw new Error("useAuth deve ser usado dentro de <AuthProvider>.");
  }
  return contexto;
}
