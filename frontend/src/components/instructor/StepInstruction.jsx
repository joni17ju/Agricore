import { useEffect, useState } from 'react';
import { TextArea } from '../common/Form.jsx';
import { INSTRUCTION_LENGTH, instructionHtml, readInstruction } from '../../utils/stepInstruction.js';

/**
 * "Short instruction for students (optional)": the small plain box of the
 * Activity, Analysis and Application steps. The lesson text itself is written in
 * the Abstraction step. An older text that is longer stays whole; it can only
 * get shorter.
 */
export default function StepInstruction({ value, onChange }) {
  const [text, setText] = useState(() => readInstruction(value).text);
  // A change from outside (saved, discarded or another version): show that text.
  useEffect(() => {
    setText((current) => (instructionHtml(current) === instructionHtml(readInstruction(value).text) ? current : readInstruction(value).text));
  }, [value]);
  const [limit] = useState(() => Math.max(INSTRUCTION_LENGTH, text.length));

  return (
    <div className="step-instruction">
      <TextArea
        label="Short instruction for students (optional)"
        hint={`${text.length} of ${limit} characters`}
        rows={3}
        maxLength={limit}
        value={text}
        placeholder="Example: Look at each picture, then answer."
        onChange={(event) => { setText(event.target.value); onChange(instructionHtml(event.target.value)); }}
      />
    </div>
  );
}

/**
 * The instruction box, or the full editor for an older text that plain text would
 * damage (a list, a picture, bold words). Decided once, when the step opens.
 */
export function StepText({ value, onChange, children }) {
  const [isPlain] = useState(() => readInstruction(value).isPlain);
  return isPlain ? <StepInstruction value={value} onChange={onChange} /> : children;
}
