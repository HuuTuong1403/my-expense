import { formatVnd } from "@/lib/format";

/** The dark card with the one number that matters on the page. */
export function HeroTotal({
  label,
  amount,
  note,
}: {
  label: string;
  amount: number;
  note?: string;
}) {
  return (
    <section className="rounded-3xl bg-hero p-5 text-hero-foreground">
      <p className="text-[0.8125rem] leading-[1.125rem] font-medium text-hero-muted">{label}</p>
      <p className="text-[2rem] leading-11 font-bold break-words sm:text-4xl">
        {formatVnd(amount)}
      </p>
      {note ? <p className="text-[0.8125rem] font-medium text-hero-muted">{note}</p> : null}
    </section>
  );
}
