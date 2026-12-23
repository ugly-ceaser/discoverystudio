"use client";

import { useEffect } from "react";
import { MessagePage } from "@/components/errors/message-page";
import { Button, ButtonLink } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <MessagePage
      title="This page didn’t load"
      message="Something went wrong on our side. Try again, or come back in a few minutes."
      actions={
        <>
          <Button onClick={() => retry()}>Try again</Button>
          <ButtonLink href="/" variant="secondary">
            Go to home page
          </ButtonLink>
        </>
      }
    />
  );
}
