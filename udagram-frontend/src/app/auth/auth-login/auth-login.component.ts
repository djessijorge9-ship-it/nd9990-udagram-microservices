import { Component, OnInit } from '@angular/core';
import { NonNullableFormBuilder, FormGroup, FormControl, Validators, ReactiveFormsModule } from '@angular/forms';
import { IonicModule, ModalController } from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { AuthService } from '../services/auth.service';

interface LoginForm {
  email: FormControl<string>;
  password: FormControl<string>;
}

@Component({
  selector: 'app-auth-login',
  templateUrl: './auth-login.component.html',
  standalone: true,
  imports: [
    IonicModule,
    CommonModule,
    ReactiveFormsModule
  ]
})
export class AuthLoginComponent implements OnInit {
  loginForm!: FormGroup<LoginForm>;
  error = '';
  busy = false;

  cancel() { this.modal.dismiss(); }

  constructor(
    private formBuilder: NonNullableFormBuilder,
    private auth: AuthService,
    private modal: ModalController
  ) { }

  ngOnInit() {
    this.loginForm = this.formBuilder.group<LoginForm>({
      password: new FormControl('', { 
        nonNullable: true, 
        validators: Validators.required 
      }),
      email: new FormControl('', {
        nonNullable: true,
        validators: [
          Validators.required,
          Validators.email
        ]
      })
    });
  }

  async onSubmit(event: Event) {
    event.preventDefault();

    if (this.loginForm.invalid || this.busy) return;
    if (new TextEncoder().encode(this.loginForm.controls['password'].value).length > 72) {
      this.error = 'Please use a password of 72 bytes or fewer.';
      return;
    }
    this.busy = true;
    this.error = '';

    try {
      await this.auth.login(
        this.loginForm.controls.email.value,
        this.loginForm.controls.password.value
      );
      await this.modal.dismiss();
    } catch (err: any) {
      this.error = err.status === 401
        ? 'The email or password was incorrect.'
        : 'Could not sign in. Try again.';
    } finally {
      this.busy = false;
    }
  }
}
