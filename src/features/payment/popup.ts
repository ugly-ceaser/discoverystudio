/** How long Paystack may take to show its window. */
const LOAD_MS = 25_000;

export type PopupEnd = "success" | "closed" | "unavailable";

/**
 * Opens Paystack's window over the page and waits until it is gone. What it says is
 * only a hint about what to do next: our server asks Paystack whether anybody paid.
 */
export async function openPopup(checkoutUrl: string): Promise<PopupEnd> {
  // Loaded when needed. It touches the page as soon as it runs.
  const { default: PaystackPop } = await import("@paystack/inline-js");
  const accessCode = new URL(checkoutUrl).pathname.split("/").at(-1)!;
  // One for each payment, because it remembers earlier ones with their callbacks.
  const popup = new PaystackPop();
  const frames = [popup.backgroundIframe, popup.checkoutIframe];
  popup.checkoutIframe.title = "Pay with Paystack";
  // Nothing behind the window can be reached or scrolled while it is open.
  const behind = [...document.body.children].filter(
    (element): element is HTMLElement =>
      element instanceof HTMLElement &&
      !frames.some((frame) => frame === element) &&
      !element.inert,
  );
  const page = document.documentElement;
  const overflow = page.style.overflow;
  behind.forEach((element) => (element.inert = true));
  page.style.overflow = "hidden";

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<PopupEnd>((resolve) => {
      timer = setTimeout(() => resolve("unavailable"), LOAD_MS);
      popup.resumeTransaction(accessCode, {
        onLoad: () => {
          clearTimeout(timer);
          popup.checkoutIframe.focus();
        },
        onSuccess: () => resolve("success"),
        onCancel: () => resolve("closed"),
        onError: () => resolve("unavailable"),
      });
    });
  } finally {
    clearTimeout(timer);
    page.style.overflow = overflow;
    behind.forEach((element) => (element.inert = false));
    frames.forEach((frame) => (frame.style.visibility = "hidden"));
    popup.checkoutIframe.title = "";
    // It still writes to its frames for a moment after closing.
    setTimeout(() => frames.forEach((frame) => frame.remove()), 1_000);
  }
}
