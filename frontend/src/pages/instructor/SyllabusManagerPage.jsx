import { useCallback, useEffect, useMemo, useState } from 'react';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import { ErrorState, LoadingState, StatusPill } from '../../components/common/Display.jsx';
import { SelectInput, TextArea, TextInput } from '../../components/common/Form.jsx';
import Tabs from '../../components/common/Tabs.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { assignSyllabusToTerm, createSyllabusVersion, downloadSyllabusPdf, formatSyllabusVersion, getSyllabusVersion, listSyllabusVersions, mappingInSharedOrder, publishSyllabusVersion, reviewSyllabusVersion, updateSyllabusVersion, uploadSyllabusPdf } from '../../services/syllabusService.js';
import { listTerms } from '../../services/termService.js';
import '../../components/common/syllabus.css';

const idOf = (value) => String(value?._id ?? value);
const sections = [
  { value: 'overview', label: 'Overview' },
  { value: 'history', label: 'Version History' },
  { value: 'assignments', label: 'Batch Assignments' },
];

async function fetchManagerData() {
  const [versionRows, termRows] = await Promise.all([listSyllabusVersions(), listTerms()]);
  return { versionRows, termRows };
}

function VersionStatus({ status }) {
  const label = { current: 'Published', draft: 'Draft', archived: 'Archived' }[status];
  return <StatusPill tone={status === 'current' ? 'green' : status === 'draft' ? 'blue' : 'neutral'}>{label}</StatusPill>;
}

