import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Bell, Download, Share, X } from "lucide-react";

import { hydrateStore } from "@/lib/app-store";
import { VerifyPage } from "@/routes/verify";
import { Toaster } from "@/components/ui/sonner";
import appCss from "../styles.css?url";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

let notificationAudioContext: AudioContext | undefined;
let notificationAudioUnlocked = false;

function getNotificationAudioContext() {
  if (!notificationAudioContext) notificationAudioContext = new window.AudioContext();
  return notificationAudioContext;
}

async function unlockNotificationAudio() {
  try {
    const context = getNotificationAudioContext();
    if (context.state === "suspended") await context.resume();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    gain.gain.value = 0;
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.01);
    notificationAudioUnlocked = true;
  } catch {
    notificationAudioUnlocked = false;
  }
}

function playNotificationSound() {
  try {
    const context = getNotificationAudioContext();
    if (context.state === "suspended") {
      void context.resume().then(playNotificationSound);
      return;
    }

    const start = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, start);
    oscillator.frequency.setValueAtTime(660, start + 0.12);
    oscillator.frequency.setValueAtTime(880, start + 0.24);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.48);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.5);
  } catch {
    // The HTML audio fallback below also may be unavailable in restricted browsers.
  }
}

async function playNotificationFallback() {
  if (!notificationAudioUnlocked) return;
  try {
    const audio = new Audio("/notification.wav");
    audio.volume = 0.7;
    await audio.play();
  } catch {
    playNotificationSound();
  }
}

function PwaInstallPrompt() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    const installed =
      window.matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    setIsInstalled(installed);

    const ios =
      /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setIsIos(ios);

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
      setVisible(true);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setVisible(false);
      setInstallEvent(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((error) => {
        console.error("CVSZconnect service worker registration failed:", error);
      });
    }

    if (!installed) {
      const timer = window.setTimeout(() => setVisible(true), 1800);
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
        window.removeEventListener("appinstalled", onAppInstalled);
      };
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  if (isInstalled || !visible) return null;

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === "accepted") setVisible(false);
  };

  return (
    <aside
      role="dialog"
      aria-label="Install CVSZconnect"
      className="fixed inset-x-3 bottom-3 z-[100] mx-auto max-w-md rounded-2xl border border-white/20 bg-[#173f35] p-3 text-white shadow-2xl sm:bottom-5"
    >
      <button
        type="button"
        aria-label="Hide install prompt"
        onClick={() => setVisible(false)}
        className="absolute right-2 top-2 rounded-full p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
      <div className="flex items-center gap-3 pr-7">
        <img src="/icon-192.png" alt="" className="h-12 w-12 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">Install CVSZconnect</p>
          <p className="mt-0.5 text-xs leading-relaxed text-white/75">
            {isIos
              ? "Tap Share, then Add to Home Screen."
              : "Keep CVSZconnect on your device for quick, reliable access."}
          </p>
        </div>
      </div>
      {isIos ? (
        <>
          <div className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-[#173f35]">
            <Share className="h-4 w-4" />
            Share &gt; Add to Home Screen
          </div>
          <p className="mt-1.5 text-center text-[9px] leading-none text-white/60">
            powered by Tankisol Store
          </p>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={install}
            disabled={!installEvent}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-[#173f35] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            Install app
          </button>
          <p className="mt-1.5 text-center text-[9px] leading-none text-white/60">
            powered by Tankisol Store
          </p>
        </>
      )}
    </aside>
  );
}

function NotFoundComponent() {
  if (
    typeof window !== "undefined" &&
    (window.location.pathname === "/verify" ||
      window.location.pathname.startsWith("/verify/"))
  ) {
    return <VerifyPage />;
  }
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Each page defines its own title and description.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#173f35" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "CVSZconnect" },
      { name: "mobile-web-app-capable", content: "yes" },
      { title: "CVSZconnect" },
      { name: "description", content: "Council of Veterinary Surgeons of Zimbabwe — professional member and Registrar platform." },
      { name: "author", content: "Council of Veterinary Surgeons of Zimbabwe" },
      { property: "og:title", content: "CVSZconnect" },
      { property: "og:description", content: "Council of Veterinary Surgeons of Zimbabwe — professional member and Registrar platform." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const isPublicVerificationRoute =
    router.state.location.pathname === "/verify" ||
    router.state.location.pathname.startsWith("/verify/");
  const notificationTimeout = useRef<number | undefined>(undefined);
  const [arrivalNotification, setArrivalNotification] = useState<{
    title: string;
  } | null>(null);

  useEffect(() => {
    hydrateStore();

    const unlockAudio = () => {
      void unlockNotificationAudio();
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      window.removeEventListener("touchstart", unlockAudio);
      window.removeEventListener("touchstart", unlockAudio);
    };
    window.addEventListener("pointerdown", unlockAudio);
    window.addEventListener("keydown", unlockAudio);
    window.addEventListener("touchstart", unlockAudio, { passive: true });

    const unlockNotifications = () => {
      if (
        "Notification" in window &&
        Notification.permission === "default"
      ) {
        void Notification.requestPermission();
      }
    };
    window.addEventListener("pointerdown", unlockNotifications, { once: true });

    const onNotification = (event: Event) => {
      const detail = (event as CustomEvent<{ title?: string; body?: string }>).detail;
      if (!detail) return;
      setArrivalNotification({ title: detail.title ?? "New notification" });
      if (notificationTimeout.current) window.clearTimeout(notificationTimeout.current);
      notificationTimeout.current = window.setTimeout(() => setArrivalNotification(null), 7000);
      if (notificationAudioUnlocked) {
        void playNotificationFallback();
      }

      if (
        document.hidden &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        new Notification(detail.title ?? "CVSZconnect", {
          body: detail.body,
          icon: "/icon-192.png",
          tag: "cvszconnect-notification",
        });
      }
    };
    window.addEventListener("cvsz-notification", onNotification);

    return () => {
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      window.removeEventListener("pointerdown", unlockNotifications);
      window.removeEventListener("cvsz-notification", onNotification);
      if (notificationTimeout.current) window.clearTimeout(notificationTimeout.current);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      {arrivalNotification && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed inset-x-3 top-[max(12px,env(safe-area-inset-top))] z-[2147483647] mx-auto flex w-[calc(100%-1.5rem)] max-w-md items-start gap-3 rounded-2xl border border-white/15 bg-[#173f35] px-4 py-3.5 text-white shadow-[0_16px_40px_rgba(15,45,36,0.38)]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#d9b44a] text-[#173f35]">
            <Bell className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d9b44a]">
              CVSZconnect
            </p>
            <p className="mt-0.5 text-sm font-semibold leading-snug">
              {arrivalNotification.title}
            </p>
          </div>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setArrivalNotification(null)}
            className="rounded-full p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {!isPublicVerificationRoute && <PwaInstallPrompt />}
      <Toaster position="top-center" richColors closeButton />
    </QueryClientProvider>
  );
}
