import type { ReactNode } from "react";
import { Search, X, CheckCircle2, Clock, AlertCircle, FileText, Download } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import logo from "@/assets/cvsz-logo.png";
import portrait from "@/assets/member_portrait.jpg";
import cattle from "@/assets/cattle_pasture.jpg";
import clinic from "@/assets/vet_clinic.jpg";
import animals from "@/assets/farm_animals.jpg";
import { initials, downloadFile, receiptHtml } from "@/lib/format";
import type { Payment } from "@/lib/types";
export const images = { cattle, clinic, animals, portrait, logo };
export function Logo({ className = "h-12 w-12" }: { className?: string }) { return <img src={logo} alt="CVSZ Council crest" className={cn("object-contain shrink-0", className)} />; }
export function Avatar({ name, photo = false, className = "h-10 w-10" }: { name: string; photo?: boolean | string; className?: string }) { const src = typeof photo === "string" && photo !== "member" ? photo : photo ? portrait : null; return src ? <img src={src} alt={name} className={cn("rounded-full object-cover shrink-0", className)} /> : <span className={cn("rounded-full bg-secondary text-primary flex items-center justify-center font-semibold text-sm shrink-0", className)}>{initials(name)}</span>; }
export function Status({ value }: { value: string }) { const good = ["Active", "Approved", "Paid", "Published", "Eligible", "Confirmed"].includes(value); const bad = ["Suspended", "Rejected", "Failed", "Overdue", "Lapsed", "Ineligible"].includes(value); const Icon = good ? CheckCircle2 : bad ? AlertCircle : Clock; return <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap", good ? "bg-secondary text-primary" : bad ? "bg-danger-soft text-destructive" : "bg-warning-soft text-warning")}><Icon size={12} />{value}</span>; }
export function Modal({ open, onClose, title, children, description }: { open: boolean; onClose: () => void; title: string; children: ReactNode; description?: string | undefined }) { return <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{title}</DialogTitle>{description&&<DialogDescription>{description}</DialogDescription>}</DialogHeader>{children}</DialogContent></Dialog>; }
export function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="grid gap-1.5 text-sm font-medium">{label}{children}</label>; }
export const inputClass = "w-full rounded-md border border-input bg-background px-3 py-2.5 text-base font-normal outline-hidden focus:ring-2 focus:ring-ring/20 focus:border-primary md:text-sm";
export function SearchBox({ value, onChange, placeholder = "Search…" }: { value: string; onChange: (s: string) => void; placeholder?: string }) { return <div className="relative min-w-0"><Search className="absolute left-3 top-3 text-muted-foreground" size={17} /><input aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cn(inputClass, "pl-10 pr-9")} />{value && <Button variant="ghost" size="icon" title="Clear search" className="absolute right-0 top-0" onClick={() => onChange("")}><X /></Button>}</div>; }
export function Empty({ text = "No records found" }: { text?: string }) { return <div className="py-14 text-center text-muted-foreground"><FileText className="mx-auto mb-3" size={30} /><p className="text-sm">{text}</p></div>; }
export function ReceiptButton({ payment, small = false }: { payment: Payment; small?: boolean }) { return <Button variant="ghost" size={small ? "icon" : "default"} title="Download receipt" onClick={() => downloadFile(`CVSZ-receipt-${payment.reference}.html`, receiptHtml(payment), "text/html")}><Download />{!small && "Download Receipt"}</Button>; }
export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) { return <div className="flex justify-between items-center gap-3 mb-3"><h2 className="font-bold text-base">{title}</h2>{action}</div>; }
export function FilterBar({ value, options, onChange }: { value: string; options: string[]; onChange: (s: string) => void }) { return <div className="flex gap-2 overflow-x-auto scrollbar-none pb-1">{options.map(o => <Button key={o} size="sm" variant={o === value ? "default" : "outline"} className="rounded-full shrink-0" onClick={() => onChange(o)}>{o}</Button>)}</div>; }