function MissionCoverage({ coverage, modules }) {
  const count = coverage?.excludedMissionLevels ?? 0;
  if (!count) return null;
  return (
    <section className="form-warning" role="note">
      <strong>Mission coverage review: {count} {count === 1 ? 'level belongs' : 'levels belong'} to lessons excluded from this syllabus.</strong>
      {coverage.affectedModules.map((row) => (
        <p className="text-sm" key={idOf(row.moduleId)}>
          {modules.find((module) => idOf(module) === idOf(row.moduleId))?.title ?? 'Module'}: {row.lessons.map((lesson) => `${lesson.title} (${lesson.missionLevels} levels)`).join(', ')}
        </p>
      ))}
      <p className="text-sm">These levels remain in the module Mission. They unlock after mapped lessons are completed and must still be passed.</p>
    </section>
  );
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function moveItem(items, index, offset) {
  const next = [...items];
  const [item] = next.splice(index, 1);
  next.splice(index + offset, 0, item);
  return next;
}

function OrderButtons({ index, length, label, onMove }) {
  return <span className="syllabus-order__actions">
    <Button size="sm" variant="secondary" aria-label={`Move ${label} up`} disabled={index === 0} onClick={() => onMove(-1)}>Up</Button>
    <Button size="sm" variant="secondary" aria-label={`Move ${label} down`} disabled={index === length - 1} onClick={() => onMove(1)}>Down</Button>
  </span>;
}

export default function SyllabusManager({ initialSection, initialVersionId, structure, onVersionChange, onSelectVersion, onDraftCreated }) {
  const toast = useToast();
  const [section, setSection] = useState(initialSection === 'new' ? 'overview' : initialSection);
  const [creating, setCreating] = useState(initialSection === 'new');
  const [copyFrom, setCopyFrom] = useState('');
  const [review, setReview] = useState(null);
  const [versions, setVersions] = useState(null);
  const [terms, setTerms] = useState([]);
  const modules = structure.map((entry) => entry.module);
  const lessonsByModule = Object.fromEntries(structure.map((entry) => [
    idOf(entry.module), entry.lessons.map((row) => row.lesson).filter((lesson) => lesson.isPublished !== false),
  ]));
  const [selectedId, setSelectedId] = useState(initialVersionId ?? '');
  const [detail, setDetail] = useState(null);
  const [mapping, setMapping] = useState([]);
  const [mappingOrder, setMappingOrder] = useState('shared');
  const [title, setTitle] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [assignmentReason, setAssignmentReason] = useState('');
  const [coverageAcknowledged, setCoverageAcknowledged] = useState(false);
  const [coverageReason, setCoverageReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const applyData = useCallback(({ versionRows, termRows }) => {
    setVersions(versionRows);
    setTerms(termRows);
    setSelectedId((previous) => previous || versionRows.find((version) => version.status === 'draft')?._id || versionRows[0]?._id || '');
  }, []);

  const applyDetail = useCallback((version) => {
    setDetail(version);
    setTitle(version.title);
    const rows = (version.mapping ?? []).map((row) => ({ moduleId: idOf(row.moduleId), lessonIds: row.lessonIds.map(idOf) }));
    const order = version.mappingOrder ?? 'shared';
    setMappingOrder(order);
    setMapping(!version.mappingOrder || (version.status === 'draft' && order === 'shared') ? mappingInSharedOrder(rows, structure) : rows);
    setReview(null);
  }, [structure]);

  const load = useCallback(async ({ showLoading = false } = {}) => {
    if (showLoading) setLoading(true);
    try {
      applyData(await fetchManagerData());
      setError('');
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [applyData]);

  useEffect(() => {
    let active = true;
    fetchManagerData()
      .then((data) => {
        if (!active) return;
        applyData(data);
        setError('');
        setLoading(false);
      })
      .catch((loadError) => {
        if (!active) return;
        setError(loadError.message);
        setLoading(false);
      });
    return () => { active = false; };
  }, [applyData]);

  useEffect(() => {
    let active = true;
    if (!selectedId) return () => { active = false; };
    getSyllabusVersion(selectedId)
      .then((version) => {
        if (!active) return;
        applyDetail(version);
      })
      .catch((loadError) => { if (active) toast.error(loadError.message); });
    return () => { active = false; };
  }, [selectedId, toast, applyDetail]);

  const selectedDetail = detail && String(detail._id) === String(selectedId) ? detail : null;
  const isDraft = selectedDetail?.status === 'draft';
  const activeMapping = useMemo(() => new Map(mapping.map((row) => [row.moduleId, row.lessonIds])), [mapping]);
  const published = versions?.find((version) => version.status === 'current');
  const assignmentVersionId = section === 'assignments' ? published?._id : undefined;
  const assignment = useAsync(() => assignmentVersionId ? getSyllabusVersion(assignmentVersionId) : null, [assignmentVersionId]);
  const assignmentDetail = assignmentVersionId && assignment.data?._id === assignmentVersionId ? assignment.data : null;
  const needsAcknowledgment = (assignmentDetail?.missionCoverage?.excludedMissionLevels ?? 0) > 0;

  if (loading && !versions) return <LoadingState label="Loading syllabus versions…" />;
  if (error && !versions) return <ErrorState error={error} onRetry={() => load({ showLoading: true })} />;

  const create = async (event) => {
    event.preventDefault();
    if (busy || newTitle.trim().length < 3) return;
    setBusy(true);
    try {
      const made = await createSyllabusVersion({ title: newTitle.trim(), ...(copyFrom ? { copyFromVersionId: copyFrom } : {}) });
      toast.success(`Draft ${formatSyllabusVersion(made.versionNumber)} created.`);
      onVersionChange(made);
      onDraftCreated();
    } catch (saveError) {
      toast.error(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleModule = (moduleId, enabled) => {
    setReview(null);
    setMapping((current) => {
      const without = current.filter((row) => row.moduleId !== moduleId);
      if (!enabled) return without;
      const lessonIds = (lessonsByModule[moduleId] ?? []).map((lesson) => idOf(lesson));
      const next = lessonIds.length ? [...without, { moduleId, lessonIds }] : without;
      return mappingOrder === 'shared' ? mappingInSharedOrder(next, structure) : next;
    });
  };

  const toggleLesson = (moduleId, lessonId, enabled) => {
    setReview(null);
    setMapping((current) => {
      const next = current.map((row) => {
        if (row.moduleId !== moduleId) return row;
        const lessonIds = enabled ? [...new Set([...row.lessonIds, lessonId])] : row.lessonIds.filter((id) => id !== lessonId);
        return { ...row, lessonIds };
      }).filter((row) => row.lessonIds.length);
      return mappingOrder === 'shared' ? mappingInSharedOrder(next, structure) : next;
    });
  };

  const save = async () => {
    if (!selectedDetail || !isDraft || busy) return;
    setBusy(true);
    try {
      const saved = await updateSyllabusVersion(selectedDetail._id, { title, mapping, mappingOrder });
      toast.success('Draft syllabus saved.');
      onVersionChange(saved);
      await load();
      applyDetail(await getSyllabusVersion(saved._id));
    } catch (saveError) {
      toast.error(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  const upload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !selectedDetail || !isDraft || busy) return;
    if (file.type !== 'application/pdf' || file.size > 25 * 1024 * 1024) {
      toast.error('Choose a PDF file no larger than 25 MB.');
      return;
    }
    setReview(null);
    setBusy(true);
    try {
      const updated = await uploadSyllabusPdf(selectedDetail._id, file);
      toast.success('Official syllabus PDF uploaded.');
      setDetail((current) => idOf(current) === idOf(updated)
        ? { ...current, hasPdf: updated.hasPdf, pdfOriginalName: updated.pdfOriginalName, pdfSize: updated.pdfSize }
        : current);
      await load();
    } catch (uploadError) {
      toast.error(uploadError.message);
    } finally {
      setBusy(false);
    }
  };

  const reviewDraft = async () => {
    if (!selectedDetail || !isDraft || busy) return;
    setBusy(true);
    try {
      setReview(await reviewSyllabusVersion(selectedDetail._id, { title, mapping }));
    } catch (reviewError) {
      toast.error(reviewError.message);
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    if (!selectedDetail || !isDraft || !review || busy) return;
    setBusy(true);
    try {
      const published = await publishSyllabusVersion(selectedDetail._id, { title, mapping, mappingOrder });
      toast.success('Syllabus version published. Published versions cannot be edited.');
      onVersionChange(published);
      await load();
      applyDetail(await getSyllabusVersion(published._id));
      setSelectedId(published._id);
      setCoverageAcknowledged(false);
      setCoverageReason('');
    } catch (publishError) {
      toast.error(publishError.message);
    } finally {
      setBusy(false);
    }
  };

  const assign = async (term) => {
    if (assignmentDetail?.status !== 'current' || busy) return;
    setBusy(true);
    try {
      await assignSyllabusToTerm(term._id, {
        syllabusVersionId: assignmentDetail._id,
        reason: assignmentReason,
        missionCoverageAcknowledged: coverageAcknowledged,
        missionCoverageReason: coverageReason,
      });
      toast.success(`Syllabus version assigned to ${term.name}.`);
      setAssignmentReason('');
      setCoverageAcknowledged(false);
      setCoverageReason('');
      await load();
    } catch (assignError) {
      toast.error(assignError.message);
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    try {
      saveBlob(await downloadSyllabusPdf(selectedDetail._id), `AgriCore-Syllabus-${formatSyllabusVersion(selectedDetail.versionNumber)}.pdf`);
    } catch (downloadError) {
      toast.error(downloadError.message);
    }
  };

  return (
    <div className="syllabus-manager">
      <Tabs tabs={sections} value={section} onChange={setSection} label="Syllabus management sections" />
      {error && <p className="form-error" role="alert">{error}</p>}
      {section === 'overview' && creating && <Card title="New Version" icon="plus">
        <form className="syllabus-assignment" onSubmit={create}>
          <TextInput label="Draft title" value={newTitle} onChange={(event) => setNewTitle(event.target.value)} maxLength={120} required />
          <SelectInput label="Start with" value={copyFrom} onChange={(event) => setCopyFrom(event.target.value)}
            options={[
              { value: '', label: 'Start from scratch' },
              ...versions.map((version) => ({ value: version._id, label: `Copy ${formatSyllabusVersion(version.versionNumber)} · ${version.title}` })),
            ]} />
          {copyFrom && <p className="text-sm text-muted">The copy includes the curriculum mapping and order. Upload the official PDF for this new version.</p>}
          <Button type="submit" icon="plus" isLoading={busy} disabled={newTitle.trim().length < 3}>Create draft</Button>
        </form>
      </Card>}
      {section === 'overview' && !creating && !selectedId && <p className="text-muted">Use New Version in Manage Modules to create a syllabus draft.</p>}
      {section === 'history' && <Card title="Version History" icon="clock">
        {!versions?.length ? <p className="text-muted">No syllabus versions yet.</p> : (
          <ul className="terms-list">
            {versions.map((version) => (
              <li className="terms-list__item" key={version._id}>
                <div className="terms-list__main">
                  <strong>{formatSyllabusVersion(version.versionNumber)} · {version.title}</strong>{' '}
                  <VersionStatus status={version.status} />
                  <p className="text-muted text-sm">{version.hasPdf ? `${version.pdfOriginalName} · ${(version.pdfSize / 1024 / 1024).toFixed(1)} MB` : 'No official PDF uploaded'} · {version.mapping.length} mapped module{version.mapping.length === 1 ? '' : 's'}</p>
                  {version.assignedBatches?.length > 0 && <p className="text-muted text-sm">Assigned to: {version.assignedBatches.map((batch) => batch.name).join(', ')}</p>}
                </div>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => {
                  setSelectedId(version._id);
                  onSelectVersion(version._id);
                  setCreating(false);
                  setReview(null);
                  setSection('overview');
                }}>
                  {version.status === 'draft' ? 'Edit draft' : 'View version'}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>}
      {section === 'overview' && !creating && selectedDetail && (
          <Card title={`${formatSyllabusVersion(selectedDetail.versionNumber)} · ${selectedDetail.title}`} icon="book" actions={<VersionStatus status={selectedDetail.status} />}>
            <TextInput label="Version title" value={title} onChange={(event) => { setTitle(event.target.value); setReview(null); }} disabled={!isDraft || busy} maxLength={120} />
            <p className="text-sm text-muted">{selectedDetail.status === 'draft' ? 'This version remains private until published.' : 'Published versions are immutable. Create another draft to make changes.'}</p>
            <h3>Official syllabus PDF</h3>
            {selectedDetail.hasPdf && <p className="text-sm text-muted">PDF stored privately. Only instructors with Course access and students assigned this version can read it.</p>}
            {isDraft ? <input type="file" accept="application/pdf,.pdf" onChange={upload} disabled={busy} aria-label="Upload official syllabus PDF" /> : selectedDetail.hasPdf && <Button variant="secondary" icon="download" onClick={download}>Download PDF</Button>}
            <h3>Course content mapping</h3>
            {isDraft && <p className="text-sm text-muted">Choose at least one published lesson for each mapped module.</p>}
            <div className="syllabus-mapping">
              {(isDraft ? modules : mapping.map(({ moduleId }) =>
                modules.find((module) => idOf(module) === moduleId) ?? { _id: moduleId, title: 'Unavailable module' },
              )).map((module) => {
                const moduleId = idOf(module);
                const selectedLessons = activeMapping.get(moduleId) ?? [];
                const lessons = lessonsByModule[moduleId] ?? [];
                const shownLessons = isDraft ? lessons : selectedLessons.map((lessonId) =>
                  lessons.find((lesson) => idOf(lesson) === lessonId) ?? { _id: lessonId, title: 'Unavailable lesson' },
                );
                return (
                  <fieldset key={moduleId} className="syllabus-mapping__module">
                    <legend>
                      <label>
                        <input type="checkbox" checked={selectedLessons.length > 0} disabled={!isDraft || busy || !lessons.length} onChange={(event) => toggleModule(moduleId, event.target.checked)} />
                        {' '}{module.moduleNumber == null ? module.title : `Module ${module.moduleNumber}: ${module.title}`}
                      </label>
                    </legend>
                    {shownLessons.map((lesson) => {
                      const lessonId = idOf(lesson);
                      return (
                        <label className="syllabus-mapping__lesson" key={lessonId}>
                          <input type="checkbox" checked={selectedLessons.includes(lessonId)} disabled={!isDraft || busy || !selectedLessons.length} onChange={(event) => toggleLesson(moduleId, lessonId, event.target.checked)} />
                          {lesson.lessonNumber == null ? lesson.title : `Topic ${lesson.lessonNumber}: ${lesson.title}`}
                        </label>
                      );
                    })}
                    {!shownLessons.length && <p className="text-sm text-muted">No published lessons in this module.</p>}
                  </fieldset>
                );
              })}
            </div>
            {isDraft && mapping.length > 0 && (
              <fieldset className="syllabus-order" disabled={busy}>
                <legend>Curriculum order</legend>
                <p className="text-sm text-muted">This order is saved with the syllabus. Student progression and Mission unlocks follow the shared course sequence.</p>
                <ol>
                  {mapping.map((row, moduleIndex) => {
                    const module = modules.find((item) => idOf(item) === row.moduleId);
                    const name = module?.title ?? 'Unavailable module';
                    const lessons = lessonsByModule[row.moduleId] ?? [];
                    return <li key={row.moduleId}>
                      <div className="syllabus-order__row">
                        <strong>{name}</strong>
                        <OrderButtons index={moduleIndex} length={mapping.length} label={name}
                          onMove={(offset) => { setReview(null); setMappingOrder('custom'); setMapping((current) => moveItem(current, moduleIndex, offset)); }} />
                        {!module && <Button size="sm" variant="ghost" onClick={() => toggleModule(row.moduleId, false)}>Remove module</Button>}
                      </div>
                      <ol>
                        {row.lessonIds.map((lessonId, lessonIndex) => {
                          const lesson = lessons.find((item) => idOf(item) === lessonId);
                          const lessonName = lesson?.title ?? 'Unavailable lesson';
                          return <li key={lessonId}>
                            <div className="syllabus-order__row">
                              <span>{lessonName}</span>
                              <OrderButtons index={lessonIndex} length={row.lessonIds.length} label={lessonName}
                                onMove={(offset) => {
                                  setReview(null);
                                  setMappingOrder('custom');
                                  setMapping((current) => current.map((item) => item.moduleId === row.moduleId
                                    ? { ...item, lessonIds: moveItem(item.lessonIds, lessonIndex, offset) }
                                    : item));
                                }} />
                              {!lesson && <Button size="sm" variant="ghost" onClick={() => toggleLesson(row.moduleId, lessonId, false)}>Remove lesson</Button>}
                            </div>
                          </li>;
                        })}
                      </ol>
                    </li>;
                  })}
                </ol>
              </fieldset>
            )}
            {!isDraft && <MissionCoverage coverage={selectedDetail.missionCoverage} modules={modules} />}
            {review && <section className="syllabus-assignment" aria-label="Publication review">
              <p><strong>{review.title}</strong> · {mapping.length} mapped modules · {mapping.reduce((count, row) => count + row.lessonIds.length, 0)} lessons</p>
              <MissionCoverage coverage={review.missionCoverage} modules={modules} />
              <p className="text-sm text-muted">Publishing locks this curriculum mapping. Existing batch assignments stay in place.</p>
              <Button icon="check" isLoading={busy} onClick={publish}>Publish version</Button>
            </section>}
            {isDraft && (
              <div className="terms-list__actions">
                <Button variant="secondary" icon="save" onClick={save} isLoading={busy}>Save draft</Button>
                <Button icon="check" onClick={reviewDraft} isLoading={busy} disabled={!selectedDetail.hasPdf || mapping.length === 0}>Review &amp; Publish</Button>
              </div>
            )}
          </Card>
      )}
      {section === 'assignments' && (
        <Card title="Batch Assignments" icon="layers">
          {!published && <p className="text-muted">Publish a syllabus before assigning it to a batch.</p>}
          {published && !assignmentDetail && (
            assignment.error
              ? <ErrorState error={assignment.error} onRetry={assignment.reload} />
              : <LoadingState label="Loading assignment requirements…" />
          )}
          {assignmentDetail && (
            <div className="syllabus-assignment">
              <p>Latest published syllabus <strong>{formatSyllabusVersion(assignmentDetail.versionNumber)} · {assignmentDetail.title}</strong></p>
              <p className="text-sm text-muted">Each batch keeps its assigned syllabus until you change it here.</p>
              <TextInput label="Assignment note (optional)" value={assignmentReason} onChange={(event) => setAssignmentReason(event.target.value)} maxLength={500} />
              <MissionCoverage coverage={assignmentDetail.missionCoverage} modules={modules} />
              {needsAcknowledgment && <>
                <label className="syllabus-acknowledgement">
                  <input type="checkbox" checked={coverageAcknowledged} onChange={(event) => setCoverageAcknowledged(event.target.checked)} />
                  I reviewed the excluded Mission levels and understand they remain part of the batch’s module Missions.
                </label>
                <TextArea label="Why are these excluded levels still appropriate?" value={coverageReason} onChange={(event) => setCoverageReason(event.target.value)} maxLength={500} />
              </>}
            </div>
          )}
          {terms.length ? <ul className="terms-list">
            {terms.map((term) => {
              const alreadyAssigned = published && term.syllabus?._id === published._id;
              return (
                <li className="terms-list__item" key={term._id}>
                  <div className="terms-list__main">
                    <strong>{term.name}</strong>{' '}
                    <StatusPill tone={term.endedAt ? 'neutral' : term.isCurrent ? 'green' : 'blue'}>
                      {term.endedAt ? 'Ended' : term.isCurrent ? 'Current batch' : 'Not started'}
                    </StatusPill>
                    <p className="text-sm text-muted">{term.syllabus ? `Assigned ${formatSyllabusVersion(term.syllabus.versionNumber)} · ${term.syllabus.title}` : 'No syllabus assigned'}</p>
                  </div>
                  {published && !term.endedAt && !alreadyAssigned && (
                    <Button size="sm" variant="secondary"
                      disabled={!assignmentDetail || (needsAcknowledgment && (!coverageAcknowledged || coverageReason.trim().length < 10))}
                      isLoading={busy} onClick={() => assign(term)}>
                      Assign {formatSyllabusVersion(published.versionNumber)}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul> : <p className="text-muted">No batches yet.</p>}
        </Card>
      )}
    </div>
  );
}
