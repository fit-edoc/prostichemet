"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn, useSession } from "next-auth/react";
import { useAppDispatch, useAppSelector } from "../../hooks/useRedux";
import { loginWithGoogle } from "../../store/slices/authSlice";
import { fetchProfiles } from "../../store/slices/profileSlice";
import { geist } from "../brandFont";
import { PixelLogo } from "../../components/common/PixelLogo";
import "lineicons/dist/lineicons.css";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: any) => void;
          prompt: (notification?: any) => void;
          renderButton: (parent: HTMLElement | null, options: any) => void;
        };
      };
    };
  }
}

function isSignedOutLanding() {
  return new URLSearchParams(window.location.search).get("signedOut") === "1";
}

export default function LoginPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { data: session, status: sessionStatus } = useSession();
  const { isLoading: isAuthLoading, token } = useAppSelector((state) => state.auth);

  const [isProcessing, setIsProcessing] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [showSignInNotice, setShowSignInNotice] = React.useState(false);
  const hasAttemptedSessionSync = React.useRef(false);
  const isOpeningGoogle = React.useRef(false);

  const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";

  const isNavigatingRef = React.useRef(false);
  const routeUserAfterLogin = React.useCallback(async () => {
    if (isNavigatingRef.current) return;
    isNavigatingRef.current = true;
    setIsProcessing(true);
    setStatusMessage("Navigating to dashboard...");

    // Silently prefetch profile data in background
    dispatch(fetchProfiles()).catch(() => {});

    // Guaranteed top-level redirect directly to dashboard
    if (typeof window !== "undefined") {
      window.location.replace("/dashboard");
    } else {
      router.replace("/dashboard");
    }
  }, [dispatch, router]);

  const hasRoutedRef = React.useRef(false);
  React.useEffect(() => {
    if (isSignedOutLanding()) return;
    const savedToken =
      typeof window !== "undefined"
        ? localStorage.getItem("prospail_token") || localStorage.getItem("postrichly_token") || localStorage.getItem("postrichment_token")
        : null;

    if ((token || savedToken) && !hasRoutedRef.current && sessionStatus !== "loading") {
      hasRoutedRef.current = true;
      routeUserAfterLogin();
    }
  }, [token, sessionStatus, routeUserAfterLogin]);

  const handleGoogleCredentialResponse = React.useCallback(
    async (response: { credential: string }) => {
      if (!response.credential) return;

      setIsProcessing(true);
      setShowSignInNotice(false);
      setStatusMessage("Authenticating with Google...");

      try {
        const resultAction = await dispatch(
          loginWithGoogle({
            idToken: response.credential,
          })
        );

        if (loginWithGoogle.fulfilled.match(resultAction)) {
          await routeUserAfterLogin();
        } else {
          console.error("[Login Error]:", resultAction.payload);
          setShowSignInNotice(true);
          setIsProcessing(false);
          setStatusMessage(null);
        }
      } catch (err: any) {
        console.error("[Login Exception]:", err);
        setShowSignInNotice(true);
        setIsProcessing(false);
        setStatusMessage(null);
      }
    },
    [dispatch, routeUserAfterLogin]
  );

  React.useEffect(() => {
    if (!isSignedOutLanding() && sessionStatus === "authenticated" && session?.user && !hasAttemptedSessionSync.current) {
      hasAttemptedSessionSync.current = true;
      setIsProcessing(true);
      setStatusMessage("Connecting to workspace...");

      const sessionData = session as any;
      dispatch(
        loginWithGoogle({
          idToken: sessionData.idToken,
          email: session.user.email || undefined,
          name: session.user.name || undefined,
          avatarUrl: session.user.image || undefined,
          googleId: sessionData.googleId || undefined,
        })
      ).then(async (resultAction) => {
        if (loginWithGoogle.fulfilled.match(resultAction)) {
          await routeUserAfterLogin();
        } else {
          console.error("[Session Sync Error]:", resultAction.payload);
          setShowSignInNotice(true);
          setIsProcessing(false);
          setStatusMessage(null);
        }
      }).catch((err: any) => {
        console.error("[Session Sync Exception]:", err);
        setShowSignInNotice(true);
        setIsProcessing(false);
        setStatusMessage(null);
      });
    }
  }, [sessionStatus, session, dispatch, routeUserAfterLogin]);

  const gsiInitializedRef = React.useRef(false);
  const handleCredentialResponseRef = React.useRef(handleGoogleCredentialResponse);
  handleCredentialResponseRef.current = handleGoogleCredentialResponse;

  React.useEffect(() => {
    if (typeof window === "undefined" || token) return;

    const initializeGsi = () => {
      if (window.google?.accounts?.id && GOOGLE_CLIENT_ID && !gsiInitializedRef.current) {
        try {
          window.google.accounts.id.initialize({
            client_id: GOOGLE_CLIENT_ID,
            callback: (res: { credential: string }) => {
              handleCredentialResponseRef.current(res);
            },
            auto_select: false,
            cancel_on_tap_outside: true,
            use_fedcm_for_prompt: false,
          });
          gsiInitializedRef.current = true;

          const gsiContainer = document.getElementById("gsi-button-container");
          if (gsiContainer) {
            window.google.accounts.id.renderButton(gsiContainer, {
              type: "standard",
              shape: "rectangular",
              theme: "outline",
              text: "continue_with",
              size: "large",
              width: 320,
              logo_alignment: "left",
            });
          }
        } catch (e) {
          console.warn("GIS initialization notice:", e);
        }
      }
    };

    const scriptId = "google-gsi-client";
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;

    if (!script) {
      script = document.createElement("script");
      script.id = scriptId;
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = initializeGsi;
      document.body.appendChild(script);
    } else {
      initializeGsi();
    }
  }, [GOOGLE_CLIENT_ID, token]);

  React.useEffect(() => {
    const resetGoogleTransition = (event: PageTransitionEvent) => {
      if (event.persisted && isOpeningGoogle.current) {
        isOpeningGoogle.current = false;
        setIsProcessing(false);
        setStatusMessage(null);
      }
    };
    window.addEventListener("pageshow", resetGoogleTransition);
    return () => window.removeEventListener("pageshow", resetGoogleTransition);
  }, []);

  const handleGoogleSignInClick = async () => {
    if (isOpeningGoogle.current || isProcessing || isAuthLoading) return;
    isOpeningGoogle.current = true;
    setShowSignInNotice(false);
    setIsProcessing(true);
    setStatusMessage("Opening Google sign-in...");

    try {
      const response = await signIn("google", { redirect: false, redirectTo: "/login" });
      if (!response?.ok || !response.url || response.error) {
        throw new Error(response?.error || "Google sign-in did not return a redirect");
      }
      window.location.assign(response.url);
    } catch (error) {
      console.warn("Google sign-in error:", error);
      isOpeningGoogle.current = false;
      setShowSignInNotice(true);
      setIsProcessing(false);
      setStatusMessage(null);
    }
  };

  const isLoading = isAuthLoading || isProcessing;

  return (
    <main className={`${geist.className} brand-login flex min-h-dvh flex-col bg-white p-4 text-[#141719] sm:p-7`}>
      <header className="flex items-center justify-between px-2 pb-5">
        <Link href="/" className="flex items-center gap-2 text-xl tracking-tight">
          <PixelLogo size={34} />Prospail
        </Link>
        <Link href="/" className="text-sm text-[#51585b] hover:text-black">Back to home</Link>
      </header>
      <div className="alpine-frame grid flex-1 place-items-center rounded-[32px] px-4 py-16">
        <section className="w-full max-w-md rounded-[28px] bg-white px-6 py-12 text-center shadow-2xl sm:px-10">
          <PixelLogo size={52} className="mx-auto mb-7" />
          <h1 className="text-[clamp(2rem,6vw,2.75rem)] leading-none tracking-[-.055em]">
            Sign in to <span className="text-[#23727b]">Prospail</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xs text-[#53585d]">
            Find leads, draft cold emails and manage your CRM in one workspace.
          </p>
          <button type="button" id="google-primary-login-btn" disabled={isLoading} aria-busy={isLoading}
            onClick={handleGoogleSignInClick}
            className="mt-8 flex min-h-13 w-full cursor-pointer items-center justify-center rounded-full bg-[#141719] px-4 text-white shadow-md disabled:cursor-wait disabled:opacity-75">
            {isLoading ? <>
              <i className="lni lni-spinner-3 mr-2 animate-spin" aria-hidden="true" />
              <span role="status">{statusMessage || "Signing in..."}</span>
            </> : <>
              <span className="mr-3 grid size-7 place-items-center rounded-full bg-white">
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
              </span>
              Continue with Google
            </>}
          </button>
          <div id="gsi-button-container" className="hidden" aria-hidden="true" />
          <p className="mt-6 text-sm text-[#53585d]">
            By signing in, you agree to our <Link href="/terms" className="underline underline-offset-2">Terms</Link> and <Link href="/privacy" className="underline underline-offset-2">Privacy Policy</Link>.
          </p>
        </section>
      </div>
      {showSignInNotice && (
        <div className="fixed inset-x-4 bottom-4 z-50 flex items-center gap-4 rounded-2xl bg-[#202226] p-4 text-sm text-white shadow-lg sm:left-auto sm:w-96">
          <p role="alert">Sign-in failed. Please try again in a moment.</p>
          <button type="button" onClick={() => setShowSignInNotice(false)} className="cursor-pointer text-[#b9e4e8]">Dismiss</button>
        </div>
      )}
    </main>
  );
}
