import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteBlogMediaApi, getBlogMediaApi, updateBlogMediaApi, uploadBlogMediaApi,
} from '../../services/blogService';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { Button, Card, EmptyState, Field, PageHeader, inputClass } from '../../components/common/ui';
import { IMAGE_ACCEPT, checkImageFile } from '../../components/blog/MediaPicker';
import { confirmDialog } from '../../utils/confirm';
import { toast, toastError } from '../../utils/toast';
import { formatDate } from '../../utils/formatters';

const PAGE_SIZE = 24;
const kb = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

export default function BlogMediaPage() {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [alt, setAlt] = useState('');
  const [busy, setBusy] = useState(false);
  const [upload, setUpload] = useState(null); // { file, alt }
  const inputRef = useRef(null);

  const load = useCallback(() => {
    getBlogMediaApi({ page, limit: PAGE_SIZE })
      .then(({ data: d }) => setData(d))
      .catch((err) => { toastError(err, 'Could not load the media library.'); setData({ items: [], total: 0, totalPages: 1, failed: true }); });
  }, [page]);

  useEffect(() => { load(); }, [load]);

  const pickFile = (file) => {
    const problem = checkImageFile(file);
    if (problem) { toast.error(problem); return; }
    setUpload({ file, alt: '' });
  };

  const doUpload = async () => {
    if (!upload.alt.trim()) { toast.error('Add alt text: describe the image.'); return; }
    setBusy(true);
    try {
      await uploadBlogMediaApi(upload.file, upload.alt.trim());
      toast.success('Image uploaded.');
      setUpload(null);
      if (page === 1) load(); else setPage(1);
    } catch (err) {
      toastError(err, 'Could not upload the image.');
    }
    setBusy(false);
  };

  const saveAlt = async () => {
    setBusy(true);
    try {
      await updateBlogMediaApi(selected._id, alt.trim());
      toast.success('Saved. Images already placed in posts keep the alt text they were given there.');
      setSelected(null);
      load();
    } catch (err) {
      toastError(err, 'Could not save.');
    }
    setBusy(false);
  };

  const remove = async () => {
    const ok = await confirmDialog({ title: 'Delete this image?', message: 'It will be deleted for good. Images still used by a post, category or author can’t be deleted.', confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteBlogMediaApi(selected._id);
      toast.success('Image deleted.');
      setSelected(null);
      load();
    } catch (err) {
      toastError(err, 'Could not delete the image.');
    }
    setBusy(false);
  };

  return (
    <div>
      <PageHeader
        title="Media"
        description="Images for the blog: JPEG, PNG or WebP up to 5 MB."
        actions={(
          <>
            <input ref={inputRef} type="file" accept={IMAGE_ACCEPT} className="sr-only" onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />
            <Button variant="primary" onClick={() => inputRef.current?.click()}>Upload image</Button>
          </>
        )}
      />
      <Card padded={false}>
        {!data ? (
          <div className="flex justify-center py-16"><LoadingSpinner /></div>
        ) : data.items.length === 0 ? (
          <EmptyState title={data.failed ? 'Could not load the media library' : 'No images yet'} description={data.failed ? 'Reload the page to try again.' : 'Upload images here or while writing a post.'} />
        ) : (
          <div className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
            {data.items.map((m) => (
              <button key={m._id} type="button" onClick={() => { setSelected(m); setAlt(m.alt || ''); }}
                className="overflow-hidden rounded-lg border border-gray-200 text-left transition-colors hover:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30">
                <img src={m.thumbUrl} alt={m.alt} loading="lazy" className="aspect-[4/3] w-full bg-gray-50 object-cover" />
                <span className="block truncate border-t border-gray-100 px-3 pt-2.5 text-body-sm font-medium text-gray-900">{m.alt || <span className="text-amber-700">No alt text</span>}</span>
                <span className="block truncate px-3 pb-2.5 pt-0.5 text-caption text-gray-500">{m.width && m.height ? `${m.width}×${m.height} · ` : ''}{kb(m.size)}</span>
              </button>
            ))}
          </div>
        )}
        <Pagination page={page} totalPages={data?.totalPages} total={data?.total} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </Card>

      <Modal isOpen={!!upload} onClose={() => setUpload(null)} title="Upload image" size="md">
        {upload && (
          <div className="space-y-4">
            <p className="truncate text-body-sm text-gray-600">{upload.file.name} · {kb(upload.file.size)}</p>
            <Field label="Alt text" hint="Describe the image for people who can't see it and for search engines.">
              <input className={inputClass} value={upload.alt} maxLength={200} autoFocus onChange={(e) => setUpload({ ...upload, alt: e.target.value })} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button onClick={() => setUpload(null)}>Cancel</Button>
              <Button variant="primary" onClick={doUpload} disabled={busy}>{busy ? 'Uploading…' : 'Upload'}</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={!!selected} onClose={() => setSelected(null)} title="Image" size="2xl">
        {selected && (
          <div className="space-y-4">
            <img src={selected.url} alt={selected.alt} className="max-h-80 w-full rounded-lg bg-gray-50 object-contain" />
            <p className="text-caption text-gray-500">
              {selected.originalName} · {selected.width && selected.height ? `${selected.width}×${selected.height} · ` : ''}{kb(selected.size)} · uploaded {formatDate(selected.createdAt)}
            </p>
            <Field label="Alt text">
              <input className={inputClass} value={alt} maxLength={200} onChange={(e) => setAlt(e.target.value)} />
            </Field>
            <Field label="Image address">
              <input className={inputClass} value={selected.url} readOnly onFocus={(e) => e.target.select()} />
            </Field>
            <div className="flex justify-between gap-2">
              <Button variant="danger-soft" onClick={remove} disabled={busy}>Delete</Button>
              <div className="flex gap-2">
                <Button onClick={() => setSelected(null)}>Cancel</Button>
                <Button variant="primary" onClick={saveAlt} disabled={busy}>Save</Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
