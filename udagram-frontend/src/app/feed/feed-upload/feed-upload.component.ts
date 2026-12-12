import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, FormControl, Validators, ReactiveFormsModule } from '@angular/forms';
import { IonicModule, LoadingController, ModalController } from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { FeedProviderService } from '../services/feed.provider.service';

@Component({
  selector: 'app-feed-upload',
  templateUrl: './feed-upload.component.html',
  standalone: true,
  imports: [
    IonicModule,
    CommonModule,
    ReactiveFormsModule
  ]
})
export class FeedUploadComponent implements OnInit {
  previewDataUrl: string | ArrayBuffer | null = null;
  error = '';
  file: File | null = null;
  uploadForm!: FormGroup;

  constructor(
    private feed: FeedProviderService,
    private formBuilder: FormBuilder,
    private loadingController: LoadingController,
    private modalController: ModalController
  ) { }

  ngOnInit() {
    this.uploadForm = this.formBuilder.group({
      caption: new FormControl('', [Validators.required, Validators.pattern(/.*\S.*/), Validators.maxLength(255)])
    });
  }

  setPreviewDataUrl(file: Blob) {
    const reader = new FileReader();
    reader.onloadend = () => {
      this.previewDataUrl = reader.result;
    };
    reader.readAsDataURL(file);
  }

  selectImage(event: Event) {
    const element = event.currentTarget as HTMLInputElement;
    const fileList: FileList | null = element.files;

    this.error = '';
    this.previewDataUrl = null;
    this.file = null;
    if (fileList?.length) {
      if (!['image/jpeg', 'image/png'].includes(fileList[0].type)) {
        this.error = 'Choose a JPEG or PNG file.';
        return;
      }
      if (!fileList[0].size || fileList[0].size > 5 * 1024 * 1024) {
        this.error = 'Choose a non-empty photo of up to 5 MiB.';
        return;
      }
      this.file = fileList[0];
      this.setPreviewDataUrl(this.file);
    }
  }

  async onSubmit(event: Event) {
    event.preventDefault();
    if (this.uploadForm.invalid || !this.file) return;
    this.error = '';
    const loading = await this.loadingController.create();
    await loading.present();


    try {
      await this.feed.uploadFeedItem(this.uploadForm.controls['caption'].value, this.file);
      await this.modalController.dismiss();
    } catch (err: any) {
      this.error = err.status === 401 ? 'Please log out and sign in again.' : 'Could not publish your photo. Try again.';
    } finally {
      await loading.dismiss();
    }
  }

  cancel() {
    this.modalController.dismiss();
  }
}
