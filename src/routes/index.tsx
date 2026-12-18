import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, ChevronDown, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Field, inputClass, Logo } from "@/components/shared/ui";
import {
  createMemberAccount,
  getActiveRegistrationCategories,
  getMemberLoginStatus,
  requestMemberEmailOtp,
  resetMemberPin,
  signInMember,
  verifyMemberEmailOtp,
  type NewMemberRegistration,
} from "@/lib/member-auth";
import { isSavedPaymentEmail } from "@/lib/member-payment";
import { isProvinceBoundaryCollection, provinceAtCoordinates } from "@/lib/province-location";
import { pageHead } from "@/lib/page-meta";

export const Route = createFileRoute("/")({
  head: () => pageHead("Sign in"),
  component: Welcome,
});

const COUNTRY_CODES = [
  { country: "Zimbabwe", code: "+263" },
  { country: "South Africa", code: "+27" },
  { country: "Zambia", code: "+260" },
  { country: "Botswana", code: "+267" },
  { country: "Malawi", code: "+265" },
  { country: "Mozambique", code: "+258" },
];
const ZIMBABWE_PROVINCES = [
  "Harare",
  "Bulawayo",
  "Manicaland",
  "Mashonaland Central",
  "Mashonaland East",
  "Mashonaland West",
  "Masvingo",
  "Matabeleland North",
  "Matabeleland South",
  "Midlands",
  "Diaspora",
];
const authMainClass =
  "auth-content relative z-10 flex min-h-dvh flex-col justify-center px-6 py-8 sm:min-h-[calc(100dvh-40px)]";

