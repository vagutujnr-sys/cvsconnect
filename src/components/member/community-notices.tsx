import { useState } from "react";
import {
  Heart,
  MessageCircle,
  Bookmark,
  Share2,
  Pencil,
  BadgeCheck,
  Pin,
  Flag,
  Megaphone,
  CreditCard,
  Bell,
  CheckCircle2,
  Users,
  MapPin,
  CheckCheck,
  X,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MemberLayout } from "./layout";
import {
  Avatar,
  Logo,
  Modal,
  SearchBox,
  FilterBar,
  Empty,
  Field,
  inputClass,
} from "@/components/shared/ui";
import {
  addComment,
  addPost,
  markAllRead,
  markRead,
  reportPost,
  toggleBookmark,
  toggleLike,
  useAppState,
  removePost,
} from "@/lib/app-store";
import { timeAgo, fmtLong } from "@/lib/format";
import type { Post, PostCategory, AppNotification } from "@/lib/types";
import { cn } from "@/lib/utils";

const categories: PostCategory[] = [
  "Clinical Discussions",
  "Veterinary News",
  "Research & Education",
  "Events & Workshops",
  "General Discussion",
  "Council Updates",
];
const categoryLabels: Record<string, string> = {
  All: "All",
  "Clinical Discussions": "Clinical",
  "Veterinary News": "News",
  "Research & Education": "Research",
  "Events & Workshops": "Events",
  "General Discussion": "General",
  "Council Updates": "Council",
  Saved: "Saved",
};

async function perform(action: () => Promise<unknown>, message: string) {
  try {
    await action();
    if (message) toast.success(message);
  } catch (cause) {
    toast.error(cause instanceof Error ? cause.message : "Unable to complete the action.");
  }
}

