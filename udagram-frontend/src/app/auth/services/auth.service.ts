import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { User } from '../models/user.model';
import { ApiService } from '../../api/api.service';

interface Session {
  token: string;
  user: User;
}

@Injectable({providedIn: 'root'})
export class AuthService {
  readonly currentUser$ = new BehaviorSubject<User | null>(null);

  constructor(private api: ApiService) {
    const token = sessionStorage.getItem('jwt');
    const email = sessionStorage.getItem('email');
    if (token && email) {
      this.api.setAuthToken(token);
      this.currentUser$.next({email});
    }
  }

  private async authenticate(endpoint: string, email: string, password: string) {
    const {user, token} = await this.api.post<Session>(endpoint, {email: email.trim(), password});
    sessionStorage.setItem('email', user.email);
    sessionStorage.setItem('jwt', token);
    this.api.setAuthToken(token);
    this.currentUser$.next(user);
  }

  login(email: string, password: string) {
    return this.authenticate('/users/auth/login', email, password);
  }

  register(email: string, password: string) {
    return this.authenticate('/users/auth/', email, password);
  }

  logout() {
    sessionStorage.removeItem('email');
    sessionStorage.removeItem('jwt');
    this.api.setAuthToken(null);
    this.currentUser$.next(null);
  }
}