function normalizePhone(value: string, countryCode: string) {
  let digits = value.replace(/\D/g, "");
  const countryDigits = countryCode.replace(/\D/g, "");
  if (digits.startsWith(countryDigits)) digits = digits.slice(countryDigits.length);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

function Welcome() {
  const nav = useNavigate();
  const [countryCode, setCountryCode] = useState("+263");
  const [phone, setPhone] = useState("");
  const [verificationPhone, setVerificationPhone] = useState("");
  const [memberId, setMemberId] = useState("");
  const [otp, setOtp] = useState("");
  const [otpChallengeId, setOtpChallengeId] = useState("");
  const [otpEmailHint, setOtpEmailHint] = useState("");
  const [pin, setPin] = useState("");
  const [pinConfirmation, setPinConfirmation] = useState("");
  const [otpForPinReset, setOtpForPinReset] = useState(false);
  const [step, setStep] = useState<
    "phone" | "register" | "otp" | "pin-login" | "pin-create" | "pin-confirm"
  >("phone");
  const [newRegistration, setNewRegistration] = useState(false);
  const [registrationCategories, setRegistrationCategories] = useState<string[]>([]);
  const [registration, setRegistration] = useState<NewMemberRegistration | null>(null);
  const [selectedProvince, setSelectedProvince] = useState("");
  const [isLocatingProvince, setIsLocatingProvince] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");
  const provinceManuallySelected = useRef(false);
  const locationRequestStarted = useRef(false);
  const [error, setError] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(60);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);

  const detectProvinceFromLocation = useCallback(async () => {
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setLocationMessage(
        "Location detection requires HTTPS on this device. Choose a province manually.",
      );
      return;
    }
    if (!navigator.geolocation) {
      setLocationMessage("Location is unavailable. Choose a province or Diaspora manually.");
      return;
    }

    setIsLocatingProvince(true);
    setLocationMessage("Checking your location to suggest a province…");
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          maximumAge: 60_000,
          timeout: 10_000,
        });
      });
      const response = await fetch("/data/zimbabwe-provinces.geojson");
      if (!response.ok) throw new Error("Province boundaries could not be loaded.");
      const boundaries: unknown = await response.json();
      if (!isProvinceBoundaryCollection(boundaries)) {
        throw new Error("Province boundaries could not be read.");
      }
      const province = provinceAtCoordinates(
        position.coords.longitude,
        position.coords.latitude,
        boundaries,
      );
      if (!provinceManuallySelected.current) setSelectedProvince(province);
      setLocationMessage(
        provinceManuallySelected.current
          ? "Your manual province selection has been kept."
          : `${province} selected from your location. You can change it below.`,
      );
    } catch (cause) {
      const locationError = cause as GeolocationPositionError;
      if (typeof locationError.code === "number") {
        const message =
          locationError.code === locationError.PERMISSION_DENIED
            ? "Location access was denied. Choose a province or Diaspora manually."
            : "Unable to determine your location. Choose a province or Diaspora manually.";
        setLocationMessage(message);
      } else {
        setLocationMessage("Unable to load province boundaries. Choose a province manually.");
      }
    } finally {
      setIsLocatingProvince(false);
    }
  }, []);

  useEffect(() => {
    if (step !== "register" || locationRequestStarted.current) return;
    locationRequestStarted.current = true;
    void detectProvinceFromLocation();
  }, [step, detectProvinceFromLocation]);

  const sendOtp = async (phoneNumber: string, contactEmail?: string) => {
    setError("");
    setOtp("");
    setOtpChallengeId("");
    setOtpEmailHint("");
    setResendSeconds(0);
    setIsSendingOtp(true);
    try {
      const result = await requestMemberEmailOtp({
        data: { phone: phoneNumber, ...(contactEmail ? { contactEmail } : {}) },
      });
      setOtpChallengeId(result.challengeId);
      setOtpEmailHint(result.emailHint);
      setResendSeconds(result.resendAfterSeconds);
      toast.success("Verification code sent", {
        description: `Check ${result.emailHint} for your six-digit code.`,
      });
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to send the verification email.");
      return false;
    } finally {
      setIsSendingOtp(false);
    }
  };

  useEffect(() => {
    if (step !== "otp" || resendSeconds === 0) return;
    const timer = window.setTimeout(() => setResendSeconds((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [step, resendSeconds]);

  const continueWithPhone = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = normalizePhone(phone, countryCode);
    if (normalized.length < 7) {
      setError("Enter a valid mobile number.");
      return;
    }

    try {
      const canonicalPhone = `${countryCode}${normalized}`;
      const status = await getMemberLoginStatus(canonicalPhone);
      setMemberId(canonicalPhone);
      const formattedNumber = normalized.match(/^(\d{2})(\d{3})(\d{4})$/);
      setVerificationPhone(
        `${countryCode} ${
          formattedNumber
            ? `${formattedNumber[1]} ${formattedNumber[2]} ${formattedNumber[3]}`
            : normalized
        }`,
      );
      if (!status.found) {
        const categories = await getActiveRegistrationCategories();
        if (!categories.length) {
          setError("Registration categories are not available. Please contact the Council.");
          return;
        }
        setNewRegistration(true);
        setRegistrationCategories(categories);
        setRegistration(null);
        setSelectedProvince("");
        provinceManuallySelected.current = false;
        setLocationMessage("");
        locationRequestStarted.current = false;
        setOtp("");
        setOtpChallengeId("");
        setOtpEmailHint("");
        setPin("");
        setPinConfirmation("");
        setOtpForPinReset(false);
        setStep("register");
        setError("");
        return;
      }
      setNewRegistration(false);
      setRegistration(null);
      setOtp("");
      setOtpChallengeId("");
      setOtpEmailHint("");
      setPin("");
      setPinConfirmation("");
      setOtpForPinReset(false);
      setError("");
      if (status.linked) {
        setStep("pin-login");
      } else if (await sendOtp(canonicalPhone)) {
        setStep("otp");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to check this mobile number.");
    }
  };

  const continueRegistration = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const fullName = String(form.get("fullName") ?? "").trim();
    const contactEmail = String(form.get("contactEmail") ?? "").trim();
    const province = selectedProvince;
    const registrationCategory = String(form.get("registrationCategory") ?? "");
    if (!fullName) {
      setError("Enter your full name.");
      return;
    }
    if (!isSavedPaymentEmail(contactEmail)) {
      setError("Enter a valid contact email address.");
      return;
    }
    if (!province || !registrationCategories.includes(registrationCategory)) {
      setError("Select your province and registration category.");
      return;
    }
    setRegistration({ fullName, contactEmail, province, registrationCategory });
    if (await sendOtp(memberId, contactEmail)) {
      setStep("otp");
    }
  };

  const verifyCode = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!otpChallengeId) {
      setError("Request a verification code before continuing.");
      return;
    }
    setIsVerifyingOtp(true);
    setError("");
    try {
      await verifyMemberEmailOtp({
        data: { phone: memberId, challengeId: otpChallengeId, code: otp },
      });
      setPin("");
      setPinConfirmation("");
      setStep("pin-create");
      toast.success("Email verified");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to verify the email code.");
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const backToPhone = () => {
    setStep("phone");
    setOtp("");
    setOtpChallengeId("");
    setOtpEmailHint("");
    setPin("");
    setPinConfirmation("");
    setOtpForPinReset(false);
    setNewRegistration(false);
    setRegistration(null);
    setSelectedProvince("");
    provinceManuallySelected.current = false;
    locationRequestStarted.current = false;
    setLocationMessage("");
    setError("");
  };

  const continuePinSetup = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPinConfirmation("");
    setError("");
    setStep("pin-confirm");
  };

  const confirmPin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pin !== pinConfirmation) {
      setPinConfirmation("");
      setError("Those PINs don't match. Please confirm your PIN again.");
      return;
    }
    try {
      if (otpForPinReset) {
        await resetMemberPin({
          data: { phone: memberId, pin, challengeId: otpChallengeId },
        });
        await signInMember(memberId, pin);
        toast.success("PIN updated");
      } else {
        const assignedNumber = await createMemberAccount(
          memberId,
          pin,
          otpChallengeId,
          registration ?? undefined,
        );
        if (registration) {
          if (!assignedNumber) {
            throw new Error("Unable to generate your CVSZ registration number.");
          }
          toast.success("Registration complete", {
            description: `Your CVSZ registration number is ${assignedNumber}. Your membership is active.`,
          });
        } else {
          toast.success("Account created");
        }
      }
      void nav({ to: "/app" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save your PIN.");
    }
  };

  const loginWithPin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await signInMember(memberId, pin);
      toast.success("Welcome back");
      void nav({ to: "/app" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to verify your PIN.");
    }
  };

  const resetPinWithOtp = async () => {
    setOtpForPinReset(true);
    setPin("");
    setPinConfirmation("");
    if (await sendOtp(memberId)) {
      setStep("otp");
    }
  };

  const goBack = () => {
    if (step === "pin-confirm") {
      setPinConfirmation("");
      setError("");
      setStep("pin-create");
    } else if (step === "pin-create") {
      setError("");
      setStep("otp");
    } else if (step === "otp" && otpForPinReset) {
      setOtpForPinReset(false);
      setOtp("");
      setOtpChallengeId("");
      setOtpEmailHint("");
      setError("");
      setStep("pin-login");
    } else if (step === "otp" && newRegistration) {
      setOtp("");
      setOtpChallengeId("");
      setOtpEmailHint("");
      setError("");
      setStep("register");
    } else {
      backToPhone();
    }
  };

  return (
    <div className="auth-page min-h-dvh bg-soft-green flex justify-center">
      <section className="auth-screen relative min-h-dvh w-full max-w-[500px] overflow-hidden bg-background shadow-xl">
        {step === "phone" ? (
          <>
            <main className={authMainClass}>
              <div className="flex justify-center">
                <Logo className="h-32 w-40" />
              </div>
              <div className="mt-4 text-center">
                <h1 className="text-xl font-semibold text-deep-green">CVSZ Connect</h1>
                <p className="mt-1 text-base leading-snug text-muted-foreground">
                  Enter your mobile number to sign in or register.
                </p>
              </div>

              <form className="mt-5" onSubmit={continueWithPhone}>
                <div className="overflow-hidden rounded-xl border border-border bg-background">
                  <label className="flex h-12 items-center gap-3 border-b border-border px-4">
                    <Phone className="shrink-0 text-primary" size={22} fill="currentColor" />
                    <span className="sr-only">Country</span>
                    <select
                      aria-label="Country"
                      value={countryCode}
                      onChange={(event) => setCountryCode(event.target.value)}
                      className="min-w-0 flex-1 appearance-none bg-transparent text-base outline-none"
                    >
                      {COUNTRY_CODES.map(({ country, code }) => (
                        <option key={code} value={code}>
                          {country} ({code})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="shrink-0 text-primary" size={22} />
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    aria-label="Mobile number"
                    placeholder="Enter mobile number"
                    required
                    value={phone}
                    onChange={(event) => {
                      setPhone(event.target.value);
                      setError("");
                    }}
                    className="h-12 w-full bg-transparent px-4 text-base outline-none placeholder:text-muted-foreground"
                  />
                </div>
                {error && (
                  <p role="alert" className="mt-3 text-sm text-destructive">
                    {error}
                  </p>
                )}
                <label className="mt-4 flex items-start gap-2 text-sm leading-5">
                  <input
                    type="checkbox"
                    required
                    checked={termsAccepted}
                    onChange={(event) => setTermsAccepted(event.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                  />
                  <span>I agree to the Terms and Conditions</span>
                </label>
                <Button
                  type="submit"
                  disabled={!termsAccepted || isSendingOtp}
                  className="mt-4 h-12 w-full justify-between rounded-xl bg-primary px-5 text-base font-semibold hover:bg-primary/90"
                >
                  <span className="flex-1 text-center">
                    {isSendingOtp ? "SENDING CODE…" : "CONTINUE"}
                  </span>
                  <ArrowRight size={20} />
                </Button>
              </form>
            </main>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={goBack}
              aria-label={
                step === "register"
                  ? "Back to mobile number"
                  : step === "pin-login"
                    ? "Back to mobile number"
                    : step === "pin-confirm"
                      ? "Back to create PIN"
                      : otpForPinReset
                        ? "Back to PIN"
                        : "Back to verification"
              }
              className="absolute left-7 top-5 z-20 rounded-full p-2 text-deep-green hover:bg-secondary"
            >
              <ArrowLeft size={27} />
            </button>

            {step === "register" && (
              <main className="auth-content relative z-10 flex min-h-dvh max-h-dvh flex-col justify-start overflow-y-auto px-6 pb-8 pt-16 sm:min-h-[calc(100dvh-40px)]">
                <div className="flex justify-center">
                  <Logo className="h-32 w-40" />
                </div>
                <div className="mt-4 flex items-center justify-center gap-4">
                  <span className="rounded-full bg-secondary px-5 py-2 text-sm font-semibold text-foreground">
                    Step 2 of 4
                  </span>
                  <div className="flex gap-1.5" aria-label="Step 2 of 4">
                    <span className="h-2.5 w-7 rounded-full bg-primary sm:w-14" />
                    <span className="h-2.5 w-7 rounded-full bg-primary sm:w-14" />
                    <span className="h-2.5 w-7 rounded-full bg-border sm:w-14" />
                    <span className="h-2.5 w-7 rounded-full bg-border sm:w-14" />
                  </div>
                </div>
                <div className="mt-4 text-center">
                  <h1 className="text-2xl font-bold text-deep-green">Create your account</h1>
                  <p className="mt-2 text-base leading-snug text-muted-foreground">
                    Enter your CVSZ membership details to register {verificationPhone}.
                  </p>
                </div>
                <form className="mt-5 grid gap-3" onSubmit={continueRegistration}>
                  <Field label="Full name">
                    <input
                      name="fullName"
                      autoComplete="name"
                      required
                      defaultValue={registration?.fullName ?? ""}
                      className={inputClass}
                    />
                  </Field>
                  <p className="text-sm text-muted-foreground">
                    Your CVSZ registration number will be generated automatically when you submit.
                  </p>
                  <Field label="Contact email address *">
                    <input
                      key="contact-email-address"
                      name="contactEmail"
                      type="email"
                      autoComplete="off"
                      required
                      defaultValue={
                        registration?.contactEmail && isSavedPaymentEmail(registration.contactEmail)
                          ? registration.contactEmail
                          : ""
                      }
                      className={inputClass}
                    />
                  </Field>
                  <p className="text-sm text-muted-foreground">
                    We use this address for payment receipts and Council communications.
                  </p>
                  <Field label="Province">
                    <select
                      name="province"
                      required
                      value={selectedProvince}
                      onChange={(event) => {
                        provinceManuallySelected.current = true;
                        setSelectedProvince(event.target.value);
                        setLocationMessage("Province selected manually.");
                      }}
                      className={inputClass}
                    >
                      <option value="" disabled>
                        Select province
                      </option>
                      {ZIMBABWE_PROVINCES.map((province) => (
                        <option key={province} value={province}>
                          {province}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <div className="-mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span role="status">
                      {isLocatingProvince ? "Checking your location…" : locationMessage}
                    </span>
                    <button
                      type="button"
                      disabled={isLocatingProvince}
                      onClick={() => {
                        provinceManuallySelected.current = false;
                        void detectProvinceFromLocation();
                      }}
                      className="font-semibold text-primary hover:underline disabled:opacity-50"
                    >
                      {isLocatingProvince ? "Locating…" : "Use my location"}
                    </button>
                  </div>
                  <Field label="Registration category">
                    <select
                      name="registrationCategory"
                      required
                      defaultValue={registration?.registrationCategory ?? ""}
                      className={inputClass}
                    >
                      <option value="" disabled>
                        Select category
                      </option>
                      {registrationCategories.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Registration makes your membership active immediately. Add your National ID No.
                    to your profile before making your annual subscription payment.
                  </p>
                  {error && (
                    <p role="alert" className="text-sm text-destructive">
                      {error}
                    </p>
                  )}
                  <Button
                    type="submit"
                    disabled={isSendingOtp}
                    className="mt-1 h-12 w-full justify-between rounded-xl bg-primary px-5 text-base font-semibold hover:bg-primary/90"
                  >
                    <span className="flex-1 text-center">
                      {isSendingOtp ? "SENDING CODE…" : "CONTINUE"}
                    </span>
                    <ArrowRight size={20} />
                  </Button>
                </form>
              </main>
            )}

            {step === "otp" && (
              <main className={authMainClass}>
                <div className="flex justify-center">
                  <Logo className="h-32 w-40" />
                </div>

                <div className="mt-4 flex items-center justify-center gap-4">
                  <span className="rounded-full bg-secondary px-5 py-2 text-sm font-semibold text-foreground">
                    {newRegistration ? "Step 3 of 4" : "Step 2 of 3"}
                  </span>
                  <div
                    className="flex gap-1.5"
                    aria-label={newRegistration ? "Step 3 of 4" : "Step 2 of 3"}
                  >
                    {newRegistration ? (
                      <>
                        <span className="h-2.5 w-7 rounded-full bg-primary sm:w-14" />
                        <span className="h-2.5 w-7 rounded-full bg-primary sm:w-14" />
                        <span className="h-2.5 w-7 rounded-full bg-primary sm:w-14" />
                        <span className="h-2.5 w-7 rounded-full bg-border sm:w-14" />
                      </>
                    ) : (
                      <>
                        <span className="h-2.5 w-14 rounded-full bg-primary" />
                        <span className="h-2.5 w-14 rounded-full bg-primary" />
                        <span className="h-2.5 w-14 rounded-full bg-border" />
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-4 text-center">
                  <h1 className="text-2xl font-bold text-deep-green">Verify your email</h1>
                  <p className="mt-2 text-base leading-snug text-muted-foreground">
                    Enter the six-digit code sent to{" "}
                    <span className="font-medium text-foreground">
                      {otpEmailHint || "your contact email"}
                    </span>
                  </p>
                </div>

                <form className="mt-6" onSubmit={verifyCode}>
                  <InputOTP
                    maxLength={6}
                    pattern="[0-9]*"
                    value={otp}
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    onChange={(value) => {
                      setOtp(value);
                      setError("");
                    }}
                    containerClassName="justify-center gap-2"
                    aria-label="6-digit verification code"
                  >
                    <InputOTPGroup className="w-full justify-between gap-2">
                      {Array.from({ length: 6 }, (_, index) => (
                        <InputOTPSlot
                          key={index}
                          index={index}
                          className="h-12 min-w-0 flex-1 rounded-lg border border-input text-xl first:border last:border"
                        />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm">
                    <span>Need a new code?</span>
                    {resendSeconds > 0 ? (
                      <span className="font-semibold text-primary">Resend in {resendSeconds}s</span>
                    ) : (
                      <button
                        type="button"
                        disabled={isSendingOtp}
                        onClick={() =>
                          void sendOtp(
                            memberId,
                            newRegistration ? registration?.contactEmail : undefined,
                          )
                        }
                        className="font-semibold text-primary hover:underline"
                      >
                        {isSendingOtp ? "Sending…" : "Resend code"}
                      </button>
                    )}
                  </div>
                  {error && (
                    <p role="alert" className="mt-4 text-center text-sm text-destructive">
                      {error}
                    </p>
                  )}
                  <Button
                    type="submit"
                    variant="gold"
                    className="mt-8 h-12 w-full rounded-xl bg-primary text-base font-semibold text-primary-foreground hover:bg-primary/90"
                    disabled={otp.length !== 6 || !otpChallengeId || isVerifyingOtp}
                  >
                    {isVerifyingOtp ? "VERIFYING…" : "VERIFY"}
                  </Button>
                  <p className="mt-3 text-center text-xs text-muted-foreground">
                    The code expires after 10 minutes. Check your spam folder if it does not arrive.
                  </p>
                </form>
              </main>
            )}

            {step === "pin-login" && (
              <main className={authMainClass}>
                <div className="flex justify-center">
                  <Logo className="h-32 w-40" />
                </div>
                <div className="mt-4 text-center">
                  <h1 className="text-2xl font-bold text-deep-green">Enter your PIN</h1>
                  <p className="mt-2 text-base text-muted-foreground">
                    Welcome back. Enter your 6-digit PIN.
                  </p>
                  <p className="mt-1 text-sm font-medium text-foreground">{verificationPhone}</p>
                </div>
                <form className="mt-6" onSubmit={loginWithPin}>
                  <InputOTP
                    maxLength={6}
                    pattern="[0-9]*"
                    value={pin}
                    onChange={(value) => {
                      setPin(value);
                      setError("");
                    }}
                    containerClassName="justify-center gap-2"
                    aria-label="6-digit PIN"
                  >
                    <InputOTPGroup className="w-full justify-between gap-2">
                      {Array.from({ length: 6 }, (_, index) => (
                        <InputOTPSlot
                          key={index}
                          index={index}
                          className="h-12 min-w-0 flex-1 rounded-lg border border-input text-xl first:border last:border"
                        />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                  {error && (
                    <p role="alert" className="mt-4 text-center text-sm text-destructive">
                      {error}
                    </p>
                  )}
                  <Button
                    type="submit"
                    variant="gold"
                    className="mt-8 h-12 w-full rounded-xl bg-primary text-base font-semibold text-primary-foreground hover:bg-primary/90"
                    disabled={pin.length !== 6}
                  >
                    CONTINUE
                  </Button>
                  <div className="mt-4 text-center">
                    <button
                      type="button"
                      onClick={resetPinWithOtp}
                      className="text-sm font-semibold text-primary hover:underline"
                    >
                      Forgot PIN? Verify your number
                    </button>
                  </div>
                  <p className="mt-4 text-center text-xs text-muted-foreground">
                    Your PIN is verified by Supabase Authentication.
                  </p>
                </form>
              </main>
            )}

            {(step === "pin-create" || step === "pin-confirm") && (
              <main className={authMainClass}>
                <div className="flex justify-center">
                  <Logo className="h-32 w-40" />
                </div>
                <div className="mt-4 flex items-center justify-center gap-4">
                  <span className="rounded-full bg-secondary px-5 py-2 text-sm font-semibold text-foreground">
                    {newRegistration ? "Step 4 of 4" : "Step 3 of 3"}
                  </span>
                  <div
                    className="flex gap-1.5"
                    aria-label={newRegistration ? "Step 4 of 4" : "Step 3 of 3"}
                  >
                    <span className="h-2.5 w-7 rounded-full bg-primary sm:w-14" />
                    <span className="h-2.5 w-7 rounded-full bg-primary sm:w-14" />
                    <span className="h-2.5 w-7 rounded-full bg-primary sm:w-14" />
                    {newRegistration && (
                      <span className="h-2.5 w-7 rounded-full bg-primary sm:w-14" />
                    )}
                  </div>
                </div>
                <div className="mt-4 text-center">
                  <h1 className="text-2xl font-bold text-deep-green">
                    {step === "pin-create" ? "Create your PIN" : "Confirm your PIN"}
                  </h1>
                  <p className="mt-2 text-base text-muted-foreground">
                    {step === "pin-create"
                      ? otpForPinReset
                        ? "Choose a new 6-digit PIN to continue."
                        : "Choose a 6-digit PIN to use when you return."
                      : "Enter your new PIN once more."}
                  </p>
                </div>
                <form
                  className="mt-6"
                  onSubmit={step === "pin-create" ? continuePinSetup : confirmPin}
                >
                  <InputOTP
                    maxLength={6}
                    pattern="[0-9]*"
                    value={step === "pin-create" ? pin : pinConfirmation}
                    onChange={(value) => {
                      if (step === "pin-create") setPin(value);
                      else setPinConfirmation(value);
                      setError("");
                    }}
                    containerClassName="justify-center gap-2"
                    aria-label={
                      step === "pin-create" ? "Create 6-digit PIN" : "Confirm 6-digit PIN"
                    }
                  >
                    <InputOTPGroup className="w-full justify-between gap-2">
                      {Array.from({ length: 6 }, (_, index) => (
                        <InputOTPSlot
                          key={index}
                          index={index}
                          className="h-12 min-w-0 flex-1 rounded-lg border border-input text-xl first:border last:border"
                        />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                  {error && (
                    <p role="alert" className="mt-4 text-center text-sm text-destructive">
                      {error}
                    </p>
                  )}
                  <Button
                    type="submit"
                    variant="gold"
                    className="mt-8 h-12 w-full rounded-xl bg-primary text-base font-semibold text-primary-foreground hover:bg-primary/90"
                    disabled={
                      step === "pin-create" ? pin.length !== 6 : pinConfirmation.length !== 6
                    }
                  >
                    {step === "pin-create" ? "CONTINUE" : "SAVE PIN"}
                  </Button>
                  <p className="mt-4 text-center text-xs text-muted-foreground">
                    Your PIN is securely managed by Supabase Authentication.
                  </p>
                </form>
              </main>
            )}
            <div className="auth-bottom-wave pointer-events-none absolute inset-x-0 bottom-0 h-20" />
          </>
        )}
      </section>
    </div>
  );
}
