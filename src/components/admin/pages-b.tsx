import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  FileText,
  Bell,
  MessagesSquare,
  BarChart3,
  Settings,
  Eye,
  Download,
  Send,
  Pin,
  Trash2,
  Flag,
  Plus,
  X,
  CheckCircle2,
  Printer,
  MessageCircle,
  BadgeCheck,
  Archive,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AdminLayout, Card, Table } from "./layout";
import {
  Status,
  Modal,
  Field,
  inputClass,
  SearchBox,
  FilterBar,
  Empty,
  Logo,
  Avatar,
} from "@/components/shared/ui";
import { getIntegrationConfigurationStatus } from "@/lib/integrations";
import { sendEmailFromSession, shouldSendSmsWithEmail } from "@/lib/email";
import {
  useAppState,
  publishGazette,
  deleteGazette,
  publishNotification,
  publishSmsCampaign,
  togglePin,
  removePost,
  deletePost,
  dismissReport,
  addPost,
  updateSettings,
  deleteNotificationCampaign,
  getNotificationCampaignMemberIds,
  isAdminRole,
} from "@/lib/app-store";
import { money, fmtDate, fmtLong, downloadFile, toCsv, timeAgo } from "@/lib/format";
import type { Member, PostCategory } from "@/lib/types";

export const gazetteEligible = (member: Member) =>
  member.status === "Active" && member.subscription === "Paid";

