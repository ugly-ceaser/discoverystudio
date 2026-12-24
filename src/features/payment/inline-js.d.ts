/** The parts of Paystack's popup that we use. The package has no types of its own. */
declare module "@paystack/inline-js" {
  export default class PaystackPop {
    checkoutIframe: HTMLIFrameElement;
    backgroundIframe: HTMLIFrameElement;
    resumeTransaction(
      accessCode: string,
      callbacks: {
        onLoad?: () => void;
        onSuccess?: () => void;
        /** Also called when the client closes it to wait for a bank transfer. */
        onCancel?: () => void;
        onError?: () => void;
      },
    ): void;
  }
}
