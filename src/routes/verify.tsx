import { createFileRoute } from "@tanstack/react-router";
import { BadgeCheck, Search, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Logo, inputClass } from "@/components/shared/ui";
import { getSupabaseClient } from "@/lib/supabase";
import { pageHead } from "@/lib/page-meta";

type VerifiedVet = {
  id: string;
  full_name: string;
  registration_number: string;
  membership_status: string;
  subscription_status: string;
  photo_path: string | null;
};

export const Route = createFileRoute("/verify")({
  head: () => pageHead("Verify a Veterinarian"),
  component: VerifyPage,
});

export function VerifyPage() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<VerifiedVet[]>([]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const term = query.trim();
    if (term.length < 2) {
      setError("Enter at least 2 characters.");
      setSearched(false);
      setResults([]);
      return;
    }

    setLoading(true);
    setError("");
    setSearched(true);
    try {
      const { data, error: rpcError } = await getSupabaseClient().rpc(
        "verify_veterinarian",
        { p_query: term },
      );
      if (rpcError) throw rpcError;
      setResults((data ?? []) as VerifiedVet[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to verify this veterinarian.");
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-dvh bg-muted">
      <section className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
        <div className="text-center">
          <Logo className="mx-auto h-20 w-20" />
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-primary">
            <ShieldCheck size={30} />
          </span>
          <h1 className="mt-4 text-2xl font-bold text-foreground sm:text-3xl">
            Verify a Veterinarian
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
            Search by CVSZ registration number, full name, or registered phone number.
          </p>
        </div>

        <form onSubmit={submit} className="mt-7 flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name, CVS number, or phone"
              className={`${inputClass} pl-9`}
              aria-label="Veterinarian search"
            />
          </div>
          <Button type="submit" disabled={loading}>
            {loading ? "Verifying…" : "Verify"}
          </Button>
        </form>

        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
            {error}
          </p>
        )}

        {searched && !loading && !error && (
          <div className="mt-6 space-y-3">
            {results.length ? (
              results.map((vet) => (
                <article key={vet.id} className="rounded-xl border bg-background p-5">
                  <div className="flex items-start gap-3">
                    {vet.photo_path ? (
                      <img
                        src={getSupabaseClient()
                          .storage.from("vet-profile-photos")
                          .getPublicUrl(vet.photo_path).data.publicUrl}
                        alt={vet.full_name}
                        className="h-16 w-16 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
                        <BadgeCheck size={24} />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-bold text-foreground">{vet.full_name}</h2>
                        <span className="rounded-full bg-secondary px-2 py-1 text-[10px] font-bold text-primary">
                          VERIFIED
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-primary">
                        {vet.registration_number}
                      </p>
                    </div>
                  </div>
                </article>
              ))
            ) : (
              <div className="rounded-xl border bg-background p-8 text-center">
                <ShieldCheck className="mx-auto text-muted-foreground" size={30} />
                <p className="mt-3 font-semibold">No verified veterinarian found</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Check the registration number, name, or phone number and try again.
                  Please report any unregistered or fake veterinarian to the Authorities.
                </p>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
