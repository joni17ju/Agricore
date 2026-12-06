import { useState } from 'react';
import Icon from './Icon.jsx';
import { generateSectionPassword } from '../../utils/sectionPasswordGenerator.js';

/**
 * "Generate" for a section password (never for a student's box).
 *
 *   const gen = useSectionPasswordGenerator({ open, sectionName, password, onGenerate: (pw) => fill both fields });
 *   <TextInput type="password" revealed={gen.revealed} onRevealedChange={gen.setRevealed} action={gen.button} ... />
 *   <TextInput type="password" revealed={gen.revealed} onRevealedChange={gen.setRevealed} ... />   (confirm)
 *   {gen.notice}
 *
 * Generate fills the password and the confirm field and shows both. While
 * the field still holds that password, a note says to save it now, with a
 * Copy button. Screen readers hear "Password generated", never the password.
 * The password is never logged, stored or put in a URL.
 */
export function useSectionPasswordGenerator({ open = true, sectionName = '', password = '', onGenerate }) {
  const [revealed, setRevealed] = useState(false);
  const [generated, setGenerated] = useState('');
  const [said, setSaid] = useState('');
  const [copied, setCopied] = useState('');
  // A dialog that opens again starts hidden and clean (state adjusted during render).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    setRevealed(false);
    setGenerated('');
    setSaid('');
    setCopied('');
  }

  const generate = () => {
    const next = generateSectionPassword(sectionName);
    onGenerate(next);
    setGenerated(next);
    setRevealed(true);
    setCopied('');
    // Cleared first, so a second press is announced again.
    setSaid('');
    window.setTimeout(() => setSaid('Password generated'), 30);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopied('Copied.');
    } catch {
      setCopied('Copy did not work. Select the password and copy it.');
    }
  };

  const button = (
    <button type="button" className="input-generate" onClick={generate} aria-label="Generate a password" title="Generate a password">
      <Icon name="sparkles" size={18} />
      <span className="input-generate__text" aria-hidden="true">Generate</span>
    </button>
  );

  const showNote = Boolean(generated) && password === generated;
  const notice = (
    <>
      <span className="visually-hidden" role="status" aria-live="polite">{said}</span>
      {showNote && (
        <div className="password-generated" data-generated-note>
          <p><Icon name="info" size={14} /> Save it now. You will not see it again later.</p>
          <button type="button" className="password-generated__copy" onClick={copy}>
            <Icon name="copy" size={16} /> Copy
          </button>
          {copied && <span className="password-generated__copied" role="status">{copied}</span>}
        </div>
      )}
    </>
  );

  return { revealed, setRevealed, button, notice };
}
