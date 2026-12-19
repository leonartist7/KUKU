import {createContext, useEffect, useRef, useState} from "react";
import {api, getSessionEpoch, getSessionUserId} from "./api";
import type {Chat} from "./api";

type Inbox = {uid: string; epoch: number; chats: Chat[]; opened: boolean};
type Result = {scope: string; attempt: number; seed?: Inbox; error?: string};
export const InitialInboxContext = createContext<Inbox | undefined>(undefined);

export function useInitialInbox(uid: string | undefined, defaultEntry: boolean) {
  const epoch = getSessionEpoch();
  const scope = uid ? uid + ":" + epoch : undefined;
  const entry = useRef<{scope: string; enabled: boolean} | undefined>(undefined);
  const [result, setResult] = useState<Result>();
  const [attempt, setAttempt] = useState(0);
  // Fix the decision for this login, so returning home from a deep link does
  // not restart the app or replace the mounted navigator.
  const enabled = !!scope && (entry.current?.scope === scope ? entry.current.enabled : defaultEntry);
  useEffect(() => {
    if (!uid || !scope) { entry.current = undefined; return; }
    entry.current = {scope, enabled};
    if (!enabled) return;
    let active = true;
    const current = () => active && getSessionUserId() === uid && getSessionEpoch() === epoch;
    void (async () => {
      try {
        const chats = await api.getAs<Chat[]>(uid, "/chats");
        if (!Array.isArray(chats)) throw new Error("Invalid inbox");
        if (current()) setResult({scope, attempt, seed: {uid, epoch, chats, opened: false}});
      } catch {
        if (current()) setResult({scope, attempt, error: "We couldn’t open your chats. Check your connection and try again."});
      }
    })();
    return () => {active = false;};
  }, [scope, uid, epoch, enabled, attempt]);

  const latest = result && result.scope === scope && result.attempt === attempt ? result : undefined;
  return {
    waiting: enabled && !latest?.seed,
    seed: latest?.seed,
    error: latest?.error ?? null,
    retry: () => setAttempt(value => value + 1),
  };
}
