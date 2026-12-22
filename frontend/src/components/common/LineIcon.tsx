import type { HTMLAttributes } from "react";

export function LineIcon({ name, className = "", ...props }: HTMLAttributes<HTMLElement> & { name: string }) {
  return <i {...props} aria-hidden="true" className={`lni lni-${name} ${className}`} />;
}
