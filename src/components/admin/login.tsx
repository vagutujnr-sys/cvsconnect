import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Logo } from "@/components/shared/ui";
import { startAdminSession } from "@/lib/admin-auth";

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!/^\d{6}$/.test(pin)) {
      setError("Enter the 6-digit admin PIN.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await startAdminSession(pin);
      toast.success("Registrar portal opened.");
      await navigate({ to: "/admin", replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Invalid admin PIN.");
      setPin("");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-dvh bg-deep-green flex items-center justify-center px-5 py-10">
      <section className="w-full max-w-md rounded-xl bg-background p-6 sm:p-8 shadow-xl">
        <div className="text-center">
          <Logo className="h-20 w-20 mx-auto" />
          <div className="mt-4 flex items-center justify-center gap-2 text-primary">
            <LockKeyhole size={20} />
            <h1 className="text-xl font-bold">Registrar Portal</h1>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">Enter your 6-digit admin PIN.</p>
        </div>
        <form className="mt-7" onSubmit={submit}>
          <InputOTP
            maxLength={6}
            pattern="[0-9]*"
            value={pin}
            onChange={(value) => {
              setPin(value);
              setError("");
            }}
            containerClassName="justify-center gap-2"
            aria-label="6-digit admin PIN"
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
          <Button type="submit" variant="gold" className="mt-6 w-full h-12" disabled={loading}>
            {loading ? "Opening portal…" : "Open Admin"}
          </Button>
        </form>
      </section>
    </main>
  );
}
