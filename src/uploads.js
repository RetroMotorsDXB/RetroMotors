import { t, onLangChange } from './i18n.js';
import { MAX_FILE_BYTES, MAX_PHOTOS } from './config.js';

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const LICENSE_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_EDGE = 2000;

// Shrinks large photos before upload (faster on mobile data, smaller storage).
// Falls back to the original file if the browser can't process it.
export async function preparePhoto(file) {
  const big = file.size > 1.5 * 1024 * 1024;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && !big) { bitmap.close?.(); return file; }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

export function extensionFor(file) {
  if (file.type === 'image/png') return 'png';
  if (file.type === 'image/webp') return 'webp';
  if (file.type === 'application/pdf') return 'pdf';
  return 'jpg';
}

// A photo picker with previews, remove and replace buttons.
export class PhotoPicker {
  constructor(root) {
    this.root = root;
    this.files = [];
    this.input = root.querySelector('input[type=file]');
    this.list = root.querySelector('.thumbs');
    this.addBtn = root.querySelector('.add-photos');
    this.errorEl = root.querySelector('.field-error');
    this.replaceIndex = null;
    this.addBtn.addEventListener('click', () => { this.replaceIndex = null; this.input.multiple = true; this.input.click(); });
    this.input.addEventListener('change', () => this.onPick());
    onLangChange(() => this.render());
  }

  onPick() {
    const picked = Array.from(this.input.files || []);
    this.input.value = '';
    const problems = [];
    const ok = [];
    for (const f of picked) {
      if (!PHOTO_TYPES.includes(f.type)) problems.push(t('err.photoType', { name: f.name }));
      else if (f.size > MAX_FILE_BYTES) problems.push(t('err.fileSize', { name: f.name }));
      else ok.push(f);
    }
    if (this.replaceIndex !== null && ok[0]) {
      this.files[this.replaceIndex] = this.wrap(ok[0]);
    } else {
      for (const f of ok) {
        if (this.files.length >= MAX_PHOTOS) { problems.push(t('err.photosMax')); break; }
        this.files.push(this.wrap(f));
      }
    }
    this.replaceIndex = null;
    this.render();
    this.setError(problems[0] || '');
    if (!problems.length) this.root.dispatchEvent(new CustomEvent('photos-changed', { bubbles: true }));
  }

  wrap(file) {
    return { file, url: URL.createObjectURL(file) };
  }

  render() {
    this.list.innerHTML = '';
    this.files.forEach((item, i) => {
      const li = document.createElement('li');
      li.className = 'thumb';
      const img = document.createElement('img');
      img.src = item.url;
      img.alt = item.file.name;
      const actions = document.createElement('div');
      actions.className = 'thumb-actions';
      const replace = document.createElement('button');
      replace.type = 'button';
      replace.className = 'chip';
      replace.textContent = t('reg.replace');
      replace.addEventListener('click', () => { this.replaceIndex = i; this.input.multiple = false; this.input.click(); });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'chip chip-danger';
      remove.textContent = t('reg.remove');
      remove.addEventListener('click', () => {
        URL.revokeObjectURL(item.url);
        this.files.splice(i, 1);
        this.render();
      });
      actions.append(replace, remove);
      li.append(img, actions);
      this.list.append(li);
    });
    this.addBtn.hidden = this.files.length >= MAX_PHOTOS;
    this.root.querySelector('.photo-count').textContent = `${this.files.length} / ${MAX_PHOTOS}`;
  }

  validate() {
    if (this.files.length < 1) return t('err.photosMin');
    if (this.files.length > MAX_PHOTOS) return t('err.photosMax');
    return '';
  }

  setError(msg) {
    this.errorEl.textContent = msg;
    this.root.classList.toggle('has-error', !!msg);
    this.addBtn.setAttribute('aria-invalid', msg ? 'true' : 'false');
  }

  reset() {
    this.files.forEach((f) => URL.revokeObjectURL(f.url));
    this.files = [];
    this.render();
    this.setError('');
  }
}

// Single-file picker for the commercial licence.
export class LicensePicker {
  constructor(root) {
    this.root = root;
    this.file = null;
    this.input = root.querySelector('input[type=file]');
    this.btn = root.querySelector('.attach-license');
    this.preview = root.querySelector('.license-preview');
    this.errorEl = root.querySelector('.field-error');
    this.btn.addEventListener('click', () => this.input.click());
    this.input.addEventListener('change', () => this.onPick());
    onLangChange(() => this.render());
  }

  onPick() {
    const f = this.input.files?.[0];
    this.input.value = '';
    if (!f) return;
    if (!LICENSE_TYPES.includes(f.type)) { this.setError(t('err.licenseType')); return; }
    if (f.size > MAX_FILE_BYTES) { this.setError(t('err.fileSize', { name: f.name })); return; }
    if (this.url) URL.revokeObjectURL(this.url);
    this.file = f;
    this.url = f.type.startsWith('image/') ? URL.createObjectURL(f) : null;
    this.setError('');
    this.render();
  }

  render() {
    this.preview.innerHTML = '';
    this.btn.textContent = this.file ? t('reg.replace') : t('reg.attachLicense');
    if (!this.file) return;
    const box = document.createElement('div');
    box.className = 'license-file';
    if (this.url) {
      const img = document.createElement('img');
      img.src = this.url;
      img.alt = this.file.name;
      box.append(img);
    } else {
      const icon = document.createElement('span');
      icon.className = 'pdf-icon';
      icon.textContent = 'PDF';
      icon.setAttribute('aria-hidden', 'true');
      box.append(icon);
    }
    const name = document.createElement('span');
    name.className = 'license-name';
    name.textContent = `${this.file.name} · ${(this.file.size / 1024 / 1024).toFixed(1)} MB`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'chip chip-danger';
    remove.textContent = t('reg.remove');
    remove.addEventListener('click', () => { this.reset(); });
    box.append(name, remove);
    this.preview.append(box);
  }

  validate() {
    return this.file ? '' : t('err.licenseMissing');
  }

  setError(msg) {
    this.errorEl.textContent = msg;
    this.root.classList.toggle('has-error', !!msg);
    this.btn.setAttribute('aria-invalid', msg ? 'true' : 'false');
  }

  reset() {
    if (this.url) URL.revokeObjectURL(this.url);
    this.file = null;
    this.url = null;
    this.render();
    this.setError('');
  }
}
