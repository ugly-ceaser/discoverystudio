"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

export function InteractiveExamples() {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  return (
    <div className="flex flex-wrap gap-3">
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Open dialog
      </Button>
      <Button variant="secondary" onClick={() => toast.success("Answer saved.")}>
        Show success
      </Button>
      <Button
        variant="secondary"
        onClick={() => toast.error("Your answer wasn’t saved. Try again.")}
      >
        Show error
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Finish discovery now?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Keep answering
            </Button>
            <Button onClick={() => setOpen(false)}>Finish discovery</Button>
          </>
        }
      >
        <p>Topics you haven’t covered will be listed as open questions.</p>
      </Modal>
    </div>
  );
}
