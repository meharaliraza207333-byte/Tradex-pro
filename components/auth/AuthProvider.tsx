"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ApiError, apiRequest } from "@/lib/api-client";

export type AuthProfile = {
  id: string;
  uid: string;
  username: string;
  email: string;
  mobileNumber: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  accountStatus: string;
  kycStatus: string;
  fullName: string;
  country: string;
  profilePictureUrl: string | null;
  referralCode: string | null;
  registrationDate: string;
};

type AuthState = {
  profile: AuthProfile | null;
  status: "loading" | "authenticated" | "unauthenticated" | "demo";
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthState>({
  profile: null,
  status: "loading",
  refreshProfile: async () => {},
});

const publicRoutes = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/auth/callback"];

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [status, setStatus] = useState<AuthState["status"]>("loading");

  const refreshProfile = useCallback(async () => {
    try {
      const { data } = await apiRequest<AuthProfile>("/api/v1/users/me");
      setProfile(data);
      setStatus("authenticated");
    } catch (error) {
      setProfile(null);
      if (error instanceof ApiError && error.status === 401) {
        setStatus("unauthenticated");
        router.replace("/login");
        return;
      }
      setStatus("demo");
    }
  }, [router]);

  useEffect(() => {
    if (publicRoutes.some((route) => pathname === route || pathname.startsWith(`${route}/`))) {
      return;
    }
    if (document.cookie.split("; ").some((cookie) => cookie === "tx_demo=1")) {
      queueMicrotask(() => {
        setProfile(null);
        setStatus("demo");
      });
      return;
    }

    let active = true;
    apiRequest<AuthProfile>("/api/v1/users/me").then(({ data }) => {
      if (!active) return;
      setProfile(data);
      setStatus("authenticated");
    }).catch((error: unknown) => {
      if (!active) return;
      setProfile(null);
      if (error instanceof ApiError && error.status === 401) {
        setStatus("unauthenticated");
        router.replace("/login");
        return;
      }
      setStatus("demo");
    });
    return () => { active = false; };
  }, [pathname, router]);

  const value = useMemo(() => ({ profile, status, refreshProfile }), [profile, status, refreshProfile]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
