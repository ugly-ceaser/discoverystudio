import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { PlayOnView } from "@/components/ui/play-on-view";
import { DawnCanvas } from "@/features/landing/dawn-canvas";

/** One task on the left, a picture in the sunrise on the right. The picture marks `data-sun`. */
export function SplitPage({
  picture,
  children,
  below,
}: {
  picture: ReactNode;
  children: ReactNode;
  below?: ReactNode;
}) {
  return (
    <main className="three-colors">
      <div className="grid lg:min-h-svh lg:grid-cols-[1fr_1.05fr]">
        <div className="flex flex-col px-5 pb-16 sm:px-10 lg:pl-[max(2.5rem,calc((100vw-72rem)/2+2.5rem))]">
          <header className="py-6">
            <Link href="/" aria-label="Discovery Studio home">
              <Logo />
            </Link>
          </header>
          <div className="my-auto max-w-lg pt-10 sm:pt-14 lg:pt-0">{children}</div>
        </div>
        <div className="dawn relative isolate flex flex-col justify-center overflow-hidden px-5 pt-14 pb-24 sm:px-10">
          <DawnCanvas />
          <PlayOnView>{picture}</PlayOnView>
        </div>
      </div>
      {below}
    </main>
  );
}
