/**
 * Razorpay Checkout (https://checkout.razorpay.com/v1/checkout.js) is loaded on demand: warmed up when a fundraiser
 * page opens and awaited when the donor presses Donate.  UPI, cards, netbanking and wallets are all chosen inside it.
 */
const CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
const LOAD_TIMEOUT_MS = 15_000;

/** What Razorpay hands back after a payment. The server checks all three before recording anything. */
export interface RazorpayPayment {
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
}

export interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill: { name?: string; email?: string; contact?: string };
  theme: { color: string };
  handler: (payment?: RazorpayPayment) => void;
  modal: { ondismiss: () => void };
}

export type RazorpayCheckout = new (options: RazorpayOptions) => { open(): void };

type RazorpayWindow = Window & { Razorpay?: RazorpayCheckout };

let loader: Promise<RazorpayCheckout> | undefined;

export function loadRazorpayCheckout(): Promise<RazorpayCheckout> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Razorpay Checkout needs a browser'));
  const existing = (window as RazorpayWindow).Razorpay;
  if (existing) return Promise.resolve(existing);

  loader ??= new Promise<RazorpayCheckout>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = (reason: string) => {
      clearTimeout(timer);
      script.remove();
      loader = undefined;                 // allow a retry on the next attempt
      reject(new Error(reason));
    };
    const timer = setTimeout(() => fail('Timed out loading Razorpay Checkout'), LOAD_TIMEOUT_MS);
    script.src = CHECKOUT_SRC;
    script.async = true;
    script.onload = () => {
      const ctor = (window as RazorpayWindow).Razorpay;
      if (!ctor) return fail('Razorpay Checkout loaded without a Razorpay constructor');
      clearTimeout(timer);
      resolve(ctor);
    };
    script.onerror = () => fail('Failed to load Razorpay Checkout');
    document.head.appendChild(script);
  });
  return loader;
}
