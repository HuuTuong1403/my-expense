import Link from "next/link";
import { Eye, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { withCallbackUrl } from "@/lib/callback-url";
import { cn } from "@/lib/utils";

interface GroupLinkHeaderProps {
  token: string;
  signedIn: boolean;
  reader: boolean;
}

/** Top of every page opened from a link: always a way to sign in, or into the app. */
export function GroupLinkHeader({ token, signedIn, reader }: GroupLinkHeaderProps) {
  return (
    <header className="pt-[env(safe-area-inset-top)] md:border-b md:bg-card">
      <div className="mx-auto flex h-16 w-full max-w-[76rem] items-center gap-2.5 px-4 md:px-8">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-[0.625rem] bg-hero text-hero-foreground">
          <Wallet aria-hidden className="size-4" />
        </span>
        <p className="min-w-0 flex-1 truncate text-[1.0625rem] leading-6 font-semibold">
          Sổ thu chi
        </p>
        {reader ? <ReaderTag className="hidden sm:flex" /> : null}
        <Button variant="soft" className="h-11" asChild>
          {signedIn ? (
            <Link href="/" prefetch={false}>
              Vào app
            </Link>
          ) : (
            <Link href={loginHref(token)} prefetch={false}>
              Đăng nhập
            </Link>
          )}
        </Button>
      </div>
    </header>
  );
}

export function loginHref(token: string): string {
  return withCallbackUrl("/login", `/nhom/${token}`);
}

/** On a phone there is only room for it beside the group's name. */
export function ReaderTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-muted px-3 text-[0.8125rem] font-medium text-muted-foreground",
        className,
      )}
    >
      <Eye aria-hidden className="size-4" />
      Người đọc
    </span>
  );
}
