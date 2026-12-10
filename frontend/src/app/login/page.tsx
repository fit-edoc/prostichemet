"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn, useSession } from "next-auth/react";
import { useAppDispatch, useAppSelector } from "../../hooks/useRedux";
import { loginWithGoogle } from "../../store/slices/authSlice";
import { fetchProfiles } from "../../store/slices/profileSlice";
import { ChromeButton } from "../../components/landing/ChromeButton";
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

export default function LoginPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { data: session, status: sessionStatus } = useSession();
  const { isLoading: isAuthLoading, error: reduxError, token } = useAppSelector((state) => state.auth);

  const [isProcessing, setIsProcessing] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const hasAttemptedSessionSync = React.useRef(false);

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
      setErrorMessage(null);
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
          setErrorMessage(
            typeof resultAction.payload === "string"
              ? resultAction.payload
              : "Sign in could not be completed. Please try again."
          );
          setIsProcessing(false);
          setStatusMessage(null);
        }
      } catch (err: any) {
        console.error("[Login Exception]:", err);
        setErrorMessage(err?.message || "Sign in could not be completed. Please try again.");
        setIsProcessing(false);
        setStatusMessage(null);
      }
    },
    [dispatch, routeUserAfterLogin]
  );

  React.useEffect(() => {
    if (sessionStatus === "authenticated" && session?.user && !hasAttemptedSessionSync.current) {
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
          setErrorMessage(
            typeof resultAction.payload === "string"
              ? resultAction.payload
              : "Could not connect to workspace. Please ensure the backend server is running."
          );
          setIsProcessing(false);
          setStatusMessage(null);
        }
      }).catch((err: any) => {
        console.error("[Session Sync Exception]:", err);
        setErrorMessage(err?.message || "Could not connect to workspace. Please ensure the backend server is running.");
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

  const handleGoogleSignInClick = async () => {
    try {
      setErrorMessage(null);
      setIsProcessing(true);
      setStatusMessage("Connecting to Google Sign-In...");

      await signIn("google", {
        callbackUrl: "/login",
      });
    } catch (err: any) {
      console.warn("Google sign-in error:", err?.message);
      setErrorMessage(err?.message || "Failed to connect to Google Sign-In. Please try again.");
      setIsProcessing(false);
      setStatusMessage(null);
    }
  };

  const handleDevBypassLogin = async () => {
    setErrorMessage(null);
    setIsProcessing(true);
    setStatusMessage("Signing into local dev workspace...");
    try {
      const resultAction = await dispatch(
        loginWithGoogle({ email: "founder@aiagency.io", name: "Alex Founder" })
      );
      if (loginWithGoogle.fulfilled.match(resultAction)) {
        await routeUserAfterLogin();
      } else {
        setErrorMessage("Dev login failed. Ensure backend is running.");
        setIsProcessing(false);
        setStatusMessage(null);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "Dev login error.");
      setIsProcessing(false);
      setStatusMessage(null);
    }
  };

  const isLoading = isAuthLoading || isProcessing || sessionStatus === "loading";

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2 bg-[#0A0B0D] text-[#EDEFF0] font-sans selection:bg-[#B9E4E8] selection:text-[#0A0B0D]">
      {/* LEFT: Clean Minimal Brand Showcase */}
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[#0A0B0D] p-12 lg:p-16 text-[#EDEFF0]">
        {/* Background Animated 400px Gradient Orb */}
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] rounded-full blur-2xl pointer-events-none opacity-30 bg-gradient-to-tr from-white via-neutral-700 to-black animate-gradient-orb z-0"
          aria-hidden="true"
        />

        {/* Top: Logo and Back to home right next to it */}
        <div className="relative z-10 flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5 group">
            <PixelLogo size={28} />
            <span className="text-base font-medium tracking-tight text-[#FFFFFF]">Prospail</span>
          </Link>
          <span className="text-white/20 select-none">/</span>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-[#EDEFF0]/70 hover:text-[#FFFFFF] transition-colors"
          >
            <i className="lni lni-arrow-left text-xs" aria-hidden="true" />
            <span>Back to home</span>
          </Link>
        </div>

        {/* Center: Heading and Subheading about the project (Heading <= 8 words, Subtext <= 20 words) */}
        <div className="relative z-10 my-auto max-w-lg space-y-4">
          <h1 className="text-3xl sm:text-4xl font-medium tracking-tight text-[#FFFFFF] leading-tight">
            Turn business descriptions into qualified pipeline.
          </h1>
          <p className="text-sm sm:text-base text-[#EDEFF0]/70 leading-relaxed font-normal">
            Autonomous research, evidence links, and scored leads requiring human approval before sending.
          </p>
        </div>

        {/* Bottom subtle copyright note */}
        <div className="relative z-10 text-xs text-[#EDEFF0]/50 font-normal">
          © 2026 Prospail. All rights reserved.
        </div>
      </div>

      {/* RIGHT: Editorial Login Section (Dark Theme, Borderless Card) */}
      <div className="flex flex-col justify-between min-h-screen p-6 sm:p-10 lg:p-14 relative bg-[#0A0B0D]">
        {/* Top Bar Navigation (With Logo on mobile, Back to home next to it) */}
        <div className="flex items-center gap-3 w-full">
          <Link href="/" className="flex items-center gap-2 lg:hidden">
            <PixelLogo size={24} />
            <span className="text-sm font-medium text-[#FFFFFF]">Prospail</span>
          </Link>
          <span className="text-white/20 select-none lg:hidden">/</span>
          
        </div>

        {/* Centered Borderless Login Card */}
        <div className="w-full max-w-sm mx-auto my-auto py-8">
          <div className="bg-white/[0.04] rounded-3xl p-8 sm:p-10 space-y-6">
            {/* Header (Heading <= 8 words, Subtext <= 20 words) */}
            <div className="space-y-2">
              <h2 className="text-2xl font-medium tracking-tight text-[#FFFFFF]">
                Access your workspace.
              </h2>
              <p className="text-sm text-[#EDEFF0]/70 leading-relaxed font-normal">
                Sign in with Google to review campaigns, manage research, and inspect evidence.
              </p>
            </div>

            {/* Error Message Notice */}
            {(errorMessage || reduxError) && (
              <div className="p-4 rounded-2xl bg-white/[0.08] text-[#EDEFF0] text-xs flex items-start gap-3">
                <i className="lni lni-locked-2 text-[#B9E4E8] text-base mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  {(errorMessage || reduxError)?.includes("Failed to fetch")
                    ? "Unable to reach the backend API. Please ensure the backend server is running."
                    : errorMessage || reduxError}
                </span>
              </div>
            )}

            {/* Status Processing Indicator */}
            {statusMessage && (
              <div className="p-4 rounded-2xl bg-white/[0.08] text-[#EDEFF0] text-xs flex items-center gap-3">
                <i className="lni lni-spinner-3 animate-spin text-[#B9E4E8] text-base shrink-0" aria-hidden="true" />
                <span>{statusMessage}</span>
              </div>
            )}

            {/* Primary Google Login Button (Halftone Chrome Material) */}
            <div className="pt-2">
              <ChromeButton
                id="google-primary-login-btn"
                onClick={handleGoogleSignInClick}
                disabled={isLoading}
                size="lg"
                className="w-full justify-center"
              >
                {isLoading ? (
                  <>
                    <i className="lni lni-spinner-3 animate-spin text-base mr-2" aria-hidden="true" />
                    <span>Connecting</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4 shrink-0 mr-2.5" viewBox="0 0 24 24" aria-hidden="true">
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
                    <span>Google sign-in</span>
                  </>
                )}
              </ChromeButton>
            </div>

            {/* Silent Fallback container for GIS button mount */}
            <div id="gsi-button-container" className="hidden" aria-hidden="true" />

            {process.env.NODE_ENV === "development" && (
              <button
                type="button"
                id="dev-bypass-login-btn"
                onClick={handleDevBypassLogin}
                disabled={isLoading}
                className="w-full py-2.5 px-4 rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-xs text-[#EDEFF0] transition-colors cursor-pointer"
              >
                Dev Sign-In (Localhost Testing Only)
              </button>
            )}

            {/* Trust and Policy Highlights */}
            <div className="pt-4 space-y-3 text-xs text-[#EDEFF0]/80 font-normal">
              <div className="flex items-center gap-2.5">
                <i className="lni lni-check text-[#B9E4E8] text-sm shrink-0" aria-hidden="true" />
                <span className="text-[#EDEFF0]">Human approval required for sending</span>
              </div>
              <div className="flex items-center gap-2.5">
                <i className="lni lni-shield-2-check text-[#B9E4E8] text-sm shrink-0" aria-hidden="true" />
                <span className="text-[#EDEFF0]">Encrypted OAuth token authentication</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer legal notes with highlighted Terms and Privacy in white */}
        <div className="w-full max-w-sm mx-auto text-center text-xs text-[#EDEFF0]/50 py-2">
          By signing in you agree to Prospail{" "}
          <Link href="/terms" className="text-[#FFFFFF] font-medium underline underline-offset-2 hover:text-[#B9E4E8] transition-colors">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-[#FFFFFF] font-medium underline underline-offset-2 hover:text-[#B9E4E8] transition-colors">
            Privacy
          </Link>
          .
        </div>
      </div>
    </div>
  );
}
