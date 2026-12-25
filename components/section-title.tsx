interface SectionTitleProps {
  title: string;
  action?: React.ReactNode;
}

export function SectionTitle({ title, action }: SectionTitleProps) {
  return (
    <div className="flex min-h-6 items-center justify-between gap-3">
      <h2 className="text-[1.0625rem] leading-6 font-semibold">{title}</h2>
      {action}
    </div>
  );
}

/** Text link at the end of a section title, with a finger-sized hit area. */
export const sectionLinkClass =
  "relative text-[0.8125rem] font-medium text-primary after:absolute after:-inset-x-2 after:-inset-y-3 hover:underline";