export function GazettePage() {
  const state = useAppState();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [preview, setPreview] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const eligible = state.members
    .filter(gazetteEligible)
    .sort((a, b) => a.name.localeCompare(b.name));
  const gazette = state.gazettes.find((item) => item.year === year);
  const archivedEntries = state.gazetteEntries.filter((entry) => entry.year === year);
  const entries =
    gazette?.status === "Published"
      ? archivedEntries
      : eligible.map((member) => ({
          name: member.name,
          registrationNumber: member.regNo,
          category: member.category,
          province: member.province,
        }));
  const rows = state.members.filter((member) => {
    const isEligible = gazetteEligible(member);
    return (
      (filter === "All" || (filter === "Eligible" ? isEligible : !isEligible)) &&
      `${member.name} ${member.regNo}`.toLowerCase().includes(query.toLowerCase())
    );
  });
  const years = [...new Set([currentYear, ...state.gazettes.map((item) => item.year)])].sort(
    (a, b) => b - a,
  );
  const renderGazette = () =>
    `<!doctype html><html><head><meta charset="utf-8"><title>CVSZ Gazette ${year}</title></head><body><h1>Council of Veterinary Surgeons of Zimbabwe</h1><h2>Register of Veterinary Surgeons — ${year}</h2><table><thead><tr><th>#</th><th>Name</th><th>Registration No.</th><th>Category</th><th>Province</th></tr></thead><tbody>${entries.map((entry, index) => `<tr><td>${index + 1}</td><td>${entry.name}</td><td>${entry.registrationNumber}</td><td>${entry.category}</td><td>${entry.province}</td></tr>`).join("")}</tbody></table></body></html>`;
  const publish = async () => {
    setPublishing(true);
    try {
      await publishGazette(year, eligible.length);
      toast.success(`Gazette ${year} published from the current register.`);
      setConfirm(false);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Unable to publish the Gazette.");
    } finally {
      setPublishing(false);
    }
  };

  return (
    <AdminLayout
      title="Gazette Management"
      subtitle="Annual public register of veterinary surgeons"
      icon={FileText}
      actions={
        <>
          <select
            aria-label="Gazette year"
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
            className={inputClass + " w-32"}
          >
            {years.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <Button variant="outline" onClick={() => setPreview(true)}>
            Preview Register
          </Button>
          {gazette && isAdminRole(state.role) && (
            <Button variant="destructive" onClick={() => setDeleteTarget(year)}>
              <Trash2 />
              Delete Gazette
            </Button>
          )}
          <Button variant="gold" onClick={() => setConfirm(true)}>
            Publish Gazette
          </Button>
        </>
      }
    >
      <p className="text-xs bg-secondary border rounded-md p-3 mb-5">
        Only active members with paid subscriptions are included. Published editions preserve their
        recorded entries.
      </p>
      <div className="grid sm:grid-cols-3 gap-4 mb-5">
        <Card className="p-4">
          <p className="text-2xl font-bold">{eligible.length}</p>
          <p className="text-xs text-muted-foreground">Currently eligible</p>
        </Card>
        <Card className="p-4">
          <p className="text-2xl font-bold">{state.members.length - eligible.length}</p>
          <p className="text-xs text-muted-foreground">Not eligible</p>
        </Card>
        <Card className="p-4">
          <Status value={gazette?.status ?? "Draft"} />
          <p className="text-xs text-muted-foreground mt-2">
            {gazette?.publishedOn ? `Published ${fmtDate(gazette.publishedOn)}` : "Not published"}
          </p>
        </Card>
      </div>
      <Tabs defaultValue="review">
        <TabsList>
          <TabsTrigger value="review">Eligibility Review</TabsTrigger>
          <TabsTrigger value="archive">Gazette Archive</TabsTrigger>
        </TabsList>
        <TabsContent value="review" className="mt-4">
          <div className="grid md:grid-cols-[1fr_auto] gap-3 mb-4">
            <SearchBox value={query} onChange={setQuery} placeholder="Search register…" />
            <FilterBar
              value={filter}
              options={["All", "Eligible", "Ineligible"]}
              onChange={setFilter}
            />
          </div>
          <Table
            head={[
              "Name",
              "Registration No.",
              "Category",
              "Province",
              "Registration",
              "Subscription",
              "Gazette",
            ]}
          >
            {rows.map((member) => (
              <tr key={member.id}>
                <td className="font-semibold">{member.name}</td>
                <td>{member.regNo}</td>
                <td>{member.category}</td>
                <td>{member.province}</td>
                <td>
                  <Status value={member.status} />
                </td>
                <td>
                  <Status value={member.subscription} />
                </td>
                <td>
                  <Status value={gazetteEligible(member) ? "Eligible" : "Ineligible"} />
                </td>
              </tr>
            ))}
          </Table>
          {!rows.length && <Empty />}
        </TabsContent>
        <TabsContent value="archive" className="mt-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {state.gazettes
            .filter((item) => item.status === "Published")
            .map((item) => (
              <Card key={item.year} className="p-4">
                <h3 className="font-bold">Gazette {item.year}</h3>
                <p className="text-xs text-muted-foreground">
                  Published {item.publishedOn ? fmtDate(item.publishedOn) : "—"} · {item.count}{" "}
                  names
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3 w-full"
                  disabled={!state.gazetteEntries.some((entry) => entry.year === item.year)}
                  onClick={() => {
                    const archive = state.gazetteEntries.filter(
                      (entry) => entry.year === item.year,
                    );
                    const content = `<!doctype html><html><head><meta charset="utf-8"><title>CVSZ Gazette ${item.year}</title></head><body><h1>Council of Veterinary Surgeons of Zimbabwe</h1><h2>Register of Veterinary Surgeons — ${item.year}</h2><table><thead><tr><th>#</th><th>Name</th><th>Registration No.</th><th>Category</th><th>Province</th></tr></thead><tbody>${archive.map((entry, index) => `<tr><td>${index + 1}</td><td>${entry.name}</td><td>${entry.registrationNumber}</td><td>${entry.category}</td><td>${entry.province}</td></tr>`).join("")}</tbody></table></body></html>`;
                    downloadFile(`CVSZ-Gazette-${item.year}.html`, content, "text/html");
                  }}
                >
                  <Download />
                  Download
                </Button>
              </Card>
            ))}
        </TabsContent>
      </Tabs>
      <Modal
        open={preview}
        onClose={() => setPreview(false)}
        title={`Gazette ${year} Preview`}
        description={
          gazette?.status === "Published" ? "Published Gazette entries" : "Current eligible members"
        }
      >
        <div className="max-h-[60vh] overflow-y-auto">
          {entries.length ? (
            <Table searchable head={["Name", "Registration No.", "Category", "Province"]}>
              {entries.map((entry, index) => (
                <tr key={`${entry.registrationNumber}-${index}`}>
                  <td className="font-semibold">{entry.name}</td>
                  <td>{entry.registrationNumber}</td>
                  <td>{entry.category}</td>
                  <td>{entry.province}</td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty />
          )}
        </div>
      </Modal>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish Gazette {year}?</AlertDialogTitle>
            <AlertDialogDescription>
              {eligible.length} eligible members will be written to the public register.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={publishing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={publishing}
              onClick={(event) => {
                event.preventDefault();
                void publish();
              }}
            >
              {publishing ? "Publishing…" : "Publish"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Gazette {deleteTarget}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the published register and its entries from public view.
              Audit logs are retained.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async (event) => {
                event.preventDefault();
                if (deleteTarget === null) return;
                try {
                  await deleteGazette(deleteTarget);
                  toast.success(`Gazette ${deleteTarget} deleted.`);
                  setDeleteTarget(null);
                } catch (cause) {
                  toast.error(cause instanceof Error ? cause.message : "Unable to delete Gazette.");
                }
              }}
            >
              Delete Gazette
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

const nCats = [
  "Council Announcements",
  "Subscription Reminders",
  "Payment Notifications",
  "Welcome Messages",
  "Practice Updates",
  "Professional Notices",
  "Community Announcements",
];
const recips = [
  "All registered members",
  "Active members",
  "Members with outstanding subscriptions",
  "Selected members",
];
const dbEmailCategory = (value: string): "council" | "payments" | "community" | "practices" =>
  value === "Subscription Reminders" || value === "Payment Notifications"
    ? "payments"
    : value === "Community Announcements"
      ? "community"
      : value === "Practice Updates"
        ? "practices"
        : "council";
const dbEmailRecipientGroup = (
  value: string,
): "all_members" | "active_members" | "outstanding_subscriptions" | "selected_members" =>
  value === "Active members"
    ? "active_members"
    : value === "Members with outstanding subscriptions"
      ? "outstanding_subscriptions"
      : value === "Selected members"
        ? "selected_members"
        : "all_members";

export function NotificationsAdminPage() {
  const state = useAppState();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState(nCats[0] ?? "");
  const [recipients, setRecipients] = useState(recips[0] ?? "");
  const [channel, setChannel] = useState<"in_app" | "sms">("in_app");
  const [selected, setSelected] = useState<string[]>([]);
  const [recipientSearch, setRecipientSearch] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const recipientQuery = recipientSearch.trim().toLowerCase();
  const matchingMembers = recipientQuery
    ? state.members.filter((member) =>
        [member.name, member.regNo, member.email, member.phone].some((value) =>
          value.toLowerCase().includes(recipientQuery),
        ),
      )
    : state.members;
  const count =
    recipients === "All registered members"
      ? state.members.length
      : recipients === "Active members"
        ? state.members.filter((member) => member.status === "Active").length
        : recipients === "Selected members"
          ? selected.length
          : state.members.filter((member) => member.subscription !== "Paid").length;
  const sendSmsWithEmail = shouldSendSmsWithEmail(category);
  async function submit() {
    if (title.trim().length < 3 || body.trim().length < 10) {
      setError("Add a title (3+ characters) and message (10+ characters).");
      return;
    }
    if (recipients === "Selected members" && !selected.length) {
      setError("Select at least one member.");
      return;
    }
    setError("");
    setSending(true);
    let inAppCreated = false;
    try {
      const inAppPromise =
        channel === "in_app"
          ? publishNotification({
              title: title.trim(),
              body: body.trim(),
              category,
              recipients,
              whatsapp: false,
              memberIds: selected,
            }).then(() => {
              inAppCreated = true;
            })
          : Promise.resolve();
      const deliveryPromise =
        channel === "sms"
          ? publishSmsCampaign({
              title: title.trim(),
              body: body.trim(),
              category,
              recipients,
              memberIds: selected,
            }).then((sms) => ({ email: null, sms }))
          : sendEmailFromSession({
              title: title.trim(),
              body: body.trim(),
              category: dbEmailCategory(category),
              recipients: dbEmailRecipientGroup(recipients),
              memberIds: selected,
              sendSms: sendSmsWithEmail,
            }).then((email) => ({ email, sms: email }));
      const [inAppResult, deliveryResult] = await Promise.allSettled([
        inAppPromise,
        deliveryPromise,
      ]);
      if (deliveryResult.status === "rejected") throw deliveryResult.reason;
      if (inAppResult.status === "rejected") {
        const email = deliveryResult.value.email;
        if (!email) throw inAppResult.reason;
        throw new Error(
          `Email/SMS campaign processed (email ${email.sent} sent, ${email.failed} failed; SMS ${email.smsSent} sent, ${email.smsFailed} failed), but the in-app notification failed: ${
            inAppResult.reason instanceof Error
              ? inAppResult.reason.message
              : "In-app delivery failed."
          }`,
        );
      }
      const { email: emailResult, sms: smsResult } = deliveryResult.value;
      if (!emailResult && smsResult) {
        if (smsResult.failed) {
          setError(
            `SMS accepted for ${smsResult.sent} recipient${smsResult.sent === 1 ? "" : "s"}; ${smsResult.failed} failed. Check campaign delivery results.`,
          );
        } else {
          toast.success(`SMS submitted for ${smsResult.sent} recipients.`);
        }
      } else {
        toast.success(
          `${inAppCreated ? "In-app notice added; " : ""}email accepted for ${emailResult?.sent ?? 0}${sendSmsWithEmail ? `, SMS accepted for ${emailResult?.smsSent ?? 0}` : ""}.`,
        );
      }
      if (
        emailResult &&
        (emailResult.failed ||
          emailResult.skipped ||
          (sendSmsWithEmail && (emailResult.smsFailed || emailResult.smsSkipped)))
      ) {
        setError(
          `Email: ${emailResult.sent} sent, ${emailResult.failed} failed, ${emailResult.skipped} skipped.${sendSmsWithEmail ? ` SMS: ${emailResult.smsSent} sent, ${emailResult.smsFailed} failed, ${emailResult.smsSkipped} skipped.` : ""}`,
        );
      }
      setTitle("");
      setBody("");
      setSelected([]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to queue the notification.");
      if (inAppCreated) {
        setTitle("");
        setBody("");
        setSelected([]);
      }
    } finally {
      setSending(false);
    }
  }
  return (
    <AdminLayout title="Notifications" subtitle="Council communication centre" icon={Bell}>
      <div className="mb-5 flex justify-end">
        <Button asChild variant="outline">
          <Link to="/admin/notification-archive">
            <Archive />
            Notification Archive
          </Link>
        </Button>
      </div>
      <div className="grid xl:grid-cols-[1fr_380px] gap-6">
        <Card className="p-5 space-y-4">
          <h2 className="font-bold text-lg">Compose Notification</h2>
          <Field label="Title *">
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={80}
              className={inputClass}
            />
          </Field>
          <Field label="Message *">
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={5}
              maxLength={600}
              className={inputClass}
            />
          </Field>
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Category">
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className={inputClass}
              >
                {nCats.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </Field>
            <Field label="Recipients">
              <select
                value={recipients}
                onChange={(event) => {
                  setRecipients(event.target.value);
                  setRecipientSearch("");
                }}
                className={inputClass}
              >
                {recips.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </Field>
            <Field label="Channels">
              <select
                value={channel}
                onChange={(event) => setChannel(event.target.value as typeof channel)}
                className={inputClass}
              >
                <option value="in_app">In-app + Email</option>
                <option value="sms">SMS only</option>
              </select>
            </Field>
          </div>
          {recipients === "Selected members" && (
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <SearchBox
                  value={recipientSearch}
                  onChange={setRecipientSearch}
                  placeholder="Search name, registration no., email, or phone…"
                />
                <span className="shrink-0 text-xs text-muted-foreground">
                  {matchingMembers.length} found · {selected.length} selected
                </span>
              </div>
              <div className="border rounded-md max-h-44 overflow-y-auto p-3 grid sm:grid-cols-2 gap-2">
                {matchingMembers.length ? (
                  matchingMembers.map((member) => (
                    <label key={member.id} className="flex min-w-0 items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={selected.includes(member.id)}
                        onChange={(event) =>
                          setSelected(
                            event.target.checked
                              ? [...selected, member.id]
                              : selected.filter((id) => id !== member.id),
                          )
                        }
                      />
                      <span className="min-w-0">
                        <span className="block truncate">{member.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {member.regNo} · {member.email} · {member.phone}
                        </span>
                      </span>
                    </label>
                  ))
                ) : (
                  <p className="col-span-full py-3 text-center text-sm text-muted-foreground">
                    No members match this search.
                  </p>
                )}
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex items-center gap-3">
            <Button disabled={sending} onClick={() => void submit()}>
              <Send />
              {sending
                ? "Sending…"
                : channel === "sms"
                  ? "Send SMS"
                  : `Send In-app + Email${sendSmsWithEmail ? " + SMS" : ""}`}
            </Button>
            <span className="text-xs text-muted-foreground">{count} recipients</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Only Payment Notifications and Welcome Messages also send SMS with an email campaign.
            Other categories are email-only; SMS-only campaigns remain available. SMS may incur
            provider charges.
          </p>
        </Card>
        <Card className="p-5">
          <h3 className="font-semibold text-sm mb-3">Notification preview</h3>
          <div className="border rounded-md p-4 flex gap-3">
            <Bell className="text-primary shrink-0" />
            <div>
              <p className="font-semibold text-sm">{title || "Notification title"}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {body || "Your message will appear here."}
              </p>
              <p className="text-[10px] mt-2 text-primary">{category}</p>
            </div>
          </div>
        </Card>
      </div>
    </AdminLayout>
  );
}

export function NotificationArchivePage() {
  const state = useAppState();
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);

  const resend = async (item: (typeof state.sentNotifications)[number]) => {
    setResendingId(item.id);
    try {
      let memberIds: string[] = [];
      if (item.recipientGroup === "selected_members") {
        memberIds = await getNotificationCampaignMemberIds(item.id);
        if (!memberIds.length) throw new Error("No recipients are stored for this campaign.");
      }

      if (item.email) {
        await sendEmailFromSession({
          title: item.title,
          body: item.body,
          category: dbEmailCategory(item.category),
          recipients: item.recipientGroup as
            "all_members" | "active_members" | "outstanding_subscriptions" | "selected_members",
          memberIds,
          sendSms: shouldSendSmsWithEmail(item.category),
        });
      } else if (item.sms) {
        await publishSmsCampaign({
          title: item.title,
          body: item.body,
          category: item.category,
          recipients: item.recipients,
          memberIds,
        });
      } else {
        await publishNotification({
          title: item.title,
          body: item.body,
          category: item.category,
          recipients: item.recipients,
          whatsapp: false,
          memberIds,
        });
      }
      toast.success("Notification resent.");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Unable to resend notification.");
    } finally {
      setResendingId(null);
    }
  };

  const remove = async () => {
    if (!deleteId) return;
    try {
      await deleteNotificationCampaign(deleteId);
      toast.success("Notification campaign deleted.");
      setDeleteId(null);
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Unable to delete notification campaign.",
      );
    }
  };

  return (
    <AdminLayout title="Notification Archive" subtitle="Sent notification campaigns" icon={Bell}>
      <div className="mb-5 flex justify-between gap-3">
        <Button asChild variant="outline">
          <Link to="/admin/notifications">
            <Send />
            Compose Notification
          </Link>
        </Button>
      </div>
      <Card className="p-0">
        <Table
          searchable
          head={["Title", "Category", "Recipients", "Created", "Channel", "Actions"]}
        >
          {state.sentNotifications.map((item) => (
            <tr key={item.id}>
              <td>
                <p className="font-semibold">{item.title}</p>
                <p className="max-w-xs truncate text-xs text-muted-foreground">{item.body}</p>
              </td>
              <td>{item.category}</td>
              <td>{item.recipients}</td>
              <td>{fmtDate(item.date)}</td>
              <td>{item.email ? "Email" : item.sms ? "SMS" : "In-app"}</td>
              <td>
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={resendingId === item.id}
                    onClick={() => void resend(item)}
                  >
                    <RefreshCw />
                    {resendingId === item.id ? "Resending…" : "Resend"}
                  </Button>
                  {isAdminRole(state.role) && (
                    <Button size="sm" variant="destructive" onClick={() => setDeleteId(item.id)}>
                      <Trash2 />
                      Delete
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </Table>
        {!state.sentNotifications.length && <Empty text="No notification campaigns" />}
      </Card>

      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete notification campaign?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the campaign record. Delivery logs and notifications already received by
              members are retained.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void remove()}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

export function CommunityAdminPage() {
  const s = useAppState();
  const [q, setQ] = useState("");
  const [f, setF] = useState("All");
  const [del, setDel] = useState<string | null>(null);
  const [compose, setCompose] = useState(false);
  const [newCat, setNewCat] = useState("");
  const canModeratePosts = ["moderator", "registrar", "admin", "super_admin"].includes(
    s.role ?? "",
  );
  const rows = s.adminPosts.filter(
    (p) =>
      (f === "All" || (f === "Reported" ? p.reported : f === "Official" ? p.official : p.pinned)) &&
      `${p.title} ${p.author}`.toLowerCase().includes(q.toLowerCase()),
  );
  async function saveCommunityCategories(categories: string[]) {
    try {
      await updateSettings({ communityCategories: categories });
      toast.success("Community categories saved.");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Unable to save community categories.");
    }
  }
  return (
    <AdminLayout
      title="Community"
      subtitle="Moderate the professional community"
      icon={MessagesSquare}
      actions={
        <Button onClick={() => setCompose(true)}>
          <Plus />
          Official Announcement
        </Button>
      }
    >
      <div className="grid lg:grid-cols-[1fr_300px] gap-6">
        <div>
          <div className="grid md:grid-cols-[1fr_auto] gap-3 mb-4">
            <SearchBox value={q} onChange={setQ} placeholder="Search posts…" />
            <FilterBar
              value={f}
              options={["All", "Reported", "Official", "Pinned"]}
              onChange={setF}
            />
          </div>
          <div className="space-y-3">
            {rows.map((p) => (
              <Card key={p.id} className={`p-4 ${p.reported ? "border-destructive" : ""}`}>
                <div className="flex gap-3">
                  {p.official ? (
                    <Logo className="w-9 h-9" />
                  ) : (
                    <Avatar name={p.author} photo={p.authorPhoto ?? false} className="w-9 h-9" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold">
                      {p.author}{" "}
                      {p.authorVerified && (
                        <BadgeCheck
                          size={14}
                          className="inline text-primary"
                          aria-label="Verified member"
                        />
                      )}
                      <span className="text-xs font-normal text-muted-foreground">
                        · {timeAgo(p.date)} · {p.category}
                      </span>
                    </p>
                    <h3 className="font-bold mt-1">{p.title}</h3>
                    <p className="text-sm text-muted-foreground line-clamp-2">{p.body}</p>
                    <div className="flex flex-wrap gap-2 mt-2 text-xs">
                      {p.reported && (
                        <span className="text-destructive flex gap-1 items-center font-semibold">
                          <Flag size={13} />
                          Reported
                        </span>
                      )}
                      {p.pinned && (
                        <span className="text-primary flex gap-1 items-center font-semibold">
                          <Pin size={13} />
                          Pinned
                        </span>
                      )}
                      <span className="text-muted-foreground">
                        {p.likes} likes · {p.comments.length} comments
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 mt-3 border-t pt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      try {
                        await togglePin(p.id);
                        toast.success(p.pinned ? "Post unpinned." : "Post pinned.");
                      } catch (cause) {
                        toast.error(
                          cause instanceof Error ? cause.message : "Unable to update post.",
                        );
                      }
                    }}
                  >
                    <Pin />
                    {p.pinned ? "Unpin" : "Pin"}
                  </Button>
                  {p.reported && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          await dismissReport(p.id);
                          toast.success("Report dismissed.");
                        } catch (cause) {
                          toast.error(
                            cause instanceof Error ? cause.message : "Unable to dismiss report.",
                          );
                        }
                      }}
                    >
                      <CheckCircle2 />
                      Dismiss Report
                    </Button>
                  )}
                  {isAdminRole(s.role) ? (
                    <Button size="sm" variant="destructive" onClick={() => setDel(p.id)}>
                      <Trash2 />
                      Delete
                    </Button>
                  ) : (
                    canModeratePosts && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => setDel(p.id)}
                      >
                        <Trash2 />
                        Remove
                      </Button>
                    )
                  )}
                </div>
              </Card>
            ))}
            {!rows.length && <Empty text="No posts found" />}
          </div>
        </div>
        <Card className="p-5 h-fit">
          <h2 className="font-bold mb-3">Community Categories</h2>
          <ul className="space-y-2">
            {s.settings.communityCategories.map((c) => (
              <li key={c} className="flex justify-between items-center text-sm border-b pb-2">
                {c}
                {isAdminRole(s.role) && (
                  <Button
                    variant="ghost"
                    size="icon"
                    title={`Remove ${c}`}
                    onClick={() =>
                      void saveCommunityCategories(
                        s.settings.communityCategories.filter((x) => x !== c),
                      )
                    }
                  >
                    <X />
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <form
            className="flex gap-2 mt-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const v = newCat.trim();
              if (!v || s.settings.communityCategories.includes(v)) return;
              try {
                await updateSettings({
                  communityCategories: [...s.settings.communityCategories, v],
                });
                setNewCat("");
                toast.success("Category added.");
              } catch (cause) {
                toast.error(cause instanceof Error ? cause.message : "Unable to add category.");
              }
            }}
          >
            <input
              aria-label="New category"
              value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
              placeholder="New category"
              className={inputClass}
            />
            <Button type="submit" size="icon" title="Add category">
              <Plus />
            </Button>
          </form>
        </Card>
      </div>
      <AlertDialog
        open={!!del}
        onOpenChange={(o) => {
          if (!o) setDel(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isAdminRole(s.role) ? "Permanently delete this post?" : "Remove this post?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isAdminRole(s.role)
                ? "This permanently deletes the post and its comments. Audit and delivery logs are retained."
                : "It will be removed from the community feed for all members."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async (event) => {
                event.preventDefault();
                if (!del) return;
                try {
                  if (isAdminRole(s.role)) {
                    const warning = await deletePost(del);
                    if (warning) toast.error(warning);
                    else toast.success("Post deleted.");
                  } else {
                    await removePost(del);
                    toast.success("Post removed.");
                  }
                  setDel(null);
                } catch (cause) {
                  toast.error(cause instanceof Error ? cause.message : "Unable to remove post.");
                }
              }}
            >
              {isAdminRole(s.role) ? "Delete Post" : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Modal open={compose} onClose={() => setCompose(false)} title="Official Council Announcement">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            try {
              await addPost(
                {
                  title: String(fd.get("title")),
                  body: String(fd.get("body")),
                  category: "Council Updates" as PostCategory,
                },
                true,
              );
              toast.success("Council announcement published.");
              setCompose(false);
            } catch (cause) {
              toast.error(
                cause instanceof Error ? cause.message : "Unable to publish announcement.",
              );
            }
          }}
        >
          <Field label="Title *">
            <input name="title" required minLength={3} className={inputClass} />
          </Field>
          <Field label="Message *">
            <textarea name="body" required minLength={10} rows={5} className={inputClass} />
          </Field>
          <Button type="submit">Post Announcement</Button>
        </form>
      </Modal>
    </AdminLayout>
  );
}

export function ReportsPage() {
  const s = useAppState();
  const [view, setView] = useState<string | null>(null);
  const reports: Record<string, () => Record<string, string | number>[]> = {
    "Annual Membership Report": () =>
      s.members.map((m) => ({
        Name: m.name,
        "Registration No.": m.regNo,
        Province: m.province,
        Category: m.category,
        Status: m.status,
        Registered: m.registeredOn,
      })),
    "Subscription Collection Report": () =>
      s.payments
        .filter((p) => p.status === "Paid")
        .map((p) => ({
          Member: p.memberName,
          Reference: p.reference,
          Description: p.description,
          Amount: p.amount,
          Date: p.date,
          Method: p.method,
        })),
    "Outstanding Payments Report": () =>
      s.members
        .filter((m) => m.subscription !== "Paid")
        .map((m) => ({
          Name: m.name,
          "Registration No.": m.regNo,
          Status: m.subscription,
          "Amount Due": s.settings.annualFee,
        })),
    "Practice Registration Report": () =>
      s.practices.map((p) => ({
        Practice: p.name,
        Member: p.memberName,
        City: p.city,
        Category: p.category,
        Status: p.status,
        Submitted: p.submitted,
      })),
    "Gazette Register Report": () =>
      s.members
        .filter((m) => m.status === "Active" && m.subscription === "Paid")
        .map((m) => ({
          Name: m.name,
          "Registration No.": m.regNo,
          Category: m.category,
          Province: m.province,
        })),
  };
  const desc: Record<string, string> = {
    "Annual Membership Report": "All registered members with status and category",
    "Subscription Collection Report": "Confirmed subscription and fee payments",
    "Outstanding Payments Report": "Members with unpaid or overdue subscriptions",
    "Practice Registration Report": "Practice registrations and approval status",
    "Gazette Register Report": "Members eligible for the public register",
  };
  const data = view ? (reports[view]?.() ?? []) : [];
  return (
    <AdminLayout title="Reports" subtitle="Generate and export Council reports" icon={BarChart3}>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {Object.keys(reports).map((k) => {
          const n = reports[k]?.().length ?? 0;
          return (
            <Card key={k} className="p-5">
              <FileText className="text-primary mb-3" size={28} />
              <h2 className="font-bold">{k}</h2>
              <p className="text-sm text-muted-foreground mt-1">{desc[k]}</p>
              <p className="text-xs mt-3">
                {n} records
                {k.includes("Collection")
                  ? ` · ${money(s.payments.filter((p) => p.status === "Paid").reduce((a, p) => a + p.amount, 0))}`
                  : ""}
              </p>
              <div className="flex gap-2 mt-4">
                <Button variant="outline" size="sm" onClick={() => setView(k)}>
                  <Eye />
                  View
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    downloadFile(
                      `${k.replace(/ /g, "-")}.csv`,
                      toCsv(reports[k]?.() ?? []),
                      "text/csv",
                    );
                    toast.success(`${k} exported`);
                  }}
                >
                  <Download />
                  Export CSV
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
      <Modal
        open={!!view}
        onClose={() => setView(null)}
        title={view ?? ""}
        description={`Generated from current records · ${fmtLong(new Date().toISOString())}`}
      >
        <div className="max-h-[65dvh] overflow-y-auto">
          {data.length > 0 ? (
            <Table searchable head={Object.keys(data[0])}>
              {data.map((r, i) => (
                <tr key={i}>
                  {Object.values(r).map((v, j) => (
                    <td key={j} className="text-xs">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </Table>
          ) : (
            <Empty />
          )}
        </div>
      </Modal>
    </AdminLayout>
  );
}

export function SettingsPage() {
  const state = useAppState();
  const settings = state.settings;
  const [category, setCategory] = useState("");
  const [saving, setSaving] = useState(false);
  const [integrationStatus, setIntegrationStatus] = useState<Awaited<
    ReturnType<typeof getIntegrationConfigurationStatus>
  > | null>(null);
  const [integrationError, setIntegrationError] = useState("");
  useEffect(() => {
    let active = true;
    void getIntegrationConfigurationStatus()
      .then((status) => {
        if (active) setIntegrationStatus(status);
      })
      .catch((cause: unknown) => {
        if (active)
          setIntegrationError(
            cause instanceof Error ? cause.message : "Unable to check integration settings.",
          );
      });
    return () => {
      active = false;
    };
  }, []);
  async function save(event: React.FormEvent<HTMLFormElement>, keys: string[]) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const patch: Record<string, string | number> = {};
    for (const key of keys) {
      const value = String(form.get(key) ?? "");
      patch[key] =
        typeof settings[key as keyof typeof settings] === "number" ? Number(value) : value;
    }
    setSaving(true);
    try {
      await updateSettings(patch);
      toast.success("Settings saved.");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Unable to save settings.");
    } finally {
      setSaving(false);
    }
  }
  const field = (name: keyof typeof settings, label: string, type = "text") => (
    <Field label={label}>
      <input
        name={name}
        type={type}
        required
        defaultValue={String(settings[name])}
        className={inputClass}
      />
    </Field>
  );
  async function changeSettings(patch: Parameters<typeof updateSettings>[0]) {
    try {
      await updateSettings(patch);
      toast.success("Settings saved.");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Unable to save settings.");
    }
  }
  const integrationCard = (
    title: string,
    status: { configured: boolean; missing: string[] },
    description: string,
  ) => (
    <Card className="p-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold">{title}</h2>
        <span className={status.configured ? "text-sm text-green-700" : "text-sm text-amber-700"}>
          {status.configured ? "Configured" : "Needs configuration"}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">{description}</p>
      {status.missing.length > 0 && (
        <p className="text-sm">
          Missing: <code>{status.missing.join(", ")}</code>
        </p>
      )}
    </Card>
  );
  return (
    <AdminLayout title="Settings" subtitle="Administrative configuration" icon={Settings}>
      <Tabs defaultValue="council">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="council">Council</TabsTrigger>
          <TabsTrigger value="fees">Fees & Periods</TabsTrigger>
          <TabsTrigger value="categories">Registration Categories</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="integrations">Integrations</TabsTrigger>
          <TabsTrigger value="general">General</TabsTrigger>
        </TabsList>
        <TabsContent value="council">
          <Card className="p-5 max-w-2xl">
            <form
              className="grid gap-4"
              onSubmit={(event) =>
                void save(event, ["councilName", "councilEmail", "councilPhone", "councilAddress"])
              }
            >
              {field("councilName", "Council name")}
              {field("councilEmail", "Email", "email")}
              {field("councilPhone", "Phone")}
              {field("councilAddress", "Address")}
              <Button type="submit" disabled={saving}>
                Save
              </Button>
            </form>
          </Card>
        </TabsContent>
        <TabsContent value="fees">
          <Card className="p-5 max-w-2xl">
            <form
              className="grid sm:grid-cols-2 gap-4"
              onSubmit={(event) =>
                void save(event, [
                  "annualFee",
                  "lateFee",
                  "periodStart",
                  "periodEnd",
                  "gracePeriodDays",
                ])
              }
            >
              {field("annualFee", "Annual subscription fee (USD)", "number")}
              {field("lateFee", "Late penalty (USD)", "number")}
              {field("periodStart", "Subscription period starts", "date")}
              {field("periodEnd", "Subscription period ends", "date")}
              {field("gracePeriodDays", "Grace period (days)", "number")}
              <div className="sm:col-span-2">
                <Button type="submit" disabled={saving}>
                  Save
                </Button>
              </div>
            </form>
          </Card>
        </TabsContent>
        <TabsContent value="categories">
          <Card className="p-5 max-w-2xl">
            <ul>
              {settings.categories.map((item) => (
                <li key={item} className="flex justify-between items-center border-b py-2 text-sm">
                  {item}
                  {isAdminRole(state.role) && (
                    <Button
                      variant="ghost"
                      size="icon"
                      title={`Remove ${item}`}
                      onClick={() =>
                        void changeSettings({
                          categories: settings.categories.filter((value) => value !== item),
                        })
                      }
                    >
                      <X />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <form
              className="flex gap-2 mt-4"
              onSubmit={(event) => {
                event.preventDefault();
                const value = category.trim();
                if (!value || settings.categories.includes(value)) return;
                void changeSettings({ categories: [...settings.categories, value] }).then(() =>
                  setCategory(""),
                );
              }}
            >
              <input
                aria-label="New registration category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                placeholder="New registration category"
                className={inputClass}
              />
              <Button type="submit">
                <Plus />
                Add
              </Button>
            </form>
          </Card>
        </TabsContent>
        <TabsContent value="notifications">
          <Card className="p-5 max-w-2xl space-y-4">
            <Field label="Reminder schedule (days before expiry)">
              <input
                type="number"
                min={0}
                defaultValue={settings.reminderDaysBefore}
                onBlur={(event) =>
                  void changeSettings({ reminderDaysBefore: Number(event.target.value) })
                }
                className={inputClass + " w-32"}
              />
            </Field>
            <p className="text-xs text-muted-foreground">
              In-app notifications are available. Email and WhatsApp delivery are not configured.
            </p>
          </Card>
        </TabsContent>
        <TabsContent value="integrations">
          <div className="max-w-3xl space-y-4">
            {integrationError && (
              <p role="alert" className="text-sm text-destructive">
                {integrationError}
              </p>
            )}
            {!integrationStatus && !integrationError && (
              <p className="text-sm text-muted-foreground">Checking server configuration…</p>
            )}
            {integrationStatus && (
              <>
                {integrationCard(
                  "Paynow · EcoCash",
                  integrationStatus.paynow,
                  "Paynow handles EcoCash checkout and sends the member a USSD approval prompt. This checks that required server settings exist; it does not verify the provider account or make a live payment.",
                )}
                {integrationCard(
                  "SMSPoP",
                  integrationStatus.sms,
                  "SMS is sent through the server using an API token and an approved sender ID. This checks configuration only; sending messages may incur charges.",
                )}
                {integrationCard(
                  "CVSZ Emailer",
                  integrationStatus.email,
                  "Email notifications use the PHP mail() endpoint at emailer.cvsz.co.zw. This checks that the shared API token is present; it does not verify PHP mail transport or inbox delivery.",
                )}
                <p className="text-sm text-muted-foreground">
                  Set missing values in the server environment (.env for local development;
                  deployment environment variables in production). Secret values are never displayed
                  here. Configure the matching bearer token in the PHP host environment as well. See
                  .env.example and emailer/README.md for the variable names.
                </p>
              </>
            )}
          </div>
        </TabsContent>
        <TabsContent value="general">
          <Card className="p-5 max-w-2xl space-y-3">
            <p className="text-sm">
              Date format: <strong>DD MMM YYYY</strong> · Currency: <strong>USD</strong> · Time
              zone: <strong>Africa/Harare</strong>
            </p>
            <p className="text-sm text-muted-foreground">
              Staff roles are assigned through trusted Supabase administration, not through this
              browser.
            </p>
          </Card>
        </TabsContent>
      </Tabs>
    </AdminLayout>
  );
}
