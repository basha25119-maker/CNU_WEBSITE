import Link from "next/link";
import Image from "next/image";

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className="group flex items-center gap-3">
      <span
        className={
          "relative h-11 w-11 shrink-0 overflow-hidden rounded-full ring-2 ring-offset-2 transition-transform duration-300 group-hover:scale-105 " +
          (light
            ? "ring-gold/80 ring-offset-ink shadow-[0_0_16px_rgba(161,98,7,0.55)]"
            : "ring-gold ring-offset-cream shadow-[0_0_14px_rgba(161,98,7,0.4)]")
        }
      >
        <Image src="/logo.jpg" alt="CNU Barbers" fill className="object-cover" sizes="44px" />
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={
            "font-display text-lg tracking-wide " +
            (light ? "text-cream" : "text-ink")
          }
        >
          CNU Barbers
        </span>
        <span
          className={
            "text-[10px] uppercase tracking-[0.35em] " +
            (light ? "text-cream/60" : "text-muted")
          }
        >
          Est. Ilford &amp; Barking
        </span>
      </span>
    </Link>
  );
}
