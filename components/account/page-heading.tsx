import type { ReactNode } from "react";

/** The h1 and intro line at the top of an account page. */
export function AccountPageHeading({ title, text, children }: { title: ReactNode; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 pb-6 lg:pb-8">
      <h1 className="text-h1 font-bold text-navy">{title}</h1>
      {text && <p className="text-body text-text">{text}</p>}
      {children}
    </div>
  );
}
