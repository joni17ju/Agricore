/**
 * Lesson Content Editor (Proposal Fig 25).
 *
 * Tiptap provides the document model; every control, menu and style here is
 * ours — our Icon set, tokens and button styles — so no default library styling
 * is used. Output is an HTML string that passes our sanitiser's allow-list.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import { NodeSelection } from '@tiptap/pm/state';
import Button from '../common/Button.jsx';
import { SelectInput, TextInput } from '../common/Form.jsx';
import Icon from '../common/Icon.jsx';
import Modal, { ConfirmDialog } from '../common/Modal.jsx';
import { API_BASE_URL } from '../../services/apiClient.js';
import { IMAGE_LAYOUTS, isSafeLinkUrl, parseVideoUrl } from '../../utils/richText.js';
import { useToast } from '../../context/ToastContext.jsx';
import { prepareLessonPaste } from '../../utils/lessonPaste.js';
import { CALLOUT_LABELS } from '../common/Callout.jsx';
import { SHOW_FIGURE_TOOLS } from '../../constants/editorFeatures.js';
import ColorMenu from './ColorMenu.jsx';
import HighlightMenu from './HighlightMenu.jsx';
import { activeTextStyle, readLastTextStyle, textStyleByKey } from '../../utils/textStyles.js';
import {
  AgriHighlight,
  AgriTextAlign,
  AgriTextColor,
  AgriTextStyle,
  CalloutNode,
  LegacySectionHints,
  LessonListStyle,
  LessonTextStyles,
  ListRoles,
  VideoEmbedNode,
} from './editorExtensions.jsx';
import { FormattingHelp, InsertDialogs, InsertMenu } from './LessonInsertTools.jsx';
import { LessonBlocks, TABLE_EXTENSIONS, editorHtml } from './editorBlocks.jsx';
import BlockToolbar from './BlockToolbar.jsx';
import { PictureNode, pictureAt } from './editorFigure.jsx';
import PictureToolbar from './PictureToolbar.jsx';
import { BuiltInFigures } from './editorBuiltIns.js';
import { VideoCardNode, countCards, removeCard } from './editorVideoCard.jsx';
import VideoCardForm from './VideoCardForm.jsx';
import { MAX_VIDEO_CARDS } from '../../utils/videoCards.js';
import { checkLessonVideo } from '../../services/lessonService.js';
import { lessonThemeAttributes } from '../../constants/lessonThemes.js';

const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024;
/** One shared empty list, so a missing builtIns prop never looks like a change. */
const NO_BUILT_INS = Object.freeze([]);
const TOO_MANY_CARDS = `A lesson can have up to ${MAX_VIDEO_CARDS} video cards. Remove one first.`;

const LAYOUT_LABELS = { inline: 'Inline (text wraps)', center: 'Centered block', full: 'Full width' };

function ToolButton({ icon, label, onClick, isActive = false, disabled = false, wide = false, buttonRef, children }) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className={`rte__tool ${wide ? 'rte__tool--wide' : ''} ${isActive ? 'is-active' : ''}`}
      title={label}
      aria-label={label}
      aria-pressed={isActive}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {icon && <Icon name={icon} size={16} />}
      {children}
    </button>
  );
}

/** How long the closing animation of full-screen mode runs (matches the CSS). */
const FULLSCREEN_CLOSE_MS = 160;

/**
 * `fullscreenContext` is what the full-screen header shows and does — the
 * lesson title, its "Module X, Lesson Y" label, the dirty/saving state the
 * workspace already tracks, and its Save handler. Nothing about saving lives
 * here; the header only surfaces the workspace's own.
 *
 * @param {{ title: string, meta: string, isDirty: boolean, isSaving: boolean, onSave?: () => void } | null} fullscreenContext
 * @param {(isFullscreen: boolean) => void} [onFullscreenChange]
 * @param {boolean} [allowFullscreen] false hides the Full screen button (the lesson page editor is already one clean page)
 */
/**
 * The text bubble is for selected words: not for a selected picture, video or
 * box. Defined once here: a new function on every render would make the bubble
 * update the editor, and the editor render again, without end.
 */
function showTextBubble({ editor, state, from, to }) {
  return from !== to
    && !(state.selection instanceof NodeSelection)
    && state.doc.textBetween(from, to).trim().length > 0
    && editor.isEditable
    && !editor.isDestroyed
    && editor.view.hasFocus();
}

