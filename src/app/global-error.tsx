"use client";

import "./globals.css";
import { MessagePage } from "@/components/errors/message-page";
import { Button } from "@/components/ui/button";

// Replaces the root layout when the layout itself fails.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Discovery Studio didn’t load</title>
        <MessagePage
          title="Discovery Studio didn’t load"
          message="Something went wrong on our side. Try again, or come back in a few minutes."
          actions={<Button onClick={() => retry()}>Try again</Button>}
        />
      </body>
    </html>
  );
}
