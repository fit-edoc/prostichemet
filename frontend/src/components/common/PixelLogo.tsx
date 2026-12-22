import Image from "next/image";

export function PixelLogo({ size = 28, className = "" }: { size?: number; className?: string }) {
  return <Image src="/prospail.svg" alt="" width={size} height={size} className={"shrink-0 " + className} />;
}
