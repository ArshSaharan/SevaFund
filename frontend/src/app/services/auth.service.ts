import { DestroyRef, Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';

export interface User {
  id: number;
  email?: string;
  phone_number?: string;
  full_name: string;
  avatar_url?: string;
  role: 'USER' | 'ADMIN' | 'TRUST_REVIEWER';
  is_identity_verified: boolean;
  is_email_verified?: boolean;
  is_phone_verified?: boolean;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface OTPSendResponse {
  phone_number: string;
  message: string;
  expires_in_seconds: number;
}

/** Sign-in methods the server can offer; email & password is always available and primary. */
export interface SignInMethods {
  primary: 'password';
  password: boolean;
  google: boolean;
  phone_otp: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/auth`;

  currentUser = signal<User | null>(null);
  token = signal<string | null>(localStorage.getItem('sevafund_token'));
  isAuthenticated = computed(() => !!this.currentUser());
  isAdmin = computed(() => this.currentUser()?.role === 'ADMIN');

  constructor() {
    this.readSavedUser();
    // Another tab signed out or changed account: this one must not keep showing the previous person.
    const followOtherTabs = (event: StorageEvent) => {
      if (event.key && event.key !== 'sevafund_token' && event.key !== 'sevafund_user') return;
      this.token.set(localStorage.getItem('sevafund_token'));
      this.readSavedUser();
    };
    window.addEventListener('storage', followOtherTabs);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', followOtherTabs));
    // Check the saved token once this service exists: the auth interceptor injects it, so calling the API from inside
    // the constructor is a circular dependency that failed every time and signed people out on each refresh.
    if (this.token()) {
      // A refused token signs the person out in error.interceptor.ts.
      queueMicrotask(() => this.fetchProfile().subscribe({ error: () => undefined }));
    }
  }

  login(email: string, password: string): Observable<TokenResponse> {
    return this.http.post<TokenResponse>(`${this.apiUrl}/login`, { email, password }).pipe(
      tap(res => this.handleAuthSuccess(res))
    );
  }

  register(data: { email: string; password: string; full_name: string; phone_number?: string }): Observable<TokenResponse> {
    return this.http.post<TokenResponse>(`${this.apiUrl}/register`, data).pipe(
      tap(res => this.handleAuthSuccess(res))
    );
  }

  loginWithGoogle(idToken: string): Observable<TokenResponse> {
    return this.http.post<TokenResponse>(`${this.apiUrl}/google`, { id_token: idToken }).pipe(
      tap(res => this.handleAuthSuccess(res))
    );
  }

  getSignInMethods(): Observable<SignInMethods> {
    return this.http.get<SignInMethods>(`${this.apiUrl}/methods`);
  }

  sendMobileOtp(phoneNumber: string): Observable<OTPSendResponse> {
    return this.http.post<OTPSendResponse>(`${this.apiUrl}/otp/send`, { phone_number: phoneNumber });
  }

  verifyMobileOtp(phoneNumber: string, otp: string, fullName?: string): Observable<TokenResponse> {
    return this.http.post<TokenResponse>(`${this.apiUrl}/otp/verify`, {
      phone_number: phoneNumber,
      otp,
      full_name: fullName
    }).pipe(
      tap(res => this.handleAuthSuccess(res))
    );
  }

  fetchProfile(): Observable<User> {
    const askedWith = this.token();
    return this.http.get<User>(`${this.apiUrl}/me`).pipe(
      tap(user => {
        if (this.token() !== askedWith) return;       // signed out or changed account while this was under way
        this.currentUser.set(user);
        localStorage.setItem('sevafund_user', JSON.stringify(user));
      })
    );
  }

  logout() {
    this.currentUser.set(null);
    this.token.set(null);
    localStorage.removeItem('sevafund_token');
    localStorage.removeItem('sevafund_user');
  }

  private readSavedUser() {
    let user: User | null = null;
    try {
      user = JSON.parse(localStorage.getItem('sevafund_user') ?? 'null');
    } catch {
      localStorage.removeItem('sevafund_user');
    }
    this.currentUser.set(this.token() ? user : null);
  }

  private handleAuthSuccess(res: TokenResponse) {
    this.token.set(res.access_token);
    this.currentUser.set(res.user);
    localStorage.setItem('sevafund_token', res.access_token);
    localStorage.setItem('sevafund_user', JSON.stringify(res.user));
  }
}
