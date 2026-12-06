import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { Footer } from "@/components/Footer";
import { Backdrop } from "@/components/backdrop/Backdrop";
import { CallCoach } from "@/components/call/CallCoach";

export const metadata: Metadata = {
  title: "Live Call Coach | Savdhan",
  description: "Put a suspicious call on speaker. Savdhan warns you about scam tricks, right on your phone.",
};

export default function CallPage() {
  return (
    <>
      <Backdrop variant="call" />
      <SiteHeader current="/call" />
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        <CallCoach />
      </main>
      <Footer />
    </>
  );
}
