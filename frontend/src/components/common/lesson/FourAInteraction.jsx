import { useState } from 'react';
import Button from '../Button.jsx';
import { SelectInput, TextArea, TextInput } from '../Form.jsx';
import './four-a.css';

const TYPES = [
  { value: 'choice', label: 'Choose one' },
  { value: 'multi-select', label: 'Choose all that apply' },
  { value: 'scenario', label: 'Scenario decision' },
  { value: 'reflection', label: 'Written reflection' },
];

function optionId() {
  return globalThis.crypto?.randomUUID?.() ?? `choice-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function FourAInteractionEditor({ stageKey, value = {}, onChange }) {
  const interaction = { type: 'choice', options: [], ...value };
  const update = (patch) => onChange({ ...interaction, ...patch });
  const updateOption = (index, patch) => update({
    options: interaction.options.map((option, at) => at === index ? { ...option, ...patch } : option),
  });
  const addOption = () => update({ options: [...interaction.options, { id: optionId(), text: '' }] });
  const removeOption = (index) => {
    const removed = interaction.options[index];
    update({
      options: interaction.options.filter((_, at) => at !== index),
      correctOptionId: interaction.correctOptionId === removed?.id ? '' : interaction.correctOptionId,
      correctOptionIds: (interaction.correctOptionIds ?? []).filter((id) => id !== removed?.id),
    });
  };
  const selectedIds = new Set(interaction.correctOptionIds ?? []);

  return (
    <section className="four-a-interaction-editor" aria-labelledby={`${stageKey}-interaction-title`}>
      <div className="four-a-interaction-editor__header">
        <div>
          <h3 id={`${stageKey}-interaction-title`}>Learner interaction</h3>
          <p>Give students a short action or reflection for this stage. Answers are formative and do not award XP.</p>
        </div>
      </div>
      <SelectInput
        label="Interaction format"
        value={interaction.type}
        options={TYPES}
        onChange={(event) => update({ type: event.target.value })}
      />
      <TextArea
        label="Prompt"
        required
        rows={2}
        maxLength={1000}
        value={interaction.prompt ?? ''}
        onChange={(event) => update({ prompt: event.target.value })}
        placeholder="What should the learner notice, explain, check, or decide?"
      />

      {interaction.type === 'reflection' ? (
        <TextArea
          label="Reflection guidance shown after the learner responds"
          required
          rows={3}
          maxLength={2000}
          value={interaction.reflectionGuidance ?? ''}
          onChange={(event) => update({ reflectionGuidance: event.target.value })}
          placeholder="Offer a hint or points to consider. The learner's response is not submitted or saved."
        />
      ) : (
        <>
          <div className="four-a-choice-list">
            {interaction.options.map((option, index) => (
              <div className="four-a-choice-list__row" key={option.id || index}>
                <TextInput
                  label={`Choice ${index + 1}`}
                  maxLength={500}
                  value={option.text ?? ''}
                  onChange={(event) => updateOption(index, { text: event.target.value })}
                />
                <label className="four-a-choice-list__answer">
                  <input
                    type={interaction.type === 'multi-select' ? 'checkbox' : 'radio'}
                    name={`${stageKey}-answer`}
                    checked={interaction.type === 'multi-select' ? selectedIds.has(option.id) : interaction.correctOptionId === option.id}
                    onChange={() => interaction.type === 'multi-select'
                      ? update({ correctOptionIds: selectedIds.has(option.id)
                        ? [...selectedIds].filter((id) => id !== option.id)
                        : [...selectedIds, option.id] })
                      : update({ correctOptionId: option.id })}
                  />
                  Correct
                </label>
                <Button variant="ghost" size="sm" icon="trash" aria-label={`Remove choice ${index + 1}`} onClick={() => removeOption(index)}>Remove</Button>
              </div>
            ))}
          </div>
          <Button variant="secondary" size="sm" icon="plus" onClick={addOption} disabled={interaction.options.length >= 8}>Add choice</Button>
          <div className="four-a-feedback-grid">
            <TextArea
              label="Correct-answer feedback"
              required
              rows={2}
              maxLength={2000}
              value={interaction.feedbackCorrect ?? ''}
              onChange={(event) => update({ feedbackCorrect: event.target.value })}
            />
            <TextArea
              label="Retry feedback"
              required
              rows={2}
              maxLength={2000}
              value={interaction.feedbackIncorrect ?? ''}
              onChange={(event) => update({ feedbackIncorrect: event.target.value })}
            />
          </div>
        </>
      )}
    </section>
  );
}

export default function FourAInteraction({ stageKey, value, onAnswer }) {
  const [selected, setSelected] = useState([]);
  const [reflection, setReflection] = useState('');
  const [guidanceShown, setGuidanceShown] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [isCorrect, setIsCorrect] = useState(null);
  const [isChecking, setIsChecking] = useState(false);
  const interaction = value ?? {};
  const options = interaction.options ?? [];
  const isMulti = interaction.type === 'multi-select';

  const submit = async () => {
    if (interaction.type === 'reflection') {
      setGuidanceShown(true);
      return;
    }
    if (!selected.length || !onAnswer) return;
    setIsChecking(true);
    try {
      const result = await onAnswer(stageKey, isMulti ? { optionIds: selected } : { optionId: selected[0] });
      setFeedback(result.feedback ?? '');
      setIsCorrect(Boolean(result.isCorrect));
    } catch (error) {
      setFeedback(error.message || 'This check could not be completed. Try again.');
      setIsCorrect(false);
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <section className="four-a-interaction" aria-label="Stage activity">
      <h3 className="four-a-interaction__title">{interaction.type === 'reflection' ? 'Pause and reflect' : 'Try this'}</h3>
      <p>{interaction.prompt}</p>
      {interaction.type === 'reflection' ? (
        <>
          <TextArea label="Your reflection" rows={3} value={reflection} onChange={(event) => setReflection(event.target.value)} />
          <Button variant="secondary" onClick={submit} disabled={!reflection.trim()}>Show reflection guidance</Button>
          {guidanceShown && <p className="four-a-interaction__feedback">{interaction.reflectionGuidance}</p>}
        </>
      ) : (
        <>
          <fieldset className="four-a-interaction__choices">
            <legend className="visually-hidden">{interaction.prompt}</legend>
            {options.map((option) => (
              <label className="four-a-interaction__choice" key={option.id}>
                <input
                  type={isMulti ? 'checkbox' : 'radio'}
                  name={`four-a-${stageKey}`}
                  checked={selected.includes(option.id)}
                  onChange={() => setSelected((previous) => isMulti
                    ? previous.includes(option.id) ? previous.filter((id) => id !== option.id) : [...previous, option.id]
                    : [option.id])}
                />
                <span>{option.text}</span>
              </label>
            ))}
          </fieldset>
          <Button onClick={submit} isLoading={isChecking} disabled={!selected.length || !onAnswer}>Check response</Button>
          {feedback && <p className={`four-a-interaction__feedback${isCorrect ? ' is-correct' : ' is-retry'}`} role="status">{feedback}</p>}
        </>
      )}
    </section>
  );
}

/**
 * The question cards of one 4 A's step (lessons in the card format). The
 * instructor can fix wording, choices, the correct choice and the
 * explanation; the source anchor is shown so each card can be checked
 * against the lesson. Saved with the draft, published as a new version.
 */
const GAME_KINDS = Object.freeze({ match: 'match the pairs', sort: 'sort into groups', spot: 'spot it on the photo', order: 'put in order' });

export function FourAQuestionsEditor({ stageKey, questions = [], missionLevelNumber = null, onChange }) {
  const update = (index, patch) => onChange(questions.map((question, at) => (at === index ? { ...question, ...patch } : question)));
  const updateOption = (index, optionIndex, text) => update(index, {
    options: questions[index].options.map((option, at) => (at === optionIndex ? { ...option, text } : option)),
  });
  if (stageKey === 'abstraction') {
    return <p className="four-a-interaction-editor text-muted">Abstraction has no questions. Students finish it by reading to the end.</p>;
  }
  return (
    <section className="four-a-interaction-editor" aria-labelledby={`${stageKey}-questions-title`}>
      <div className="four-a-interaction-editor__header">
        <div>
          <h3 id={`${stageKey}-questions-title`}>Question cards ({questions.length})</h3>
          <p>Students see one card at a time. Keep each answer supported by the lesson text.</p>
          {stageKey === 'application' && (
            <p>{missionLevelNumber ? `The "Play the mission" button opens level ${missionLevelNumber} of this module.` : 'No matching mission level: students see only the scenario questions.'}</p>
          )}
        </div>
      </div>
      {questions.map((question, index) => (
        <fieldset className="four-a-question-editor" key={question.id || index}>
          <legend>Card {index + 1}{question.sourceAnchor ? `: from "${question.sourceAnchor}"` : ''}</legend>
          <TextInput label="Heading (what to do)" maxLength={200} value={question.heading ?? ''} onChange={(event) => update(index, { heading: event.target.value })} />
          <TextArea label="Question" rows={2} maxLength={1000} value={question.prompt ?? ''} onChange={(event) => update(index, { prompt: event.target.value })} />
          {GAME_KINDS[question.kind] && (
            <p className="text-muted">This is a {GAME_KINDS[question.kind]} card. You can change its heading, question and explanation here; its cards and answer are kept as they are.</p>
          )}
          {question.picture?.assetId && <p className="text-muted">Shows the lesson picture "{question.picture.assetId}" above the question.</p>}
          <div className="four-a-choice-list">
            {(question.options ?? []).map((option, optionIndex) => (
              <div className="four-a-choice-list__row" key={option.id || optionIndex}>
                <TextInput label={`Choice ${optionIndex + 1}`} maxLength={500} value={option.text ?? ''} onChange={(event) => updateOption(index, optionIndex, event.target.value)} />
                <label className="four-a-choice-list__answer">
                  <input type="radio" name={`${stageKey}-${question.id}-answer`} checked={question.correctOptionId === option.id} onChange={() => update(index, { correctOptionId: option.id })} />
                  Correct
                </label>
              </div>
            ))}
          </div>
          <TextArea label="Explanation shown after an answer" rows={2} maxLength={2000} value={question.explanation ?? ''} onChange={(event) => update(index, { explanation: event.target.value })} />
        </fieldset>
      ))}
    </section>
  );
}
