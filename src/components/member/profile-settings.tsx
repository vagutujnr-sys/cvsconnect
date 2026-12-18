import { useState } from "react";
import { Download, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, inputClass, Modal } from "@/components/shared/ui";
import { hasMemberPin, saveMemberPin, updateMember, verifyMemberPin } from "@/lib/app-store";
import type { Member } from "@/lib/types";

export function PinManagementForm({ memberId, onDone }: { memberId: string; onDone: () => void }) {
  const pinIsSet = hasMemberPin(memberId);
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (!/^\d{6}$/.test(newPin)) {
      setError("Your new PIN must contain exactly 6 digits.");
      return;
    }
    if (newPin !== confirmation) {
      setError("The new PINs do not match.");
      return;
    }
    if (pinIsSet && !/^\d{6}$/.test(currentPin)) {
      setError("Enter your current 6-digit PIN.");
      return;
    }

    setSaving(true);
    try {
      if (pinIsSet && !(await verifyMemberPin(memberId, currentPin))) {
        setError("Your current PIN is incorrect.");
        return;
      }

      await saveMemberPin(memberId, newPin);
      toast.success(pinIsSet ? "PIN changed successfully" : "PIN set successfully");
      onDone();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update your PIN.");
    } finally {
      setSaving(false);
    }
  };

  const handlePinChange = (value: string, setValue: (nextValue: string) => void) => {
    setValue(value.replace(/\D/g, "").slice(0, 6));
    setError("");
  };

  return (
    <form className="space-y-4" onSubmit={submit}>
      {pinIsSet && (
        <Field label="Current PIN">
          <input
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            maxLength={6}
            pattern="[0-9]{6}"
            required
            value={currentPin}
            onChange={(event) => handlePinChange(event.target.value, setCurrentPin)}
            className={inputClass}
          />
        </Field>
      )}
      <Field label={pinIsSet ? "New PIN" : "Create PIN"}>
        <input
          type="password"
          inputMode="numeric"
          autoComplete="new-password"
          maxLength={6}
          pattern="[0-9]{6}"
          required
          value={newPin}
          onChange={(event) => handlePinChange(event.target.value, setNewPin)}
          className={inputClass}
        />
      </Field>
      <Field label="Confirm new PIN">
        <input
          type="password"
          inputMode="numeric"
          autoComplete="new-password"
          maxLength={6}
          pattern="[0-9]{6}"
          required
          value={confirmation}
          onChange={(event) => handlePinChange(event.target.value, setConfirmation)}
          className={inputClass}
        />
      </Field>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? "Saving..." : pinIsSet ? "Change PIN" : "Set PIN"}
      </Button>
    </form>
  );
}

export function WhatsAppNotificationPreference({ member }: { member: Member }) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-lg border p-4">
      <span>
        <span className="block text-sm font-medium">Receive notifications via WhatsApp</span>
        <span className="mt-1 block text-xs text-muted-foreground">
          Save your opt-in preference. WhatsApp delivery is not configured yet.
        </span>
      </span>
      <input
        type="checkbox"
        checked={member.whatsappNotifications}
        onChange={(event) => {
          void updateMember(member.id, { whatsappNotifications: event.target.checked })
            .then(() => toast.success("Preference saved."))
            .catch((cause: unknown) => toast.error(cause instanceof Error ? cause.message : "Unable to save preference."));
        }}
        className="h-4 w-4 shrink-0 accent-primary"
      />
    </label>
  );
}

export function ProfileAccountSettings({
  member,
  pinIsSet,
}: {
  member: Member;
  pinIsSet: boolean;
}) {
  const [pinManagerOpen, setPinManagerOpen] = useState(false);

  return (
    <>
      <div className="mt-5 space-y-4">
        <section className="flex items-center gap-3 rounded-lg border bg-background p-4">
          <KeyRound className="shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">PIN Management</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {pinIsSet ? "Update your 6-digit sign-in PIN." : "Set up a 6-digit sign-in PIN."}
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => setPinManagerOpen(true)}>
            {pinIsSet ? "Change" : "Set up"}
          </Button>
        </section>
        <div>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled
            aria-label="Download Regulated Certificates, coming soon"
          >
            <Download />
            Download Regulated Certificates
          </Button>
          <p className="mt-1.5 text-center text-xs text-muted-foreground">
            All Verified Vets should use these.
          </p>
        </div>
        <WhatsAppNotificationPreference member={member} />
      </div>
      <Modal
        open={pinManagerOpen}
        onClose={() => setPinManagerOpen(false)}
        title={pinIsSet ? "Change your PIN" : "Set up your PIN"}
        description="Use a 6-digit PIN to sign in to your account."
      >
        <PinManagementForm memberId={member.id} onDone={() => setPinManagerOpen(false)} />
      </Modal>
    </>
  );
}