export default function RichTextEditor({
  documentKey,
  initialHtml,
  onChange,
  onInsertMedia,
  mediaImages = [],
  fullscreenContext = null,
  allowFullscreen = true,
  onFullscreenChange,
  uploadPicture = null,
  builtIns = NO_BUILT_INS,
  onBuiltInMove = null,
  onBuiltInRemove = null,
  // Video cards live in the lesson text only (the Abstraction step).
  allowVideoCards = false,
  checkVideo = checkLessonVideo,
  // The lesson's look: the writing page uses its fonts, colours and boxes.
  theme = null,
  // The page reads the editor from here to add copied lesson content.
  editorHandle = null,
}) {
  const [linkDialog, setLinkDialog] = useState(null); // { url, text }
  const [imageDialog, setImageDialog] = useState(null); // { url, alt, layout, file }
  const [videoDialog, setVideoDialog] = useState(null); // { url }
  const [cardRemove, setCardRemove] = useState(null); // position of a card to remove
  const [spoken, setSpoken] = useState('');
  const [contextMenu, setContextMenu] = useState(null); // { x, y }
  const [insertDialog, setInsertDialog] = useState(null); // 'objectives' | 'terms' | 'figure'
  const [details, setDetails] = useState(null); // { pos, focus, caption, alt, credit, href, error }
  const [removePos, setRemovePos] = useState(null);
  const [builtInRemove, setBuiltInRemove] = useState(null);
  const fileInputRef = useRef(null);
  const surfaceRef = useRef(null);
  const toast = useToast();
  // Word refers to its pictures by a path on the author's computer, which no browser can read.
  const pasteNoticeRef = useRef(null);
  pasteNoticeRef.current = (count) =>
    toast.info(`${count} picture${count === 1 ? '' : 's'} could not be pasted because ${count === 1 ? 'it is' : 'they are'} saved on another computer. Add ${count === 1 ? 'it' : 'them'} with Insert, Picture.`);
  // Pictures from other websites are copied into the lesson; pasted picture files are uploaded.
  const pasteJobsRef = useRef(null);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          heading: { levels: [2, 3, 4] },
          link: { openOnClick: false, autolink: true, protocols: ['http', 'https', 'mailto'] },
        }),
        AgriTextAlign,
        AgriHighlight,
        AgriTextStyle,
        AgriTextColor,
        PictureNode,
        VideoEmbedNode,
        ...(allowVideoCards ? [VideoCardNode] : []),
        CalloutNode,
        BuiltInFigures,
        LessonListStyle,
        LessonTextStyles,
        LessonBlocks,
        ...TABLE_EXTENSIONS,
        LegacySectionHints,
        ListRoles,
      ],
      content: initialHtml || '<p></p>',
      /*
       * Re-render on every transaction, selection-only ones included. Tiptap 3
       * no longer does by default, and content edits only reached the toolbar
       * because onChange re-renders the page; moving the caret did not, so
       * the active states (bold, alignment, the colour bars) kept showing
       * wherever the caret had last been typed into.
       */
      shouldRerenderOnTransaction: true,
      editorProps: {
        // lesson-prose: the editor surface uses the shared lesson reading style.
        attributes: { class: 'rte__content rich-text lesson-prose', 'aria-label': 'Lesson content' },
        /*
         * Word's clipboard HTML: keep headings, lists, bold, italic, links and
         * loadable images; drop Word's styles, colours and list bullets typed
         * as text. Other sources paste as before.
         */
        transformPastedHTML: (html) => {
          const { html: clean, droppedImages, outside } = prepareLessonPaste(html, { apiBase: API_BASE_URL });
          if (droppedImages > 0) pasteNoticeRef.current?.(droppedImages);
          // The paste lands in this same event; copy outside pictures once it has.
          if (outside.length) setTimeout(() => pasteJobsRef.current?.copyOutside(outside), 0);
          return clean;
        },
        // Pasting a video link in the lesson text opens the Video card form with the link filled in.
        handlePaste: (view, event) => {
          const data = event.clipboardData;
          const files = [...(data?.files ?? [])].filter((file) => file.type.startsWith('image/'));
          if (files.length && !data.getData('text/html')) {
            event.preventDefault();
            pasteJobsRef.current?.pasteFiles(files);
            return true;
          }
          const text = data?.getData('text/plain')?.trim();
          if (!text) return false;
          if (!openCardRef.current || !parseVideoUrl(text) || /\s/.test(text)) return false;
          event.preventDefault();
          openCardRef.current(text);
          return true;
        },
      },
      onUpdate: ({ editor: instance }) => onChange(editorHtml(instance)),
    },
    [documentKey],
  );

  const editorRef = useRef(null);
  editorRef.current = editor;
  useEffect(() => {
    if (!editorHandle) return undefined;
    editorHandle.current = editor;
    return () => { if (editorHandle.current === editor) editorHandle.current = null; };
  }, [editor, editorHandle]);

  // Pictures: Enter or a double click opens the details, Delete asks first (see editorFigure.jsx).
  const openDetails = useCallback((pos, focus = 'caption') => {
    const instance = editorRef.current;
    const node = instance?.state.doc.nodeAt(pos);
    if (!node || node.type.name !== 'figure') return;
    setDetails({ pos, focus, caption: node.textContent, alt: node.attrs.alt ?? '', credit: node.attrs.credit ?? '', href: node.attrs.href ?? '', error: '' });
  }, []);
  useEffect(() => {
    if (!editor) return;
    editor.storage.picture = { openDetails, confirmRemove: setRemovePos };
  }, [editor, openDetails]);

  // Video cards: one form to add them, three at most.
  const openCardRef = useRef(null);
  openCardRef.current = allowVideoCards
    ? (url = '') => {
        if (countCards(editorRef.current.state.doc) >= MAX_VIDEO_CARDS) toast.error(TOO_MANY_CARDS);
        else setVideoDialog({ url });
      }
    : null;
  const openVideoCard = allowVideoCards ? () => openCardRef.current() : null;
  useEffect(() => {
    if (!editor?.storage.videoCard) return;
    Object.assign(editor.storage.videoCard, { checkVideo, confirmRemove: setCardRemove, say: setSpoken, tooMany: () => toast.error(TOO_MANY_CARDS) });
  }, [editor, checkVideo, toast]);

  // Built in figures (older video cards that are a file, not a link): shown where students see them, moved by their anchor.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const store = editor.storage.builtInFigures;
    if (store.items === builtIns && store.onMove === onBuiltInMove && store.removeSource === onBuiltInRemove) return;
    Object.assign(store, {
      removeSource: onBuiltInRemove,
      items: builtIns,
      onMove: onBuiltInMove,
      onRemove: onBuiltInRemove ? (assetId) => setBuiltInRemove(builtIns.find((item) => item.assetId === assetId) ?? null) : null,
    });
    editor.view.dispatch(editor.state.tr.setMeta('builtInFigures', true));
  }, [editor, builtIns, onBuiltInMove, onBuiltInRemove]);

  // Load a different lesson's content into the same editor instance.
  useEffect(() => {
    if (editor && !editor.isDestroyed && initialHtml !== undefined && editorHtml(editor) !== initialHtml) {
      editor.commands.setContent(initialHtml || '<p></p>', { emitUpdate: false });
    }
    // Only when switching documents — typing must not reset the caret.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentKey, editor]);

  const closeContextMenu = useCallback(() => setContextMenu(null), []);
  useEffect(() => {
    if (!contextMenu) return undefined;
    window.addEventListener('click', closeContextMenu);
    window.addEventListener('scroll', closeContextMenu, true);
    return () => {
      window.removeEventListener('click', closeContextMenu);
      window.removeEventListener('scroll', closeContextMenu, true);
    };
  }, [contextMenu, closeContextMenu]);

  /*
   * Full-screen (focus) mode.
   *
   * 'on' and 'closing' both render the fixed layer; 'closing' only exists so
   * the exit animation has a frame to play in. The editor element itself never
   * moves in the tree, which is what keeps its selection and history intact.
   */
  const [fullscreenPhase, setFullscreenPhase] = useState('off');
  const isFullscreen = fullscreenPhase !== 'off';
  const rootRef = useRef(null);
  const fullscreenButtonRef = useRef(null);
  const contextMenuRef = useRef(contextMenu);
  contextMenuRef.current = contextMenu;

  const enterFullscreen = useCallback(() => setFullscreenPhase('on'), []);
  const exitFullscreen = useCallback(() => {
    // No exit animation plays under reduced motion, so do not wait for one.
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setFullscreenPhase((phase) => (phase === 'on' ? (reduced ? 'off' : 'closing') : phase));
    if (reduced) requestAnimationFrame(() => fullscreenButtonRef.current?.focus());
  }, []);

  // Let the closing animation finish, then drop the layer and hand focus back
  // to the toggle, so a keyboard user lands where they left.
  useEffect(() => {
    if (fullscreenPhase !== 'closing') return undefined;
    const timeout = setTimeout(() => {
      setFullscreenPhase('off');
      fullscreenButtonRef.current?.focus();
    }, FULLSCREEN_CLOSE_MS);
    return () => clearTimeout(timeout);
  }, [fullscreenPhase]);

  useEffect(() => {
    onFullscreenChange?.(isFullscreen);
  }, [isFullscreen, onFullscreenChange]);

  useEffect(() => {
    if (!isFullscreen) return undefined;

    /*
     * Scroll lock on the page behind, restored to exactly what it was — also on
     * unmount, so navigating away mid-mode cannot leave the page stuck. The
     * dialogs set and restore the same property around their own lifetime, and
     * because they restore to the value they found, they hand "hidden" back.
     */
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Keep the caret where it was; the DOM did not move, but be explicit.
    const focusFrame = requestAnimationFrame(() => {
      if (!editorRef.current?.isDestroyed) editorRef.current?.commands.focus();
    });

    const onKeyDown = (event) => {
      if (event.defaultPrevented) return;
      // A dialog on top owns the keyboard: Escape closes it, Tab stays in it.
      if (document.querySelector('.modal-backdrop.is-open')) return;
      // So does an open colour menu: it lives in a portal outside this layer.
      if (document.querySelector('[data-rte-popover]')) return;

      if (event.key === 'Escape') {
        if (contextMenuRef.current) {
          setContextMenu(null);
          return;
        }
        event.preventDefault();
        exitFullscreen();
        return;
      }

      // Focus trap: Tab cycles through the layer's own controls and the text.
      if (event.key === 'Tab') {
        const root = rootRef.current;
        if (!root) return;
        const focusable = [...root.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])',
        )].filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (!root.contains(active)) {
          event.preventDefault();
          first.focus();
        } else if (event.shiftKey && active === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    /*
     * Capture phase: a keydown inside the ProseMirror view does not bubble
     * back out to the document, so a bubble listener would never hear Escape
     * pressed while writing — the one place it is pressed most.
     */
    document.addEventListener('keydown', onKeyDown, true);

    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = previousOverflow;
    };
  }, [isFullscreen, exitFullscreen]);

  if (!editor) return <div className="rte rte--loading">Loading editor…</div>;

  const openLinkDialog = () => {
    const previous = editor.getAttributes('link').href ?? '';
    const { from, to } = editor.state.selection;
    setLinkDialog({ url: previous, text: editor.state.doc.textBetween(from, to, ' ') });
  };

  const applyLink = () => {
    const { url, text } = linkDialog;
    if (allowVideoCards && parseVideoUrl(url)) {
      setLinkDialog(null);
      openCardRef.current(url);
      return;
    }
    if (!isSafeLinkUrl(url)) {
      setLinkDialog({ ...linkDialog, error: 'Enter a valid http(s) or mailto link.' });
      return;
    }
    const chain = editor.chain().focus();
    if (editor.state.selection.empty) chain.insertContent(`<a href="${url}">${text || url}</a>`);
    else chain.extendMarkRange('link').setLink({ href: url });
    chain.run();
    setLinkDialog(null);
  };

  /** A picture file: through the lesson picture upload (resized and compressed) when there is one, else kept inline. */
  const pictureSource = async (file) => {
    if (uploadPicture) {
      const saved = await uploadPicture(file);
      return `${API_BASE_URL}/lesson-pictures/${saved.pictureId}`;
    }
    if (file.size > MAX_IMAGE_BYTES) throw new Error('Images must be 1.5 MB or smaller. Use the Media tab for larger files.');
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('The file could not be read.'));
      reader.readAsDataURL(file);
    });
  };

  pasteJobsRef.current = {
    // A picture from another website: copy it into the lesson so it keeps showing.
    copyOutside: async (sources) => {
      let failed = 0;
      for (const src of sources) {
        let next = null;
        try {
          const response = await fetch(src, { mode: 'cors', credentials: 'omit' });
          const blob = response.ok ? await response.blob() : null;
          if (!blob?.type.startsWith('image/')) throw new Error('not a picture');
          next = await pictureSource(new File([blob], 'pasted-picture', { type: blob.type }));
        } catch {
          failed += 1;
        }
        const instance = editorRef.current;
        if (!next || !instance || instance.isDestroyed) continue;
        const { tr } = instance.state;
        instance.state.doc.descendants((node, pos) => {
          if (node.type.name === 'figure' && node.attrs.src === src) tr.setNodeMarkup(pos, undefined, { ...node.attrs, src: next });
        });
        if (tr.docChanged) instance.view.dispatch(tr);
      }
      if (failed) toast.info(`${failed} picture${failed === 1 ? '' : 's'} could not be copied from ${failed === 1 ? 'its' : 'their'} website. ${failed === 1 ? 'It still shows' : 'They still show'} from there; if one stops showing, add it again with Insert, Picture.`);
    },
    // A picture file or screenshot: upload it, then ask for its alt text.
    pasteFiles: async (files) => {
      for (const file of files) {
        try {
          const src = await pictureSource(file);
          const instance = editorRef.current;
          if (!instance || instance.isDestroyed) return;
          instance.chain().focus().insertPicture({ src, alt: '', layout: 'center' }).run();
          const { selection } = instance.state;
          openDetails(selection.from, 'alt');
        } catch (err) {
          toast.error(err.message || 'The picture could not be pasted.');
        }
      }
    },
  };

  const applyImage = async () => {
    const { url, alt, layout, file, replacePos } = imageDialog;
    const replacing = Number.isInteger(replacePos);
    if (!file && !url) {
      setImageDialog({ ...imageDialog, error: 'Choose a file or paste an image URL.' });
      return;
    }
    if (!alt.trim()) {
      setImageDialog({ ...imageDialog, error: 'Describe the picture in a few words (alt text). Screen readers read it aloud.' });
      return;
    }
    let src = url;
    if (file) {
      setImageDialog({ ...imageDialog, busy: true, error: '' });
      src = await pictureSource(file).catch((error) => {
        setImageDialog({ ...imageDialog, busy: false, error: error?.message || 'The picture could not be uploaded. Try again.' });
        return null;
      });
      if (!src) return;
    }
    if (replacing) {
      const node = editor.state.doc.nodeAt(replacePos);
      if (node?.type.name === 'figure') {
        editor.chain().focus().command(({ tr }) => { tr.setNodeMarkup(replacePos, undefined, { ...node.attrs, src, alt: alt.trim() }); return true; }).setNodeSelection(replacePos).run();
      }
    } else {
      editor.chain().focus().insertPicture({ src, alt: alt.trim(), layout: layout || 'center' }).run();
    }
    setImageDialog(null);
  };

  /** Save the details of a picture: caption, alt text (required), photo credit and link. */
  const applyDetails = () => {
    const { pos, caption, alt, credit, href } = details;
    const node = editor.state.doc.nodeAt(pos);
    if (!node || node.type.name !== 'figure') { setDetails(null); return; }
    if (!alt.trim()) { setDetails({ ...details, error: 'Alt text is required: describe the picture in a few words.' }); return; }
    if (href.trim() && !isSafeLinkUrl(href.trim())) { setDetails({ ...details, error: 'Enter a link that starts with https://' }); return; }
    editor.chain().focus().command(({ tr, state }) => {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, alt: alt.trim(), credit: credit.trim(), href: href.trim() });
      if (caption !== node.textContent) {
        const text = caption.trim();
        tr.replaceWith(pos + 1, pos + 1 + node.content.size, text ? state.schema.text(text) : []);
      }
      return true;
    }).setNodeSelection(pos).run();
    setDetails(null);
  };

  const removePicture = () => {
    const pos = removePos;
    setRemovePos(null);
    const node = editor.state.doc.nodeAt(pos);
    if (node?.type.name === 'figure') editor.chain().focus().command(({ tr }) => { tr.delete(pos, pos + node.nodeSize); return true; }).run();
  };

  const addCard = (card) => {
    setVideoDialog(null);
    editor.chain().focus().insertVideoCard(card).run();
  };

  const fullscreenLabel = fullscreenContext?.title
    ? `Editing ${fullscreenContext.title} in full screen`
    : 'Lesson editor in full screen';

  return (
    <div
      ref={rootRef}
      className={`rte ${isFullscreen ? 'rte--fullscreen' : ''} ${fullscreenPhase === 'closing' ? 'is-closing' : ''}`}
      {...(isFullscreen ? { role: 'dialog', 'aria-modal': 'true', 'aria-label': fullscreenLabel } : {})}
    >
      {/* Full-screen header: what is being edited, whether it is saved, and the way out. */}
      {isFullscreen && (
        <header className="rte__fsbar">
          <div className="rte__fsbar-text">
            <strong>{fullscreenContext?.title ?? 'Lesson content'}</strong>
            {fullscreenContext?.meta && <small>{fullscreenContext.meta}</small>}
          </div>
          {fullscreenContext && (
            <span className={`rte__fsbar-status ${fullscreenContext.isDirty ? 'is-dirty' : ''}`} aria-live="polite">
              {fullscreenContext.isDirty ? '● Unsaved changes' : 'All changes saved'}
            </span>
          )}
          <div className="rte__fsbar-actions">
            {fullscreenContext?.onSave && (
              <Button
                size="sm"
                icon="save"
                onClick={fullscreenContext.onSave}
                disabled={!fullscreenContext.isDirty}
                isLoading={fullscreenContext.isSaving}
              >
                Save Lesson
              </Button>
            )}
            <Button size="sm" variant="secondary" icon="collapse" onClick={exitFullscreen}>
              Exit full screen
            </Button>
          </div>
        </header>
      )}

      {/* Toolbar and contextbar stick together, so neither can cover the other. */}
      <div className="rte__chrome">
        <div className="rte__toolbar" role="toolbar" aria-label="Formatting">
          <ToolButton icon="undo" label="Undo" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()} />
          <ToolButton icon="redo" label="Redo" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()} />
          <span className="rte__divider" />

          <ToolButton icon="bold" label="Bold (Key term in a paragraph)" isActive={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} />
          <ToolButton icon="italic" label="Italic" isActive={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} />
          <ToolButton icon="underline" label="Underline" isActive={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()} />
          <ToolButton icon="minus" label="Strikethrough" isActive={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()} />
          <span className="rte__divider" />

          <ToolButton icon="heading" label="Heading (numbered section)" isActive={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} />
          <ToolButton icon="heading" label="Subheading (numbered subsection)" isActive={editor.isActive('heading', { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
            <small>3</small>
          </ToolButton>
          <ToolButton icon="file" label="Paragraph" isActive={editor.isActive('paragraph')} onClick={() => editor.chain().focus().setParagraph().run()} />
          <ToolButton icon="quote" label={`Quote (shown as ${CALLOUT_LABELS.tip})`} isActive={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()} />
          <span className="rte__divider" />

          <ToolButton icon="list" label="Bulleted list" isActive={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()} />
          <ToolButton icon="list-ordered" label="Numbered list" isActive={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()} />
          <span className="rte__divider" />

          <ToolButton icon="align-left" label="Align left" isActive={editor.isActive({ textAlign: 'left' })} onClick={() => editor.chain().focus().setTextAlign('left').run()} />
          <ToolButton icon="align-center" label="Align center" isActive={editor.isActive({ textAlign: 'center' })} onClick={() => editor.chain().focus().setTextAlign('center').run()} />
          <ToolButton icon="align-right" label="Align right" isActive={editor.isActive({ textAlign: 'right' })} onClick={() => editor.chain().focus().setTextAlign('right').run()} />
          <span className="rte__divider" />

          {/*
            Word-style split buttons. Each applies through a focus() chain, which
            puts the caret and selection back — and with nothing selected,
            setMark stores the colour for the next text typed.
          */}
          <HighlightMenu editor={editor} />
          <ColorMenu
            kind="text"
            activeColor={editor.getAttributes('textStyle').color}
            onApply={(color) => editor.chain().focus().setColor(color).run()}
            onClear={() => editor.chain().focus().unsetColor().run()}
          />
          <span className="rte__divider" />

          <ToolButton icon="link" label="Insert link" isActive={editor.isActive('link')} onClick={openLinkDialog} />
          <ToolButton icon="image" label="Insert image" onClick={() => setImageDialog({ url: '', alt: '', layout: 'center', file: null })} />
          {openVideoCard && <ToolButton icon="video" label="Video card" onClick={openVideoCard} />}
          <span className="rte__divider" />

          <InsertMenu editor={editor} onOpenDialog={setInsertDialog} onPicture={() => setImageDialog({ url: '', alt: '', layout: 'center', file: null })} onVideo={openVideoCard} />
          <ToolButton icon="sprout" label={`${CALLOUT_LABELS.tip} box`} isActive={editor.isActive('callout', { variant: 'tip' })} onClick={() => editor.chain().focus().toggleCallout('tip').run()} />
          <ToolButton icon="info" label={`${CALLOUT_LABELS.info} box`} isActive={editor.isActive('callout', { variant: 'info' })} onClick={() => editor.chain().focus().toggleCallout('info').run()} />
          <ToolButton icon="alert" label={`${CALLOUT_LABELS.warning} box`} isActive={editor.isActive('callout', { variant: 'warning' })} onClick={() => editor.chain().focus().toggleCallout('warning').run()} />
          <ToolButton icon="divider" label="Divider" onClick={() => editor.chain().focus().setHorizontalRule().run()} />
          <ToolButton icon="eraser" label="Clear formatting" onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()} />

          {/* The Media button opens the figure tools, hidden while SHOW_FIGURE_TOOLS is false. */}
          {onInsertMedia && SHOW_FIGURE_TOOLS && (
            <>
              <span className="rte__divider" />
              <ToolButton icon="folder" label="Media library" wide onClick={onInsertMedia}>
                Media
              </ToolButton>
            </>
          )}

          {/* Always the last control, pinned right, so it never moves between modes. */}
          {allowFullscreen && <span className="rte__toolbar-end">
            <ToolButton
              icon={isFullscreen ? 'collapse' : 'expand'}
              label={isFullscreen ? 'Exit full screen' : 'Full screen'}
              isActive={isFullscreen}
              buttonRef={fullscreenButtonRef}
              onClick={isFullscreen ? exitFullscreen : enterFullscreen}
            />
          </span>}
        </div>

      </div>

      <FormattingHelp />

      <div
        ref={surfaceRef}
        className="rte__surface"
        {...(theme ? lessonThemeAttributes(theme) : {})}
        onContextMenu={(event) => {
          event.preventDefault();
          setContextMenu({ x: event.clientX, y: event.clientY });
        }}
      >
        <EditorContent editor={editor} />
        {/* Right after the text, so Tab from a selected block reaches its tools. */}
        <BlockToolbar editor={editor} surfaceRef={surfaceRef} hidden={Boolean(pictureAt(editor.state))} />
        <p className="visually-hidden rte__said" role="status">{spoken}</p>
        <PictureToolbar
          editor={editor}
          surfaceRef={surfaceRef}
          onReplace={(pos) => setImageDialog({ url: '', alt: editor.state.doc.nodeAt(pos)?.attrs.alt ?? '', layout: 'center', file: null, replacePos: pos })}
          onDetails={openDetails}
          onRemove={setRemovePos}
        />
      </div>

      {editor && (
        <BubbleMenu
          editor={editor}
          className="rte__bubble"
          shouldShow={showTextBubble}
        >
          <ToolButton icon="bold" label="Bold (Key term in a paragraph)" isActive={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} />
          <ToolButton icon="italic" label="Italic" isActive={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} />
          <ToolButton icon="underline" label="Underline" isActive={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()} />
          <ToolButton icon="highlight" label={`Highlight: ${textStyleByKey(readLastTextStyle()).name}`} isActive={Boolean(activeTextStyle(editor)) && activeTextStyle(editor) !== 'key-term'} onClick={() => editor.chain().focus().setLessonTextStyle(readLastTextStyle()).run()} />
          <ToolButton icon="link" label="Add link" isActive={editor.isActive('link')} onClick={openLinkDialog} />
        </BubbleMenu>
      )}

      {contextMenu && (
        <div className="rte__menu" style={{ left: contextMenu.x, top: contextMenu.y }} role="menu">
          <button type="button" role="menuitem" onClick={() => { openLinkDialog(); closeContextMenu(); }}>
            <Icon name="link" size={15} /> Add link
          </button>
          <button type="button" role="menuitem" onClick={() => { setImageDialog({ url: '', alt: '', layout: 'center', file: null }); closeContextMenu(); }}>
            <Icon name="image" size={15} /> Insert image
          </button>
          {openVideoCard && (
            <button type="button" role="menuitem" onClick={() => { openVideoCard(); closeContextMenu(); }}>
              <Icon name="video" size={15} /> Video card
            </button>
          )}
          <span className="rte__menu-divider" />
          <button type="button" role="menuitem" onClick={() => { editor.chain().focus().toggleCallout('info').run(); closeContextMenu(); }}>
            <Icon name="info" size={15} /> {CALLOUT_LABELS.info} box
          </button>
          <button type="button" role="menuitem" onClick={() => { editor.chain().focus().setHorizontalRule().run(); closeContextMenu(); }}>
            <Icon name="divider" size={15} /> Divider
          </button>
          <span className="rte__menu-divider" />
          <button type="button" role="menuitem" onClick={() => { editor.chain().focus().unsetAllMarks().run(); closeContextMenu(); }}>
            <Icon name="eraser" size={15} /> Clear formatting
          </button>
        </div>
      )}

      {/* ── Dialogs ── */}
      <Modal
        isOpen={Boolean(linkDialog)}
        onClose={() => setLinkDialog(null)}
        title="Insert link"
        description={allowVideoCards ? 'A YouTube or Vimeo link becomes a video card.' : undefined}
        size="sm"
        footer={
          <>
            {editor.isActive('link') && (
              <Button variant="ghost" icon="trash" onClick={() => { editor.chain().focus().unsetLink().run(); setLinkDialog(null); }}>Remove</Button>
            )}
            <Button variant="secondary" onClick={() => setLinkDialog(null)}>Cancel</Button>
            <Button icon="link" onClick={applyLink}>Insert</Button>
          </>
        }
      >
        {linkDialog && (
          <div className="stack">
            {linkDialog.error && <div className="form-error"><Icon name="alert" size={16} /> {linkDialog.error}</div>}
            <TextInput label="URL" value={linkDialog.url} onChange={(e) => setLinkDialog({ ...linkDialog, url: e.target.value })} placeholder="https://…" autoFocus />
            {editor.state.selection.empty && (
              <TextInput label="Link text" value={linkDialog.text} onChange={(e) => setLinkDialog({ ...linkDialog, text: e.target.value })} placeholder="Text to show" />
            )}
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(imageDialog)}
        onClose={() => setImageDialog(null)}
        title={Number.isInteger(imageDialog?.replacePos) ? 'Replace picture' : 'Insert image'}
        description={uploadPicture ? 'Upload a photo (it is made smaller for phones) or paste an image link.' : 'Upload a file (max 1.5 MB) or paste an image URL.'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setImageDialog(null)}>Cancel</Button>
            <Button icon="image" onClick={applyImage} isLoading={imageDialog?.busy}>{Number.isInteger(imageDialog?.replacePos) ? 'Replace' : 'Insert'}</Button>
          </>
        }
      >
        {imageDialog && (
          <div className="stack">
            {imageDialog.error && <div className="form-error"><Icon name="alert" size={16} /> {imageDialog.error}</div>}
            <label className={`dropzone ${imageDialog.file ? 'has-file' : ''}`}>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="visually-hidden"
                onChange={(event) => setImageDialog({ ...imageDialog, file: event.target.files[0] ?? null, error: '' })}
              />
              {imageDialog.file ? (
                <div className="dropzone__preview">
                  <img src={URL.createObjectURL(imageDialog.file)} alt="Preview" />
                  <span className="text-sm text-muted">{imageDialog.file.name} · click to change</span>
                </div>
              ) : (
                <>
                  <span className="dropzone__icon"><Icon name="upload" size={26} /></span>
                  <strong>Choose an image</strong>
                  <span className="text-sm text-muted">PNG, JPG or WebP up to 1.5 MB</span>
                </>
              )}
            </label>
            <TextInput label="…or image URL" value={imageDialog.url} onChange={(e) => setImageDialog({ ...imageDialog, url: e.target.value, file: null })} placeholder="https://…" />
            <div className="form-grid">
              <TextInput label="Alt text (required)" value={imageDialog.alt} onChange={(e) => setImageDialog({ ...imageDialog, alt: e.target.value })} placeholder="Describe the picture in a few words" />
              {!Number.isInteger(imageDialog.replacePos) && <SelectInput
                label="Layout"
                value={imageDialog.layout}
                onChange={(e) => setImageDialog({ ...imageDialog, layout: e.target.value })}
                options={IMAGE_LAYOUTS.map((layout) => ({ value: layout, label: LAYOUT_LABELS[layout] }))}
              />}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(details)}
        onClose={() => setDetails(null)}
        title="Picture details"
        description="Students read the caption under the picture. Alt text is read aloud by screen readers."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDetails(null)}>Cancel</Button>
            <Button icon="check" onClick={applyDetails}>Save</Button>
          </>
        }
      >
        {details && (
          <div className="stack">
            {details.error && <div className="form-error" role="alert"><Icon name="alert" size={16} /> {details.error}</div>}
            <TextInput label="Caption (optional)" value={details.caption} autoFocus={details.focus === 'caption'} onChange={(e) => setDetails({ ...details, caption: e.target.value })} placeholder="What the picture shows" />
            <TextInput label="Alt text (required)" value={details.alt} autoFocus={details.focus === 'alt'} onChange={(e) => setDetails({ ...details, alt: e.target.value })} placeholder="Describe the picture in a few words" />
            <TextInput label="Photo credit (optional)" value={details.credit} autoFocus={details.focus === 'credit'} onChange={(e) => setDetails({ ...details, credit: e.target.value })} placeholder="Photo: name, licence" maxLength={200} />
            <TextInput label="Link (optional)" value={details.href} autoFocus={details.focus === 'href'} onChange={(e) => setDetails({ ...details, href: e.target.value })} placeholder="https://" />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={removePos !== null}
        title="Remove this picture?"
        message="The picture and its caption leave the lesson. Undo brings them back."
        confirmLabel="Remove"
        onConfirm={removePicture}
        onClose={() => setRemovePos(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(builtInRemove)}
        title="Remove the video card?"
        message={`“${builtInRemove?.title || 'Watch and learn'}” leaves this lesson.`}
        confirmLabel="Remove"
        onConfirm={() => { const item = builtInRemove; setBuiltInRemove(null); onBuiltInRemove?.(item.assetId); }}
        onClose={() => setBuiltInRemove(null)}
      />

      <ConfirmDialog
        isOpen={cardRemove !== null}
        title="Remove the video card?"
        message="Students will no longer see this video in the lesson. Undo brings it back."
        confirmLabel="Remove"
        onConfirm={() => { const pos = cardRemove; setCardRemove(null); removeCard(editor, pos); }}
        onClose={() => setCardRemove(null)}
      />

      <Modal
        isOpen={Boolean(videoDialog)}
        onClose={() => setVideoDialog(null)}
        title="Add a video card"
        description="The video plays inside the lesson, at the place of the cursor. You can move it later."
        size="sm"
      >
        {videoDialog && <VideoCardForm card={videoDialog} checkVideo={checkVideo} onSave={addCard} onCancel={() => setVideoDialog(null)} saveLabel="Add" />}
      </Modal>

      <InsertDialogs editor={editor} kind={insertDialog} onClose={() => setInsertDialog(null)} mediaImages={mediaImages} />
    </div>
  );
}
