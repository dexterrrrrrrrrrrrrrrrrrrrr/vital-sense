import { useEffect, useRef, useState } from "react";
import { accountRequest } from "../account";

let googleScript;
function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (!googleScript) {
    googleScript = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      const timer = setTimeout(() => failed(), 15000);
      const failed = () => {
        clearTimeout(timer);
        script.remove();
        googleScript = null;
        reject(new Error("Google sign-in could not load. Try again or use email."));
      };
      script.onload = () => {
        clearTimeout(timer);
        if (window.google?.accounts?.id) resolve(window.google.accounts.id);
        else failed();
      };
      script.onerror = failed;
      document.head.appendChild(script);
    });
  }
  return googleScript;
}

// Google's own button handles the account chooser and consent. Credentials stay
// in memory until exchanged for the same HttpOnly session used by email login.
export default function GoogleSignIn({ clientId, onCredential, onError, disabled = false }) {
  const container = useRef(null);
  const latest = useRef({ onCredential, onError, disabled });
  latest.current = { onCredential, onError, disabled };
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const element = container.current;
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    (async () => {
      const id = clientId || (await accountRequest("/status", { signal: controller.signal })).googleClientId;
      if (!id) throw new Error("Google sign-in is not available yet. Please use email.");
      const google = await loadGoogle();
      const { nonce } = await accountRequest("/google/challenge", { method: "POST", signal: controller.signal });
      if (cancelled) return;
      google.initialize({
        client_id: id, nonce, auto_select: false,
        callback: ({ credential }) => {
          if (!cancelled && !latest.current.disabled && credential) latest.current.onCredential(credential);
        },
      });
      google.renderButton(element, {
        theme: "filled_black", size: "large", shape: "pill", text: "continue_with",
        width: Math.min(320, element.clientWidth || 280),
      });
      latest.current.onError("");
      setLoading(false);
    })().catch((error) => {
      if (cancelled) return;
      setLoading(false);
      setFailed(true);
      latest.current.onError(error.message);
    });
    return () => {
      cancelled = true;
      controller.abort();
      element?.replaceChildren();
    };
  }, [clientId, retry]);

  return <div className="google-sign-in" aria-busy={loading || disabled}>
    <div ref={container} inert={disabled ? "" : undefined} style={{ minHeight: 44, display: loading || failed ? "none" : "flex", justifyContent: "center" }} />
    {loading && <p role="status">Loading Google sign-in…</p>}
    {failed && <button type="button" onClick={() => setRetry(value => value + 1)} disabled={disabled}>Retry Google sign-in</button>}
  </div>;
}