function PostCard({
  post,
  open,
  isAuthor,
}: {
  post: Post;
  open: () => void;
  isAuthor: boolean;
}) {
  return (
    <article className={cn("bg-background border rounded-lg p-4", post.official && "border-primary bg-cream")}>
      <div className="flex gap-3 items-start">
        {post.official ? (
          <Logo className="w-10 h-10" />
        ) : (
          <Avatar name={post.author} photo={post.authorPhoto ?? false} className="h-10 w-10" />
        )}
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sm flex gap-1 items-center">
            {post.author}
            {post.official && <BadgeCheck size={16} className="shrink-0 text-primary" aria-label="Council official" />}
            {post.authorVerified && (
              <BadgeCheck
                size={16}
                className="shrink-0 text-primary"
                aria-label="Verified member"
                title="Verified member"
              />
            )}
          </p>
          {post.authorRegNo && (
            <p className="mt-0.5 text-[10px] font-medium text-primary">{post.authorRegNo}</p>
          )}
          <p className="text-xs text-muted-foreground">{timeAgo(post.date)} · {post.category}</p>
        </div>
        {post.pinned && <span className="text-[10px] font-semibold text-primary flex gap-1"><Pin size={12} />Pinned</span>}
        {isAuthor && (
          <button
            type="button"
            aria-label="Remove post"
            title="Remove post"
            onClick={() => {
              if (!window.confirm("Remove this post? It will no longer appear in the community.")) return;
              void removePost(post.id)
                .then(() => toast.success("Post removed."))
                .catch((cause: unknown) =>
                  toast.error(cause instanceof Error ? cause.message : "Unable to remove post."),
                );
            }}
            className="shrink-0 rounded-full p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
      <button className="text-left w-full mt-3" onClick={open}>
        <h2 className="font-bold">{post.title}</h2>
        <p className="text-sm text-muted-foreground mt-1 line-clamp-3">{post.body}</p>
      </button>
      {post.image && (
        <button type="button" className="mt-3 block w-full overflow-hidden rounded-lg" onClick={open}>
          <img
            src={post.image}
            alt=""
            className="max-h-[420px] w-full object-cover"
            loading="lazy"
          />
        </button>
      )}
      <div className="flex items-center gap-1 mt-3 text-muted-foreground">
        <Button variant="ghost" size="sm" onClick={() => void perform(() => toggleLike(post.id), "")} aria-label="Like">
          <Heart className={post.liked ? "fill-destructive text-destructive" : ""} />{post.likes}
        </Button>
        <Button variant="ghost" size="sm" onClick={open} aria-label="Comment"><MessageCircle />{post.comments.length}</Button>
        <Button variant="ghost" size="icon" className="ml-auto" onClick={() => void perform(() => toggleBookmark(post.id), "")} title={post.bookmarked ? "Remove bookmark" : "Bookmark"}>
          <Bookmark className={post.bookmarked ? "fill-primary text-primary" : ""} />
        </Button>
        <Button variant="ghost" size="icon" title="Copy link" onClick={() => {
          void navigator.clipboard?.writeText(`${location.origin}/app/community`);
          toast.success("Link copied.");
        }}><Share2 /></Button>
      </div>
    </article>
  );
}

export function CommunityPage() {
  const state = useAppState();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [openId, setOpenId] = useState<string | null>(null);
  const [compose, setCompose] = useState(false);
  const [comment, setComment] = useState("");
  const [postImage, setPostImage] = useState<File | null>(null);
  const [postImagePreview, setPostImagePreview] = useState("");
  const posts = [...state.posts]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.date.localeCompare(a.date))
    .filter((post) =>
      (category === "All" || (category === "Saved" ? post.bookmarked : post.category === category)) &&
      `${post.title} ${post.body} ${post.author}`.toLowerCase().includes(query.toLowerCase()),
    );
  const openPost = state.posts.find((post) => post.id === openId);

  async function submitPost(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await addPost({
        title: String(form.get("title")),
        body: String(form.get("body")),
        category: String(form.get("category")) as PostCategory,
        ...(postImage ? { image: postImage } : {}),
      });
      window.dispatchEvent(
        new CustomEvent("cvsz-notification", {
          detail: { title: "Post published", body: "" },
        }),
      );
      setCompose(false);
      setCategory("All");
      setPostImage(null);
      setPostImagePreview("");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Unable to publish post.");
    }
  }

  async function submitComment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!openPost || !comment.trim()) return;
    try {
      await addComment(openPost.id, comment.trim());
      setComment("");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Unable to add comment.");
    }
  }

  return (
    <MemberLayout title="CVSZ Community">
      <div className="w-full">
        <SearchBox value={query} onChange={setQuery} placeholder="Search discussions…" />
        <div className="my-4">
          <FilterBar
            value={categoryLabels[category] ?? category}
            options={["All", ...categories.map((item) => categoryLabels[item] ?? item), "Saved"]}
            onChange={(value) => setCategory(Object.keys(categoryLabels).find((key) => categoryLabels[key] === value) ?? "All")}
          />
        </div>
        <div className="space-y-4">{posts.map((post) => <PostCard key={post.id} post={post} open={() => setOpenId(post.id)} isAuthor={post.authorId === state.currentMemberId} />)}{!posts.length&&<Empty text="No discussions found" />}</div>
      </div>
      <Button variant="gold" size="icon" title="Create post" className="fixed right-5 bottom-24 md:bottom-8 h-14 w-14 rounded-full shadow-lg" onClick={() => setCompose(true)}><Pencil size={22} /></Button>
      <Modal open={compose} onClose={() => setCompose(false)} title="Create Post" description="Share with registered veterinary surgeons">
        <form className="space-y-4" onSubmit={(event) => void submitPost(event)}>
          <Field label="Category"><select name="category" className={inputClass}>{categories.filter((item) => item !== "Council Updates").map((item) => <option key={item}>{item}</option>)}</select></Field>
          <Field label="Title *"><input name="title" required minLength={5} maxLength={120} className={inputClass} /></Field>
          <Field label="Message *"><textarea name="body" required minLength={10} rows={5} className={inputClass} /></Field>
          <Field label="Image (optional)">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className={inputClass}
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                if (!file) {
                  setPostImage(null);
                  setPostImagePreview("");
                  return;
                }
                if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                  toast.error("Choose a JPG, PNG, or WebP image.");
                  event.target.value = "";
                  return;
                }
                if (file.size > 5 * 1024 * 1024) {
                  toast.error("Post images must be 5 MB or smaller.");
                  event.target.value = "";
                  return;
                }
                setPostImage(file);
                setPostImagePreview(URL.createObjectURL(file));
              }}
            />
          </Field>
          {postImagePreview && (
            <div className="relative overflow-hidden rounded-lg border">
              <img src={postImagePreview} alt="Post image preview" className="max-h-72 w-full object-cover" />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="absolute right-2 top-2"
                onClick={() => {
                  URL.revokeObjectURL(postImagePreview);
                  setPostImage(null);
                  setPostImagePreview("");
                }}
              >
                <X />
                Remove
              </Button>
            </div>
          )}
          <Button type="submit" className="w-full">Publish Post</Button>
        </form>
      </Modal>
      <Modal open={!!openPost} onClose={() => setOpenId(null)} title={openPost?.title ?? "Post"} description={openPost ? `${openPost.author} · ${openPost.category}` : ""}>
        {openPost&&<div className="space-y-4"><p className="text-sm whitespace-pre-line">{openPost.body}</p>{openPost.image && <img src={openPost.image} alt="" className="max-h-[520px] w-full rounded-lg object-contain" />}<div className="flex gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={() => void perform(() => toggleLike(openPost.id), "")}><Heart className={openPost.liked ? "fill-destructive text-destructive" : ""} />{openPost.likes} Likes</Button>
          <Button variant="outline" size="sm" onClick={() => void perform(() => toggleBookmark(openPost.id), "")}><Bookmark />{openPost.bookmarked ? "Saved" : "Save"}</Button>
          {!openPost.official&&<Button variant="ghost" size="sm" disabled={openPost.reported} onClick={() => void perform(() => reportPost(openPost.id), "Report submitted.")}><Flag />{openPost.reported ? "Reported" : "Report"}</Button>}
        </div><h3 className="font-semibold">Comments ({openPost.comments.length})</h3><div className="space-y-3">{openPost.comments.map((item) => <div key={item.id} className="flex gap-2"><Avatar name={item.author} photo={item.authorPhoto ?? false} className="w-8 h-8" /><div className="bg-muted rounded-md p-3 flex-1"><p className="flex items-center gap-1 text-xs font-semibold">{item.author}{item.authorVerified && <BadgeCheck size={14} className="text-primary" aria-label="Verified member" />} <span className="font-normal text-muted-foreground">{timeAgo(item.date)}</span></p><p className="text-sm mt-1">{item.text}</p></div></div>)}</div><form className="flex gap-2" onSubmit={(event) => void submitComment(event)}><input aria-label="Write a comment" value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Write a comment…" className={inputClass} /><Button type="submit">Post</Button></form></div>}
      </Modal>
    </MemberLayout>
  );
}

