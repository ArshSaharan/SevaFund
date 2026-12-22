/** Google Identity Services (https://accounts.google.com/gsi/client), loaded the first time someone chooses Google. */
export interface GoogleCredential { credential?: string }

/** The parts used here. */
export interface GoogleIdentity {
  initialize(options: { client_id: string; callback: (response: GoogleCredential) => void; auto_select: boolean }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
}

type GoogleWindow = Window & { google?: { accounts?: { id?: GoogleIdentity } } };

let loader: Promise<void> | undefined;

export const googleIdentity = (): GoogleIdentity | undefined => (window as GoogleWindow).google?.accounts?.id;

export function loadGoogleIdentity(): Promise<void> {
  if (googleIdentity()) return Promise.resolve();
  loader ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      loader = undefined; // allow a retry next time the tab is opened
      reject(new Error('Failed to load Google Identity Services'));
    };
    document.head.appendChild(script);
  });
  return loader;
}
