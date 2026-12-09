import React, { useCallback, useEffect, useRef, useState } from 'react';
import Modal from '../common/Modal';
import LoadingSpinner from '../common/LoadingSpinner';
import { Button, Field, inputClass } from '../common/ui';
import { getBlogMediaApi, uploadBlogMediaApi } from '../../services/blogService';
import { toast, toastError } from '../../utils/toast';
import { confirmDialog } from '../../utils/confirm';

export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// Checked again on the server; here only to answer at once
export function checkImageFile(file) {
  if (!file) return 'Choose an image.';
  if (!IMAGE_ACCEPT.split(',').includes(file.type)) return 'Use a JPEG, PNG or WebP image.';
  if (file.size > MAX_IMAGE_BYTES) return 'The image is larger than 5 MB.';
  return null;
}

// Pick an image from the blog's media library, or upload a new one (with its
// alt text). onSelect receives the media item ({ path, url, alt, ... }).
export default function MediaPicker({ isOpen, onClose, onSelect, title = 'Choose an image' }) {
  const [items, setItems] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [file, setFile] = useState(null);
  const [alt, setAlt] = useState('');
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef(null);

  const load = useCallback((p) => {
    getBlogMediaApi({ page: p, limit: 18 })
      .then(({ data }) => {
        setItems((prev) => (p === 1 ? data.items : [...(prev || []), ...data.items]));
        setTotalPages(data.totalPages);
        setPage(p);
      })
      .catch((err) => { toastError(err, 'Could not load the media library.'); setItems((prev) => prev || []); });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setItems(null);
    setFile(null);
    setAlt('');
    load(1);
  }, [isOpen, load]);

  const upload = async () => {
    const problem = checkImageFile(file);
    if (problem) { toast.error(problem); return; }
    if (!alt.trim()) { toast.error('Add alt text: describe the image.'); return; }
    setUploading(true);
    try {
      const { data } = await uploadBlogMediaApi(file, alt.trim());
      toast.success('Image uploaded.');
      onSelect(data.item);
    } catch (err) {
      toastError(err, 'Could not upload the image.');
    }
    setUploading(false);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidth="max-w-5xl">
      <div className="space-y-5">
        <div className="rounded-lg border border-dashed border-gray-300 p-4">
          <p className="text-body-sm font-medium text-gray-900">Upload a new image</p>
          <p className="mt-0.5 text-caption text-gray-500">JPEG, PNG or WebP, up to 5 MB.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div>
              <input ref={inputRef} type="file" accept={IMAGE_ACCEPT} className="sr-only" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              <Button className="w-full" onClick={() => inputRef.current?.click()}>
                <span className="truncate">{file ? file.name : 'Choose file'}</span>
              </Button>
            </div>
            <Field label="Alt text">
              <input className={inputClass} value={alt} maxLength={200} onChange={(e) => setAlt(e.target.value)} placeholder="What the image shows" />
            </Field>
            <Button variant="primary" onClick={upload} disabled={!file || uploading}>{uploading ? 'Uploading…' : 'Upload'}</Button>
          </div>
        </div>

        <div>
          <p className="mb-2 text-label text-gray-700">Media library</p>
          {!items ? (
            <div className="flex justify-center py-10"><LoadingSpinner /></div>
          ) : items.length === 0 ? (
            <p className="py-8 text-center text-body-sm text-gray-500">No images yet. Upload the first one above.</p>
          ) : (
            <>
              <div className="grid max-h-[calc(100vh-22rem)] min-h-[16rem] grid-cols-3 gap-3 overflow-y-auto pr-1 sm:grid-cols-4 lg:grid-cols-5">
                {items.map((m) => (
                  <button
                    key={m._id}
                    type="button"
                    onClick={() => onSelect(m)}
                    className="group overflow-hidden rounded-lg border border-gray-200 text-left hover:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    title={m.alt || m.originalName}
                  >
                    <img src={m.thumbUrl} alt={m.alt} className="aspect-[4/3] w-full bg-gray-50 object-cover" loading="lazy" />
                    <span className="block truncate px-2 py-1 text-caption text-gray-600">{m.alt || m.originalName}</span>
                  </button>
                ))}
              </div>
              {page < totalPages && (
                <div className="mt-3 text-center"><Button size="sm" onClick={() => load(page + 1)}>Load more</Button></div>
              )}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

// An image setting (featured image, category image, author photo): preview,
// choose from the library, remove
export function ImageField({ label, hint, value, onChange }) {
  const [open, setOpen] = useState(false);
  // Only clears this setting: the file stays in the media library
  const remove = async () => {
    const ok = await confirmDialog({
      title: 'Remove this image?',
      message: 'It will be taken off here when you save. The file stays in the media library, so you can choose it again.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (ok) onChange(null);
  };
  return (
    <div>
      <span className="mb-1.5 block text-label text-gray-700">{label}</span>
      {value?.url ? (
        <div className="overflow-hidden rounded-lg border border-gray-200">
          <img src={value.url} alt={value.alt || ''} className="aspect-[16/9] w-full bg-gray-50 object-cover" />
          <div className="flex gap-2 border-t border-gray-100 p-2">
            <Button size="sm" onClick={() => setOpen(true)}>Replace</Button>
            <Button size="sm" variant="ghost" onClick={remove}>Remove</Button>
          </div>
        </div>
      ) : (
        <Button className="w-full" onClick={() => setOpen(true)}>Choose image</Button>
      )}
      {hint && <span className="mt-1 block text-caption text-gray-500">{hint}</span>}
      <MediaPicker
        isOpen={open}
        onClose={() => setOpen(false)}
        onSelect={(item) => { onChange(item); setOpen(false); }}
        title={label}
      />
    </div>
  );
}
