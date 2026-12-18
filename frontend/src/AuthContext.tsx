import {clearOutbox} from "./outbox";
import {setBrowserPushAccount} from "./browserPush";
import React, {createContext, useContext, useEffect, useState, useCallback, useRef} from "react";
import {Platform} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {api, getToken, setToken, acceptSession, ApiError, onSessionExpired, User, getSessionEpoch, setExpectedRestoredUser} from "./api";
import {readCachedProfile, canShowCachedShell} from "./cachedProfile";

type AuthState = {
  user: User | null | undefined;
  // True while a cached identity still awaits server proof, including offline
  // retries. Cached profile flags never authorize background operations.
  restoring: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name: string, invite_token?: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  updatePhoto: (image_base64: string | null) => Promise<void>;
  updateProfile: (name: string, bio: string) => Promise<void>;
  connectionNotice: string | null;
  finishClosedAccount: (expectedUserId: string) => Promise<void>;
};
const AuthContext = createContext<AuthState>({} as AuthState);
const PROFILE_KEY = "kuku_profile";

export function AuthProvider({children}: {children: React.ReactNode}) {
  const [user, setUser] = useState<User | null | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  const currentUser = useRef(user); currentUser.current = user;
  const validatedUser = useRef<string | null>(null);
  const restoringRef = useRef(true);
  const intent = useRef(0);
  const profileWrites = useRef<Promise<unknown>>(Promise.resolve());

  const markRestoring = useCallback((value: boolean, expectedIntent: number) => {
    if (intent.current !== expectedIntent) return;
    restoringRef.current = value; setRestoring(value);
  }, []);
  const remember = useCallback(async (next: User | null, expectedIntent = intent.current) => {
    if (intent.current !== expectedIntent) return;
    profileWrites.current = profileWrites.current.catch(() => {}).then(async () => {
      if (intent.current !== expectedIntent) return;
      if (next) await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(next));
      else await AsyncStorage.removeItem(PROFILE_KEY);
    });
    // The profile is only a display cache. Storage failure cannot revoke proof.
    await profileWrites.current.catch(() => {});
    if (intent.current !== expectedIntent) return;
    currentUser.current = next; setUser(next);
  }, []);
  const forget = useCallback(async (expectedIntent: number) => {
    if (intent.current !== expectedIntent) return;
    validatedUser.current = null;
    currentUser.current = null; setUser(null);
    markRestoring(false, expectedIntent); setError(null);
    await remember(null, expectedIntent);
  }, [markRestoring, remember]);

  const refresh = useCallback(async () => {
    const refreshIntent = ++intent.current;
    const sessionEpoch = getSessionEpoch();
    const wasValidated = !!validatedUser.current && currentUser.current?.id === validatedUser.current;
    if (!wasValidated) markRestoring(true, refreshIntent);
    setError(null);
    try {
      const existing = currentUser.current;
      const raw = existing ? null : await AsyncStorage.getItem(PROFILE_KEY).catch(() => null);
      if (intent.current !== refreshIntent) return;
      const saved = existing || readCachedProfile(raw);
      const expectedUser = saved?.id;
      if (!wasValidated && expectedUser) {
        // Bind identity before painting children that may make private requests.
        // The API still has no authenticated user until server validation.
        if (!setExpectedRestoredUser(expectedUser, sessionEpoch)) return;
        if (canShowCachedShell(saved)) {
          currentUser.current = saved; setUser(saved);
        }
      }
      await AsyncStorage.removeItem("connect_token").catch(() => {});
      if (intent.current !== refreshIntent) return;
      // On web the first-party HttpOnly cookie can outlive the profile cache.
      // The same-origin proxy answers locally when no such cookie is present.
      const token = await getToken();
      if (intent.current !== refreshIntent) return;
      if (!token) {await forget(refreshIntent); return;}
      const next = expectedUser ? await api.getAs<User>(expectedUser, "/auth/me") : await api.get<User>("/auth/me");
      if (intent.current !== refreshIntent) return;
      if (!next || typeof next.id !== "string" || !next.id || typeof next.name !== "string") {
        throw new ApiError("KUKU couldn’t read your profile. Please try again.", 502);
      }
      if (expectedUser && next.id !== expectedUser) throw new ApiError("Your account changed. Please sign in again.", 401);
      await remember(next, refreshIntent);
      if (intent.current !== refreshIntent) return;
      validatedUser.current = next.id;
      setExpectedRestoredUser(null, sessionEpoch);
      markRestoring(false, refreshIntent); setError(null);
    } catch (failure) {
      if (intent.current !== refreshIntent) return;
      if (failure instanceof ApiError && failure.status === 401) {
        await setToken(null);
        if (intent.current === refreshIntent) await forget(refreshIntent);
      } else if (wasValidated) {
        // A background profile refresh failure cannot revoke earlier server
        // proof or tear down an active call, outbox runner or realtime channel.
        setError("KUKU couldn't refresh your account. Your current session has been kept.");
      } else {
        markRestoring(true, refreshIntent);
        setError(currentUser.current ? "We couldn’t restore your session. Check your connection and try again." :
          "KUKU couldn't connect. Your saved session has been kept. Please try again.");
      }
    }
  }, [forget, markRestoring, remember]);

  useEffect(() => {
    const stop = onSessionExpired(() => {
      const expiredIntent = ++intent.current;
      validatedUser.current = null;
      void forget(expiredIntent).catch(() => {});
    });
    void refresh();
    return () => {intent.current++; stop();};
  }, [forget, refresh]);

  const signIn = useCallback(async (email: string, password: string) => {
    const loginIntent = ++intent.current; setError(null);
    const data = await api.post("/auth/login", {email, password});
    if (intent.current !== loginIntent) return;
    markRestoring(true, loginIntent);
    await acceptSession(data);
    if (intent.current !== loginIntent) return;
    await remember(data.user, loginIntent);
    if (intent.current !== loginIntent) return;
    validatedUser.current = data.user.id; markRestoring(false, loginIntent);
  }, [markRestoring, remember]);
  const signUp = useCallback(async (email: string, password: string, name: string, invite_token?: string) => {
    const signupIntent = ++intent.current; setError(null);
    const data = await api.post("/auth/register", {email, password, name, invite_token});
    if (intent.current !== signupIntent) return;
    markRestoring(true, signupIntent);
    await acceptSession(data);
    if (intent.current !== signupIntent) return;
    await remember(data.user, signupIntent);
    if (intent.current !== signupIntent) return;
    validatedUser.current = data.user.id; markRestoring(false, signupIntent);
  }, [markRestoring, remember]);

  // Use only after the server has confirmed logout/account closure.
  const clearLocalSession = useCallback(async (expectedUserId: string) => {
    if (currentUser.current?.id !== expectedUserId) throw new Error("Your account changed. Please try again.");
    const clearedIntent = ++intent.current;
    validatedUser.current = null;
    await setToken(null);
    if (intent.current !== clearedIntent) return;
    const cleared = forget(clearedIntent);
    if (Platform.OS === "web") await setBrowserPushAccount(null).catch(() => {});
    await clearOutbox(expectedUserId); await cleared;
  }, [forget]);
  const signOut = useCallback(async () => {
    const logoutIntent = ++intent.current;
    const id = currentUser.current?.id;
    if (!id) return;
    // Do not claim a server logout succeeded while offline.
    try {
      await api.postAs(id, "/auth/logout", {});
      if (intent.current !== logoutIntent) return;
      await clearLocalSession(id);
    } catch (failure) {
      if (intent.current === logoutIntent) {
       
        // Signing out cancels an unproven restore. If it fails, keep an
        // actionable retry instead of leaving the quiet shell stranded.
        if (restoringRef.current) setError("We couldn’t connect. Your saved session has been kept. Please try again.");
      }
      throw failure;
    }
  }, [clearLocalSession]);
  const updateProfile = useCallback(async (name: string, bio: string) => {
    const id = currentUser.current?.id;
    if (!id) throw new Error("Please sign in again.");
    if (restoringRef.current || validatedUser.current !== id) throw new Error("Your account is still opening. Please try again in a moment.");
    const next = await api.postAs<User>(id, "/auth/profile", {name, bio});
    if (currentUser.current?.id !== id) throw new Error("Your account changed. Please try again.");
    await remember(next);
  }, [remember]);
  const updatePhoto = useCallback(async (image_base64: string | null) => {
    const id = currentUser.current?.id;
    if (!id) throw new Error("Please sign in again.");
    if (restoringRef.current || validatedUser.current !== id) throw new Error("Your account is still opening. Please try again in a moment.");
    const next = await api.postAs<User>(id, "/auth/photo", {image_base64});
    if (currentUser.current?.id !== id) throw new Error("Your account changed. Please try again.");
    await remember(next);
  }, [remember]);

  return <AuthContext.Provider value={{user, restoring, signIn, signUp, signOut, refresh, updateProfile, updatePhoto,
    connectionNotice: error, finishClosedAccount: clearLocalSession}}>
    {children}
  </AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
