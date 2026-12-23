import type { Metadata } from "next";
import { MessagePage } from "@/components/errors/message-page";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <MessagePage
      title="Page not found"
      message="Check the address, or go back to the home page."
      actions={<ButtonLink href="/">Go to home page</ButtonLink>}
    />
  );
}