const notificationIcons = { Council: Megaphone, Payments: CreditCard, Community: Users, Practices: MapPin };

export function NotificationsPage() {
  const state = useAppState();
  const [category, setCategory] = useState("All");
  const [open, setOpen] = useState<AppNotification | null>(null);
  const rows = state.notifications.filter((item) => category === "All" || item.category === category);
  return <MemberLayout title="Notifications"><div className="max-w-2xl mx-auto">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 mb-4"><FilterBar value={category} options={["All","Council","Payments","Community","Practices"]} onChange={setCategory}/><Button variant="ghost" size="sm" onClick={() => void perform(markAllRead, "Notifications marked as read.")}><CheckCheck/><span className="hidden sm:inline">Mark all read</span></Button></div>
    <div className="bg-background border rounded-lg overflow-hidden">{rows.map((item) => { const Icon = item.title.includes("Approved") ? CheckCircle2 : item.title.includes("Reminder") ? Bell : notificationIcons[item.category]; return <button key={item.id} onClick={() => { setOpen(item); void perform(() => markRead(item.id), ""); }} className={cn("w-full text-left flex gap-3 p-4 border-b last:border-0", !item.read && "bg-soft-green")}><span className="w-11 h-11 rounded-full bg-secondary text-primary flex items-center justify-center shrink-0"><Icon size={22}/></span><div className="flex-1 min-w-0"><div className="flex gap-2 justify-between"><h3 className="text-sm font-semibold">{item.title}</h3><span className="text-[10px] text-muted-foreground shrink-0">{timeAgo(item.date)}</span></div><p className="text-xs text-muted-foreground mt-1 line-clamp-2">{item.body}</p></div>{!item.read&&<span className="w-2.5 h-2.5 rounded-full bg-primary self-center shrink-0" aria-label="Unread"/>}</button>; })}{!rows.length&&<Empty text="No notifications"/>}</div>
  </div><Modal open={!!open} onClose={() => setOpen(null)} title={open?.title ?? ""} description={open ? `${open.category} · ${fmtLong(open.date)}` : ""}><p className="text-sm">{open?.body}</p><Button onClick={() => setOpen(null)}>Close</Button></Modal></MemberLayout>;
}
