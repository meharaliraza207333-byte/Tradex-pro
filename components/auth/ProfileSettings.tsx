"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ApiError, apiRequest } from "@/lib/api-client";

type UserSession = {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  current: boolean;
};

function displayDate(value: string) {
  return new Date(value).toLocaleString();
}

export function ProfileSettings() {
  const router = useRouter();
  const { profile, status, refreshProfile } = useAuth();
  const [profileEdits, setProfileEdits] = useState<{ fullName: string; country: string; picture: string } | null>(null);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [saving, setSaving] = useState(false);
  const [revoking, setRevoking] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const profileId = profile?.id;

  useEffect(() => {
    if (!profileId) return;
    let active = true;
    apiRequest<UserSession[]>("/api/v1/auth/sessions").then(({ data }) => {
      if (active) setSessions(data);
    }).catch((failure: unknown) => {
      if (active) setError(failure instanceof ApiError ? failure.message : "Could not load active sessions.");
    }).finally(() => {
      if (active) setLoadingSessions(false);
    });
    return () => { active = false; };
  }, [profileId]);

  const fullName = profileEdits?.fullName ?? profile?.fullName ?? "";
  const country = profileEdits?.country ?? profile?.country ?? "";
  const picture = profileEdits?.picture ?? profile?.profilePictureUrl ?? "";

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      await apiRequest("/api/v1/users/me", {
        method: "PATCH",
        body: JSON.stringify({
          fullName,
          country,
          profilePictureUrl: picture.trim() || null,
        }),
      });
      setProfileEdits(null);
      await refreshProfile();
      setMessage("Profile details updated.");
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Could not update your profile.");
    } finally {
      setSaving(false);
    }
  }

  async function revokeSession(session: UserSession) {
    setRevoking(session.id);
    setError("");
    try {
      await apiRequest<null>(`/api/v1/auth/sessions/${session.id}`, { method: "DELETE" });
      if (session.current) {
        router.replace("/login");
        router.refresh();
      } else {
        setSessions((current) => current.filter((item) => item.id !== session.id));
        setMessage("Session revoked.");
      }
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Could not revoke this session.");
    } finally {
      setRevoking("");
    }
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-5xl p-4 sm:p-6">
        <h1 className="text-2xl font-bold">Profile & settings</h1>
        <p className="mt-2 text-sm muted">{status === "demo" ? "The account service is unavailable. Profile data is not connected in demo mode." : "Loading account profile..."}</p>
        {status === "demo" && <button type="button" onClick={() => void refreshProfile()} className="mt-4 rounded bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[#0b0e11]">Retry connection</button>}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-wide accent">Account center</p>
        <h1 className="mt-1 text-2xl font-bold">Profile & settings</h1>
        <p className="mt-1 text-sm muted">Identity details are from your authenticated account. Financial balances remain demo data.</p>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="panel rounded-lg p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-semibold">{profile.fullName}</h2>
              <p className="mt-1 text-sm muted">{profile.email}</p>
            </div>
            <span className="rounded border border-[var(--border)] px-2.5 py-1 text-xs accent">{profile.accountStatus}</span>
          </div>
          <dl className="mt-5 grid gap-3 border-t border-[var(--border)] pt-4 sm:grid-cols-2">
            <div><dt className="text-xs muted">Permanent UID</dt><dd className="mt-1 font-mono text-sm">{profile.uid}</dd></div>
            <div><dt className="text-xs muted">Username</dt><dd className="mt-1 text-sm">@{profile.username}</dd></div>
            <div><dt className="text-xs muted">Email verification</dt><dd className="mt-1 text-sm">{profile.emailVerified ? "Verified" : "Not verified"}</dd></div>
            <div><dt className="text-xs muted">Phone verification</dt><dd className="mt-1 text-sm">{profile.phoneVerified ? "Verified" : "Not verified"}</dd></div>
            <div><dt className="text-xs muted">KYC status</dt><dd className="mt-1 text-sm">{profile.kycStatus.replaceAll("_", " ")}</dd></div>
            <div><dt className="text-xs muted">Registered</dt><dd className="mt-1 text-sm">{displayDate(profile.registrationDate)}</dd></div>
          </dl>
        </section>

        <section className="panel rounded-lg p-5">
          <div className="flex items-center gap-2"><ShieldCheck size={17} className="accent" /><h2 className="font-semibold">Referral code</h2></div>
          <p className="mt-3 font-mono text-lg font-bold">{profile.referralCode ?? "Unavailable"}</p>
          <p className="mt-2 text-xs leading-5 muted">The code links registrations to your referral tree. It does not create rewards or commissions.</p>
        </section>
      </div>

      <section className="panel mt-3 rounded-lg p-5">
        <h2 className="font-semibold">Edit profile</h2>
        <p className="mt-1 text-xs muted">Email, username, phone and UID are protected from direct profile edits.</p>
        <form onSubmit={saveProfile} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium muted">Full name
            <input value={fullName} onChange={(event) => setProfileEdits((current) => ({ fullName: event.target.value, country: current?.country ?? country, picture: current?.picture ?? picture }))} required minLength={2} maxLength={120} className="mt-1.5 h-11 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)] outline-none focus:border-[var(--accent)]" />
          </label>
          <label className="block text-xs font-medium muted">Country
            <input value={country} onChange={(event) => setProfileEdits((current) => ({ fullName: current?.fullName ?? fullName, country: event.target.value, picture: current?.picture ?? picture }))} required minLength={2} maxLength={80} className="mt-1.5 h-11 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)] outline-none focus:border-[var(--accent)]" />
          </label>
          <label className="block text-xs font-medium muted sm:col-span-2">Profile picture URL
            <input value={picture} onChange={(event) => setProfileEdits((current) => ({ fullName: current?.fullName ?? fullName, country: current?.country ?? country, picture: event.target.value }))} type="url" maxLength={2048} placeholder="https://example.com/avatar.png" className="mt-1.5 h-11 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)] outline-none focus:border-[var(--accent)]" />
          </label>
          {error && <p role="alert" className="text-sm text-[#f6465d] sm:col-span-2">{error}</p>}
          {message && <p role="status" className="text-sm text-[#0ecb81] sm:col-span-2">{message}</p>}
          <button disabled={saving} className="h-10 rounded bg-[var(--accent)] px-4 text-sm font-semibold text-[#0b0e11] disabled:opacity-60 sm:col-span-2">
            {saving ? <><LoaderCircle className="mr-2 inline animate-spin" size={15} />Saving...</> : "Save profile"}
          </button>
        </form>
      </section>

      <section className="panel mt-3 rounded-lg p-5">
        <div className="flex items-center justify-between">
          <div><h2 className="font-semibold">Active sessions</h2><p className="mt-1 text-xs muted">Sessions are listed for this account only.</p></div>
          {loadingSessions && <LoaderCircle size={17} className="animate-spin muted" />}
        </div>
        <div className="mt-4 space-y-3">
          {sessions.map((session) => (
            <div key={session.id} className="flex flex-col justify-between gap-3 border-t border-[var(--border)] pt-3 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{session.userAgent || "Unknown browser"} {session.current && <span className="ml-1 text-xs accent">Current</span>}</p>
                <p className="mt-1 text-xs muted">Last active {displayDate(session.lastUsedAt)} · expires {displayDate(session.expiresAt)}</p>
              </div>
              <button type="button" disabled={revoking === session.id} onClick={() => void revokeSession(session)} className="h-9 shrink-0 rounded border border-[var(--border)] px-3 text-xs font-semibold hover:border-[#f6465d] hover:text-[#f6465d] disabled:opacity-60">
                {revoking === session.id ? "Revoking..." : "Revoke"}
              </button>
            </div>
          ))}
          {!loadingSessions && sessions.length === 0 && <p className="text-sm muted">No active sessions found.</p>}
        </div>
      </section>
    </div>
  );
}
