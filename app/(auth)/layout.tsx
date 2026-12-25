import { Wallet } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col items-center justify-center gap-6 px-4 py-10">
      <div className="flex items-center gap-3">
        <span className="flex size-12 items-center justify-center rounded-xl bg-hero text-hero-foreground">
          <Wallet className="size-6" />
        </span>
        <p className="text-[1.375rem] leading-7 font-semibold">Sổ thu chi</p>
      </div>
      {children}
    </div>
  );
}
