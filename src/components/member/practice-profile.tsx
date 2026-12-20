import { useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  MapPin,
  Plus,
  FileText,
  Upload,
  ChevronRight,
  UserRound,
  GraduationCap,
  CreditCard,
  History,
  Settings,
  Phone,
  Pencil,
  Download,
  LogOut,
  Camera,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MemberLayout } from "./layout";
import { ProfileAccountSettings } from "./profile-settings";
import {
  Field,
  inputClass,
  Modal,
  Status,
  Avatar,
  Logo,
  SearchBox,
  Empty,
  FilterBar,
} from "@/components/shared/ui";
import {
  hasMemberPin,
  logoutCurrentMember,
  savePractice,
  signedMemberFileUrl,
  uploadMemberFile,
  useAppState,
  useCurrentMember,
  updateMember,
} from "@/lib/app-store";
import { fmtDate, fmtLong, downloadFile } from "@/lib/format";
import { getSupabaseClient } from "@/lib/supabase";
import { isVisibleInMemberPaymentHistory } from "@/lib/member-payment";
import type { Member, Practice } from "@/lib/types";
const services = [
  "Small Animal",
  "Large Animal",
  "Surgery",
  "Vaccinations",
  "Wildlife",
  "Diagnostic Imaging",
  "Herd Health",
  "Emergency Care",
];
export function PracticeForm({ practice, onDone }: { practice?: Practice; onDone: () => void }) {
  const [selected, setSelected] = useState(practice?.services ?? []);
  const [location, setLocation] = useState(practice?.location ?? "");
  const [uploads, setUploads] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected.length) {
      toast.error("Select at least one service.");
      return;
    }
    const formData = new FormData(event.currentTarget);
    const value = (key: string) => String(formData.get(key) ?? "").trim();
    setSaving(true);
    try {
      await savePractice({
        ...(practice ? { id: practice.id } : {}),
        name: value("name"),
        address: value("address"),
        city: value("city"),
        phone: value("phone"),
        email: value("email"),
        category: value("category"),
        services: selected,
        location,
        documents: [],
        uploads,
      });
      toast.success(practice ? "Practice details updated." : "Practice submitted for review.");
      onDone();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Unable to save practice details.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <form className="space-y-4" onSubmit={(event) => void submit(event)}>
      <Field label="Practice Name *">
        <input name="name" required defaultValue={practice?.name} className={inputClass} />
      </Field>
      <Field label="Physical Address *">
        <input name="address" required defaultValue={practice?.address} className={inputClass} />
      </Field>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Province / City *">
          <select name="city" required defaultValue={practice?.city ?? ""} className={inputClass}>
            <option value="" disabled>
              Select province or city
            </option>
            {[
              "Harare",
              "Bulawayo",
              "Gweru",
              "Marondera",
              "Mutare",
              "Masvingo",
              "Hwange",
              "Bindura",
              "Chinhoyi",
            ].map((city) => (
              <option key={city}>{city}</option>
            ))}
          </select>
        </Field>
        <Field label="Practice Category *">
          <select
            name="category"
            required
            defaultValue={practice?.category ?? ""}
            className={inputClass}
          >
            <option value="" disabled>
              Select a category
            </option>
            {[
              "Mixed Practice",
              "Small Animal Practice",
              "Large Animal Practice",
              "Wildlife Practice",
              "Equine Practice",
            ].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Map Coordinates (optional)">
        <input
          value={location}
          onChange={(event) => setLocation(event.target.value)}
          placeholder="Latitude, longitude"
          className={inputClass}
        />
      </Field>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Contact Number *">
          <input
            name="phone"
            required
            type="tel"
            minLength={8}
            defaultValue={practice?.phone}
            className={inputClass}
          />
        </Field>
        <Field label="Email Address *">
          <input
            name="email"
            required
            type="email"
            defaultValue={practice?.email}
            className={inputClass}
          />
        </Field>
      </div>
      <fieldset>
        <legend className="text-sm font-medium mb-2">Veterinary Services Offered *</legend>
        <div className="grid grid-cols-2 gap-2">
          {services.map((service) => (
            <label key={service} className="flex gap-2 text-xs items-center">
              <input
                type="checkbox"
                checked={selected.includes(service)}
                onChange={(event) =>
                  setSelected(
                    event.target.checked
                      ? [...selected, service]
                      : selected.filter((item) => item !== service),
                  )
                }
                className="accent-primary"
              />
              {service}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Supporting Documents">
        <div className="border border-dashed rounded-md p-4 text-center">
          <Upload className="mx-auto text-primary mb-2" size={22} />
          <input
            type="file"
            accept=".pdf,.jpg,.png,.doc,.docx"
            multiple
            onChange={(event) => setUploads(Array.from(event.target.files ?? []))}
            className="text-base md:text-sm w-full"
          />
          <p className="text-xs text-muted-foreground mt-2">
            Files are uploaded to your account when submitted.
          </p>
        </div>
      </Field>
      {practice?.documents.map((document) => (
        <p key={document} className="text-xs text-muted-foreground flex gap-2">
          <FileText size={14} />
          {document}
        </p>
      ))}
      {uploads.map((file) => (
        <p key={`${file.name}-${file.lastModified}`} className="text-xs text-primary flex gap-2">
          <FileText size={14} />
          {file.name}
        </p>
      ))}
      <Button type="submit" disabled={saving} className="w-full h-11">
        {saving ? "Saving…" : practice ? "Save & Resubmit" : "Submit Registration"}
      </Button>
      <p className="text-xs text-muted-foreground bg-secondary rounded-md p-3 text-center">
        Your practice will be reviewed by CVSZ before approval.
      </p>
    </form>
  );
}

export function PracticeDetails({ practice }: { practice: Practice }) {
  async function openDocument(path: string) {
    try {
      const url = await signedMemberFileUrl(path);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Unable to open this document.");
    }
  }
  return (
    <div className="space-y-4">
      <Status value={practice.status} />
      <dl className="text-sm space-y-3">
        {[
          ["Member", practice.memberName],
          ["Address", practice.address],
          ["City", practice.city],
          ["Contact", practice.phone],
          ["Email", practice.email],
          ["Category", practice.category],
          ["Services", practice.services.join(", ")],
          ["Location", practice.location],
          ["Submitted", fmtDate(practice.submitted)],
        ].map(([key, value]) => (
          <div key={key} className="grid grid-cols-[100px_1fr] gap-3">
            <dt className="text-muted-foreground">{key}</dt>
            <dd className="break-words">{value || "—"}</dd>
          </div>
        ))}
      </dl>
      {practice.note && (
        <p className="text-sm bg-warning-soft p-3 rounded-md">Registrar note: {practice.note}</p>
      )}
      <h3 className="font-semibold text-sm">Supporting Documents</h3>
      {practice.documentLinks?.map((document) => (
        <Button
          key={document.path}
          variant="outline"
          className="w-full justify-start whitespace-normal h-auto py-3"
          onClick={() => void openDocument(document.path)}
        >
          <FileText />
          {document.name}
          <Download className="ml-auto" />
        </Button>
      ))}
      {!practice.documents.length && (
        <p className="text-sm text-muted-foreground">No supporting documents attached.</p>
      )}
    </div>
  );
}
export function PracticesPage({
  query,
  filter,
  setQuery,
  setFilter,
}: {
  query: string;
  filter: string;
  setQuery: (s: string) => void;
  setFilter: (s: string) => void;
}) {
  const s = useAppState();
  const me = useCurrentMember();
  const [form, setForm] = useState(false);
  const [edit, setEdit] = useState<Practice | undefined>();
  const [detail, setDetail] = useState<Practice | null>(null);
  const rows = s.practices.filter(
    (p) =>
      p.memberId === me.id &&
      (filter === "All" || p.status === filter) &&
      `${p.name} ${p.city}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <MemberLayout title="My Practices">
      <div className="flex justify-between gap-3 items-center mb-5">
        <div>
          <h1 className="text-xl font-bold">Registered Practices</h1>
          <p className="text-sm text-muted-foreground mt-1">Your veterinary surgery locations</p>
        </div>
        <Button
          onClick={() => {
            setEdit(undefined);
            setForm(true);
          }}
        >
          <Plus />
          <span className="hidden sm:inline">Register Practice</span>
        </Button>
      </div>
      <SearchBox value={query} onChange={setQuery} placeholder="Search practices…" />
      <div className="my-4">
        <FilterBar
          value={filter}
          options={[
            "All",
            "Approved",
            "Pending Review",
            "Requires Additional Information",
            "Rejected",
          ]}
          onChange={setFilter}
        />
      </div>
      <div className="grid grid-cols-1 gap-4">
        {rows.map((p) => (
          <article key={p.id} className="border rounded-lg bg-background overflow-hidden">
            <div className="p-4">
              <Status value={p.status} />
              <h2 className="font-bold mt-3">{p.name}</h2>
              <p className="text-sm text-muted-foreground flex gap-2 mt-2">
                <MapPin size={16} />
                {p.address}, {p.city}
              </p>
              <p className="text-xs text-muted-foreground mt-2">{p.category}</p>
              <div className="flex gap-2 mt-4">
                <Button variant="outline" onClick={() => setDetail(p)}>
                  View Details
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setEdit(p);
                    setForm(true);
                  }}
                >
                  <Pencil />
                  Edit
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {!rows.length && <Empty text="No practices found" />}
      <Modal
        open={form}
        onClose={() => setForm(false)}
        title={edit ? "Edit Practice" : "Register Practice"}
      >
        {edit ? (
          <PracticeForm practice={edit} onDone={() => setForm(false)} />
        ) : (
          <PracticeForm onDone={() => setForm(false)} />
        )}
      </Modal>
      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.name ?? "Practice Details"}
      >
        {detail && <PracticeDetails practice={detail} />}
      </Modal>
    </MemberLayout>
  );
}

export function CardPage() {
  const member = useCurrentMember();
  return (
    <MemberLayout title="My Membership Card">
      <div className="max-w-md mx-auto">
        <div
          id="membership-card"
          className="border border-primary rounded-lg overflow-hidden bg-background"
        >
          <div className="bg-soft-green border-b-4 border-gold p-6 text-center">
            <Logo className="h-24 w-24 mx-auto" />
            <h2 className="text-primary text-sm font-bold mt-2">
              Council of Veterinary
              <br />
              Surgeons of Zimbabwe
            </h2>
          </div>
          <div className="p-6 text-center">
            <h1 className="text-lg font-bold">{member.name}</h1>
            <p className="text-sm mt-1">Registration No: {member.regNo}</p>
            <div className="my-3">
              <Status value={member.status} />
            </div>
            <p className="text-xs font-medium">Valid Until: {fmtLong(member.paidUntil)}</p>
          </div>
          <div className="bg-deep-green h-6 border-t-4 border-gold" />
        </div>
        <Button
          className="w-full mt-5"
          onClick={() => {
            downloadFile(
              "CVSZ-membership-card.html",
              `<html><body style="font-family:Arial;text-align:center;padding:40px"><h2>Council of Veterinary Surgeons of Zimbabwe</h2><h1>${member.name}</h1><p>${member.regNo}</p><h3>${member.status}</h3><p>Valid until ${fmtLong(member.paidUntil)}</p></body></html>`,
              "text/html",
            );
            toast.success("Membership card downloaded.");
          }}
        >
          <Download />
          Download Card
        </Button>
        <p className="text-xs text-muted-foreground text-center mt-4">
          Digital Membership · CVSZ Connect
        </p>
      </div>
    </MemberLayout>
  );
}
async function prepareProfilePhoto(file: File): Promise<Blob> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Choose a JPG, PNG, or WebP image.");
  if (file.size > 5 * 1024 * 1024) throw new Error("Choose an image smaller than 5 MB.");
  const imageUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("This image could not be opened."));
      image.src = imageUrl;
    });
    const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image processing is unavailable in this browser.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error("Unable to process this image."))),
        "image/jpeg",
        0.82,
      ),
    );
    if (blob.size > 512 * 1024)
      throw new Error("This image is too large after compression. Choose a smaller image.");
    return blob;
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export function ProfilePage() {
  const navigate = useNavigate();
  const member = useCurrentMember();
  const state = useAppState();
  const [view, setView] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const practices = state.practices.filter((practice) => practice.memberId === member.id);
  const subscriptions = state.payments.filter(
    (payment) =>
      payment.memberId === member.id &&
      payment.description.toLowerCase().includes("subscription") &&
      isVisibleInMemberPaymentHistory(payment.status, payment.date),
  );

  async function handlePhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const image = await prepareProfilePhoto(file);
      const path = await uploadMemberFile(image, `${member.id}/profile/photo.jpg`);
      const { error: publicPhotoError } = await getSupabaseClient()
        .storage.from("vet-profile-photos")
        .upload(`${member.id}/profile/photo.jpg`, image, {
          upsert: true,
          contentType: image.type,
        });
      if (publicPhotoError) throw publicPhotoError;
      await updateMember(member.id, { photo: path });
      toast.success("Profile picture updated.");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Unable to update profile picture.");
    } finally {
      setUploadingPhoto(false);
      input.value = "";
    }
  }

  async function saveProfile(
    event: React.FormEvent<HTMLFormElement>,
    patch: (form: FormData) => Partial<Member>,
  ) {
    event.preventDefault();
    setSaving(true);
    try {
      await updateMember(member.id, patch(new FormData(event.currentTarget)));
      toast.success("Profile saved.");
      setView("");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Unable to save profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <MemberLayout title="My Profile">
      <div className="max-w-2xl mx-auto">
        <div className="flex gap-4 items-center p-5 bg-background border rounded-lg mb-5">
          <div className="flex shrink-0 flex-col items-center gap-2">
            <Avatar
              name={member.name}
              {...(member.photo ? { photo: member.photo } : {})}
              className="w-20 h-20"
            />
            <input
              ref={photoInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Upload profile picture"
              className="sr-only"
              disabled={uploadingPhoto}
              onChange={handlePhotoChange}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploadingPhoto}
              onClick={() => photoInput.current?.click()}
            >
              <Camera size={16} />
              {uploadingPhoto ? "Saving…" : member.photo ? "Change photo" : "Upload photo"}
            </Button>
            <p className="text-center text-[10px] text-muted-foreground">
              JPG, PNG, or WebP · Max 5 MB
            </p>
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-lg">{member.name}</h1>
            <p className="text-sm text-muted-foreground mt-1">{member.regNo}</p>
            <div className="mt-2">
              <Status value={member.status} />
            </div>
          </div>
        </div>
        <div className="bg-background border rounded-lg overflow-hidden">
          {[
            { label: "Personal Information", icon: UserRound },
            { label: "Professional Qualifications", icon: GraduationCap },
            {
              label: `Registered Practices (${practices.length})`,
              icon: MapPin,
              to: "/app/practices",
            },
            { label: "Payment History", icon: CreditCard, to: "/app/payments" },
            { label: "Membership History", icon: History },
            { label: "Account Settings", icon: Settings },
          ].map((item) => (
            <Button
              key={item.label}
              variant="ghost"
              className="w-full h-auto p-4 justify-start border-b last:border-b-0 rounded-none"
              onClick={() => setView(item.label)}
              asChild={!!item.to}
            >
              {item.to ? (
                <Link to={item.to}>
                  <span className="flex w-full min-w-0 items-center gap-3">
                    <item.icon className="shrink-0 text-primary" />
                    <span className="min-w-0 flex-1 text-left">{item.label}</span>
                    <ChevronRight className="ml-auto shrink-0" />
                  </span>
                </Link>
              ) : (
                <span className="flex w-full min-w-0 items-center gap-3">
                  <item.icon className="shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 text-left">{item.label}</span>
                  <ChevronRight className="ml-auto shrink-0" />
                </span>
              )}
            </Button>
          ))}
        </div>
        <ProfileAccountSettings member={member} pinIsSet={hasMemberPin(member.id)} />
        <Button variant="gold" className="w-full mt-5" onClick={() => setView("Contact Council")}>
          <Phone />
          Contact CVSZ
        </Button>
        <div className="mt-5 grid gap-2">
          <Button variant="link" className="w-full" asChild>
            <Link to="/app/membership-card">View Membership Card</Link>
          </Button>
          <Button
            variant="outline"
            className="w-full text-destructive"
            onClick={async () => {
              try {
                await logoutCurrentMember();
                await navigate({ to: "/", replace: true });
              } catch (cause) {
                toast.error(cause instanceof Error ? cause.message : "Unable to log out.");
              }
            }}
          >
            <LogOut />
            Log out
          </Button>
        </div>
      </div>
      <Modal open={!!view} onClose={() => setView("")} title={view}>
        {view === "Personal Information" ? (
          <form
            className="space-y-4"
            onSubmit={(event) =>
              void saveProfile(event, (form) => ({
                name: String(form.get("name")).trim(),
                email: String(form.get("email")),
                address: String(form.get("address")),
                idNumber: String(form.get("idNumber")).trim(),
              }))
            }
          >
            <Field label="Full Name">
              <input required name="name" defaultValue={member.name} className={inputClass} />
            </Field>
            <Field label="National ID No.">
              <input
                name="idNumber"
                autoComplete="off"
                defaultValue={member.idNumber}
                className={inputClass}
              />
            </Field>
            <Field label="Email Address">
              <input name="email" type="email" defaultValue={member.email} className={inputClass} />
            </Field>
            <Field label="Contact Number">
              <input type="tel" value={member.phone} readOnly className={inputClass} />
            </Field>
            <p className="-mt-3 text-xs text-muted-foreground">
              Your phone number is your sign-in ID. Contact the Council to change it.
            </p>
            <Field label="Address">
              <input name="address" defaultValue={member.address} className={inputClass} />
            </Field>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save Changes"}
            </Button>
          </form>
        ) : view === "Professional Qualifications" ? (
          <form
            className="space-y-4"
            onSubmit={(event) =>
              void saveProfile(event, (form) => ({
                qualifications: String(form.get("qualifications"))
                  .split("\n")
                  .map((item) => item.trim())
                  .filter(Boolean),
              }))
            }
          >
            <Field label="Qualifications (one per line)">
              <textarea
                required
                name="qualifications"
                defaultValue={member.qualifications.join("\n")}
                rows={5}
                className={inputClass}
              />
            </Field>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save Qualifications"}
            </Button>
          </form>
        ) : view === "Membership History" ? (
          <div className="space-y-3">
            <p className="text-sm">Registered {fmtLong(member.registeredOn)}</p>
            {subscriptions.map((payment) => (
              <div key={payment.id} className="flex justify-between gap-3 border-b py-3">
                <span className="text-sm">
                  {payment.description}
                  <br />
                  <small className="text-muted-foreground">
                    {fmtDate(payment.date)} · {payment.reference}
                  </small>
                </span>
                <Status value={payment.status} />
              </div>
            ))}
            {!subscriptions.length && (
              <p className="text-sm text-muted-foreground">
                No subscription payments are recorded.
              </p>
            )}
          </div>
        ) : view === "Contact Council" ? (
          <div className="space-y-3 text-sm">
            {state.settings.councilName && (
              <p className="font-semibold">{state.settings.councilName}</p>
            )}
            {state.settings.councilPhone && (
              <a className="block text-primary" href={`tel:${state.settings.councilPhone}`}>
                Call: {state.settings.councilPhone}
              </a>
            )}
            {state.settings.councilEmail && (
              <a className="block text-primary" href={`mailto:${state.settings.councilEmail}`}>
                Email: {state.settings.councilEmail}
              </a>
            )}
            {state.settings.councilAddress && <p>{state.settings.councilAddress}</p>}
            {!state.settings.councilEmail &&
              !state.settings.councilPhone &&
              !state.settings.councilAddress && (
                <p className="text-muted-foreground">Council contact details are not available.</p>
              )}
          </div>
        ) : view === "Account Settings" ? (
          <div className="space-y-3 text-sm">
            <p>In-app notifications are enabled for your account.</p>
            <p className="text-muted-foreground">Email and WhatsApp delivery are not configured.</p>
          </div>
        ) : null}
      </Modal>
    </MemberLayout>
  );
}
