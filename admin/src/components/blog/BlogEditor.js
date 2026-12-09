import React, { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import ReactQuill, { Quill } from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import './blogEditor.css';
import MediaPicker from './MediaPicker';
import Modal from '../common/Modal';
import { Button, Field, inputClass } from '../common/ui';

// Rich text editor for blog posts: Quill 2 (same editor as the app's comment
// box). The server sanitizes what it saves (utils/blog/sanitizeBlogHtml.js);
// the toolbar only offers what that allowlist keeps.

// Image caption: a small paragraph under an image (<p class="blog-caption">)
const Block = Quill.import('blots/block');
class Caption extends Block {
  static blotName = 'caption';
  static tagName = 'P';
  static className = 'blog-caption';
  static formats() { return true; }
}
Quill.register(Caption, true);

const ICON = {
  undo: 'M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3',
  redo: 'M15 15l6-6m0 0l-6-6m6 6H9a6 6 0 000 12h3',
  caption: 'M3.75 6.75h16.5M3.75 12h16.5M12 17.25h8.25',
  alt: 'M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 19.5h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5z',
};
const Svg = ({ d }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-[18px] w-[18px]" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

// Quill 2 writes every space as &nbsp; in its semantic HTML; plain spaces let
// text wrap normally on the website
export const editorHtml = (quill) => (quill ? quill.getSemanticHTML().replace(/&nbsp;/g, ' ') : '');

const BlogEditor = forwardRef(function BlogEditor({ defaultValue, onChange }, ref) {
  const quillRef = useRef(null);
  const [picker, setPicker] = useState(false);
  const [altEdit, setAltEdit] = useState(null); // { index, alt }
  const range = useRef(null);
  const toolbarId = useMemo(() => `blog-toolbar-${Math.random().toString(36).slice(2)}`, []);

  const editor = () => quillRef.current?.getEditor();
  useImperativeHandle(ref, () => ({ getHtml: () => editorHtml(editor()) }));

  const insertImage = useCallback((item) => {
    const quill = editor();
    if (!quill || !item) return;
    const index = range.current ? range.current.index : quill.getLength();
    quill.insertEmbed(index, 'image', item.url, 'user');
    const [leaf] = quill.getLeaf(index + 1);
    if (leaf?.domNode?.tagName === 'IMG' && item.alt) leaf.format('alt', item.alt);
    quill.update('user');
    quill.setSelection(index + 1, 0, 'user');
    setPicker(false);
  }, []);

  const saveAlt = () => {
    const quill = editor();
    const [leaf] = quill ? quill.getLeaf(altEdit.index + 1) : [];
    if (leaf?.domNode?.tagName === 'IMG') {
      leaf.format('alt', altEdit.alt.trim() || null);
      quill.update('user');
    }
    setAltEdit(null);
  };

  const modules = useMemo(() => ({
    history: { delay: 800, maxStack: 200, userOnly: true },
    table: true,
    toolbar: {
      container: `#${toolbarId}`,
      handlers: {
        image() {
          range.current = this.quill.getSelection(true);
          setPicker(true);
        },
        undo() { this.quill.history.undo(); },
        redo() { this.quill.history.redo(); },
        blogcaption() {
          const formats = this.quill.getFormat();
          this.quill.format('caption', !formats.caption, 'user');
        },
        blogalt() {
          const sel = this.quill.getSelection(true);
          const [leaf] = sel ? this.quill.getLeaf(sel.index + (sel.length ? 1 : 0)) : [];
          const img = leaf?.domNode?.tagName === 'IMG' ? leaf : null;
          if (!img) {
            // Select the image (click it) first
            const [prev] = sel ? this.quill.getLeaf(sel.index) : [];
            if (prev?.domNode?.tagName === 'IMG') {
              setAltEdit({ index: this.quill.getIndex(prev), alt: prev.domNode.getAttribute('alt') || '' });
            }
            return;
          }
          setAltEdit({ index: this.quill.getIndex(img), alt: img.domNode.getAttribute('alt') || '' });
        },
        blogtable(value) {
          const table = this.quill.getModule('table');
          if (!value || !table) return;
          if (value === 'insert') table.insertTable(3, 3);
          else if (value === 'row') table.insertRowBelow();
          else if (value === 'column') table.insertColumnRight();
          else if (value === 'delete-row') table.deleteRow();
          else if (value === 'delete-column') table.deleteColumn();
          else if (value === 'delete-table') table.deleteTable();
          // The menu is an action list, not a state
          const select = document.querySelector(`#${toolbarId} select.ql-blogtable`);
          if (select) {
            select.value = '';
            select.dispatchEvent(new Event('change'));
          }
        },
      },
    },
    clipboard: { matchVisual: false },
  }), [toolbarId]);

  const formats = useMemo(() => ['header', 'bold', 'italic', 'underline', 'strike', 'list', 'align', 'link', 'image', 'blockquote', 'code-block', 'code', 'table', 'caption'], []);

  return (
    <div className="blog-editor rounded-xl border border-gray-200 bg-white">
      <div id={toolbarId} className="sticky top-0 z-10 flex flex-wrap items-center gap-y-1 rounded-t-xl border-b border-gray-200 bg-white">
        <span className="ql-formats">
          <button type="button" className="ql-undo" title="Undo" aria-label="Undo"><Svg d={ICON.undo} /></button>
          <button type="button" className="ql-redo" title="Redo" aria-label="Redo"><Svg d={ICON.redo} /></button>
        </span>
        <span className="ql-formats">
          <select className="ql-header" defaultValue="" aria-label="Text style">
            <option value="1" />
            <option value="2" />
            <option value="3" />
            <option value="4" />
            <option value="" />
          </select>
        </span>
        <span className="ql-formats">
          <button type="button" className="ql-bold" aria-label="Bold" />
          <button type="button" className="ql-italic" aria-label="Italic" />
          <button type="button" className="ql-underline" aria-label="Underline" />
          <button type="button" className="ql-strike" aria-label="Strikethrough" />
        </span>
        <span className="ql-formats">
          <button type="button" className="ql-list" value="ordered" aria-label="Numbered list" />
          <button type="button" className="ql-list" value="bullet" aria-label="Bulleted list" />
          <select className="ql-align" defaultValue="" aria-label="Alignment">
            <option value="" />
            <option value="center" />
            <option value="right" />
            <option value="justify" />
          </select>
        </span>
        <span className="ql-formats">
          <button type="button" className="ql-link" aria-label="Link" />
          <button type="button" className="ql-image" aria-label="Image" />
          <button type="button" className="ql-blogalt" title="Image alt text (select an image first)" aria-label="Image alt text"><Svg d={ICON.alt} /></button>
          <button type="button" className="ql-blogcaption" title="Image caption (the line under an image)" aria-label="Image caption"><Svg d={ICON.caption} /></button>
        </span>
        <span className="ql-formats">
          <button type="button" className="ql-blockquote" aria-label="Quote" />
          <button type="button" className="ql-code-block" aria-label="Code block" />
          <select className="ql-blogtable" defaultValue="" aria-label="Table">
            <option value="">Table</option>
            <option value="insert">Insert table</option>
            <option value="row">Add row below</option>
            <option value="column">Add column right</option>
            <option value="delete-row">Delete row</option>
            <option value="delete-column">Delete column</option>
            <option value="delete-table">Delete table</option>
          </select>
        </span>
      </div>
      <ReactQuill
        ref={quillRef}
        theme="snow"
        defaultValue={defaultValue}
        onChange={(html, delta, source, ed) => onChange?.(source)}
        modules={modules}
        formats={formats}
        placeholder="Write the post…"
      />

      <MediaPicker isOpen={picker} onClose={() => setPicker(false)} onSelect={insertImage} title="Insert an image" />

      <Modal isOpen={!!altEdit} onClose={() => setAltEdit(null)} title="Image alt text">
        {altEdit && (
          <div className="space-y-4">
            <Field label="Alt text" hint="Describe the image for people who can't see it and for search engines.">
              <input className={inputClass} value={altEdit.alt} maxLength={200} autoFocus onChange={(e) => setAltEdit({ ...altEdit, alt: e.target.value })} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button onClick={() => setAltEdit(null)}>Cancel</Button>
              <Button variant="primary" onClick={saveAlt}>Save</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
});

export default BlogEditor;
