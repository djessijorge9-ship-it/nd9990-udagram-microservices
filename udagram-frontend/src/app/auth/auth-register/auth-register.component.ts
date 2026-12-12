import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, FormControl, Validators, ReactiveFormsModule } from '@angular/forms';
import { IonicModule, ModalController } from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-auth-register',
  templateUrl: './auth-register.component.html',
  standalone: true,
  imports: [
    IonicModule,
    CommonModule,
    ReactiveFormsModule
  ]
})
export class AuthRegisterComponent implements OnInit {
  registerForm!: FormGroup;
  error = '';
  busy = false;

  cancel() { this.modal.dismiss(); }

  constructor(
    private formBuilder: FormBuilder,
    private auth: AuthService,
    private modal: ModalController
  ) { }

  ngOnInit() {
    this.registerForm = this.formBuilder.group({
      password_confirm: new FormControl('', Validators.required),
      password: new FormControl('', [Validators.required, Validators.minLength(8)]),
      email: new FormControl('', [Validators.required, Validators.email])
    }, { validators: this.passwordsMatch });
  }

  async onSubmit(event: Event) {
    event.preventDefault();
    if (this.registerForm.invalid || this.busy) return;
    if (new TextEncoder().encode(this.registerForm.controls['password'].value).length > 72) {
      this.error = 'Please use a password of 72 bytes or fewer.';
      return;
    }
    this.busy = true;
    this.error = '';
    try {
      const {email, password} = this.registerForm.value;
      await this.auth.register(email, password);
      await this.modal.dismiss();
    } catch (err: any) {
      this.error = err.status === 422
        ? 'An account already exists for this email. Please log in.'
        : 'Could not register. Check your details and try again.';
    } finally {
      this.busy = false;
    }
  }

  passwordsMatch(group: FormGroup) {
    return group.controls['password'].value === group.controls['password_confirm'].value 
      ? null 
      : { passwordsMisMatch: true };
  }
}
