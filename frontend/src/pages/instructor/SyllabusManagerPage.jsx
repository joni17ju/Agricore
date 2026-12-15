import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import { ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import { TextArea, TextInput } from '../../components/common/Form.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { listLessons } from '../../services/lessonService.js';
import { listModules } from '../../services/moduleService.js';
import { assignSyllabusToTerm, createSyllabusVersion, downloadSyllabusPdf, getSyllabusVersion, listSyllabusVersions, publishSyllabusVersion, updateSyllabusVersion, uploadSyllabusPdf } from '../../services/syllabusService.js';
import { listTerms } from '../../services/termService.js';
import { canEditCourseContent } from '../../utils/contentPermission.js';
import '../../components/common/syllabus.css';

const idOf = (value) => String(value?._id ?? value);

async function fetchManagerData() {
  const [versionRows, termRows, moduleRows] = await Promise.all([listSyllabusVersions(), listTerms(), listModules()]);
  const lessonRows = await Promise.all(moduleRows.map(async (module) => [idOf(module), (await listLessons(module._id)).filter((lesson) => lesson.isPublished !== false)]));
  return { versionRows, termRows, moduleRows, lessonRows };
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function SyllabusManagerPage() {
  useDocumentTitle('Syllabus versions');
  const { user, isReady } = useAuth();
  const toast = useToast();
  const canEdit = canEditCourseContent(user);
  const [versions, setVersions] = useState(null);
  const [terms, setTerms] = useState([]);
  const [modules, setModules] = useState([]);
  const [lessonsByModule, setLessonsByModule] = useState({});
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState(null);
  const [mapping, setMapping] = useState([]);
  const [title, setTitle] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [assignmentReason, setAssignmentReason] = useState('');
  const [coverageAcknowledged, setCoverageAcknowledged] = useState(false);
  const [coverageReason, setCoverageReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const applyData = useCallback(({ versionRows, termRows, moduleRows, lessonRows }) => {
    setVersions(versionRows);
    setTerms(termRows);
    setModules(moduleRows);
    setLessonsByModule(Object.fromEntries(lessonRows));
    setSelectedId((previous) => previous || versionRows.find((version) => version.status === 'draft')?._id || versionRows[0]?._id || '');
  }, []);

  const applyDetail = useCallback((version) => {
    setDetail(version);
    setTitle(version.title);
    setMapping((version.mapping ?? []).map((row) => ({ moduleId: idOf(row.moduleId), lessonIds: row.lessonIds.map(idOf) })));
    setCoverageAcknowledged(false);
    setCoverageReason('');
  }, []);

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
    if (!canEdit) return undefined;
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
  }, [canEdit, applyData]);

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
  const coverageCount = selectedDetail?.missionCoverage?.excludedMissionLevels ?? 0;

  if (!isReady && !user) return <LoadingState label="Loading syllabus versions…" />;
  if (!canEdit) return <Navigate to="/instructor" replace />;
  if (loading && !versions) return <LoadingState label="Loading syllabus versions…" />;
  if (error && !versions) return <ErrorState error={error} onRetry={() => load({ showLoading: true })} />;

  const create = async (event) => {
    event.preventDefault();
    if (busy || newTitle.trim().length < 3) return;
    setBusy(true);
    try {
      const made = await createSyllabusVersion(newTitle.trim());
      toast.success(`Draft version ${made.versionNumber} created.`);
      setNewTitle('');
      await load();
      setSelectedId(made._id);
    } catch (saveError) {
      toast.error(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleModule = (moduleId, enabled) => {
    setMapping((current) => {
      const without = current.filter((row) => row.moduleId !== moduleId);
      if (!enabled) return without;
      const lessonIds = (lessonsByModule[moduleId] ?? []).map((lesson) => idOf(lesson));
      return lessonIds.length ? [...without, { moduleId, lessonIds }] : without;
    });
  };

  const toggleLesson = (moduleId, lessonId, enabled) => {
    setMapping((current) => current.map((row) => {
      if (row.moduleId !== moduleId) return row;
      const lessonIds = enabled ? [...new Set([...row.lessonIds, lessonId])] : row.lessonIds.filter((id) => id !== lessonId);
      return { ...row, lessonIds };
    }).filter((row) => row.lessonIds.length));
  };

  const save = async () => {
    if (!selectedDetail || !isDraft || busy) return;
    setBusy(true);
    try {
      const saved = await updateSyllabusVersion(selectedDetail._id, { title, mapping });
      toast.success('Draft syllabus saved.');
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

  const publish = async () => {
    if (!selectedDetail || !isDraft || busy) return;
    setBusy(true);
    try {
      const published = await publishSyllabusVersion(selectedDetail._id, { title, mapping });
      toast.success('Syllabus version published. Published versions cannot be edited.');
      await load();
      applyDetail(await getSyllabusVersion(published._id));
      setSelectedId(published._id);
    } catch (publishError) {
      toast.error(publishError.message);
    } finally {
      setBusy(false);
    }
  };

  const assign = async (term) => {
    if (!selectedDetail || selectedDetail.status !== 'current' || busy) return;
    setBusy(true);
    try {
      await assignSyllabusToTerm(term._id, {
        syllabusVersionId: selectedDetail._id,
        reason: assignmentReason,
        missionCoverageAcknowledged: coverageAcknowledged,
        missionCoverageReason: coverageReason,
      });
      toast.success(`Syllabus version assigned to ${term.name}.`);
      setAssignmentReason('');
      await load();
    } catch (assignError) {
      toast.error(assignError.message);
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    try {
      saveBlob(await downloadSyllabusPdf(selectedDetail._id), `AgriCore-Syllabus-v${selectedDetail.versionNumber}.pdf`);
    } catch (downloadError) {
      toast.error(downloadError.message);
    }
  };

  return (
    <div className="page">
      <PageHeader title="Syllabus versions" subtitle="Publish immutable syllabus versions, map them to shared course content, and assign a version to each batch." />
      <Card title="Create a draft version" icon="plus">
        <form className="terms-start" onSubmit={create}>
          <TextInput label="Version title" value={newTitle} onChange={(event) => setNewTitle(event.target.value)} maxLength={120} placeholder="Official syllabus 2027" required />
          <Button type="submit" icon="plus" isLoading={busy} disabled={newTitle.trim().length < 3}>Create draft</Button>
        </form>
      </Card>
      {error && <p className="form-error" role="alert">{error}</p>}
      <Card title="Version history" icon="file">
        {!versions?.length ? <p className="text-muted">No syllabus versions yet.</p> : (
          <ul className="terms-list">
            {versions.map((version) => (
              <li className="terms-list__item" key={version._id}>
                <div className="terms-list__main">
                  <strong>Version {version.versionNumber}: {version.title}</strong>{' '}
                  <StatusPill tone={version.status === 'current' ? 'green' : version.status === 'draft' ? 'blue' : 'neutral'}>{version.status}</StatusPill>
                  <p className="text-muted text-sm">{version.hasPdf ? `${version.pdfOriginalName} · ${(version.pdfSize / 1024 / 1024).toFixed(1)} MB` : 'No official PDF uploaded'} · {version.mapping.length} mapped module{version.mapping.length === 1 ? '' : 's'}</p>
                  {version.assignedBatches?.length > 0 && <p className="text-muted text-sm">Assigned to: {version.assignedBatches.map((batch) => batch.name).join(', ')}</p>}
                </div>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => setSelectedId(version._id)}>{selectedId === version._id ? 'Selected' : 'Manage'}</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {selectedDetail && (
        <>
          <Card title={`Version ${selectedDetail.versionNumber}: ${selectedDetail.title}`} icon="book">
            <TextInput label="Version title" value={title} onChange={(event) => setTitle(event.target.value)} disabled={!isDraft} maxLength={120} />
            <p className="text-sm text-muted">{selectedDetail.status === 'draft' ? 'This version remains private until published.' : 'Published versions are immutable. Create another draft to make changes.'}</p>
            <h3>Official syllabus PDF</h3>
            {selectedDetail.hasPdf && <p className="text-sm text-muted">PDF stored privately. Only instructors with Course access and students assigned this version can read it.</p>}
            {isDraft ? <input type="file" accept="application/pdf,.pdf" onChange={upload} disabled={busy} aria-label="Upload official syllabus PDF" /> : selectedDetail.hasPdf && <Button variant="secondary" icon="download" onClick={download}>Download PDF</Button>}
            <h3>Course content mapping</h3>
            <p className="text-sm text-muted">Choose at least one published lesson for each mapped module. Syllabus versions retain IDs; the course content itself remains shared.</p>
            <div className="syllabus-mapping">
              {modules.map((module) => {
                const moduleId = idOf(module);
                const selectedLessons = activeMapping.get(moduleId) ?? [];
                const lessons = lessonsByModule[moduleId] ?? [];
                return (
                  <fieldset key={moduleId} className="syllabus-mapping__module">
                    <legend>
                      <label>
                        <input type="checkbox" checked={selectedLessons.length > 0} disabled={!isDraft || !lessons.length} onChange={(event) => toggleModule(moduleId, event.target.checked)} />
                        {' '}Module {module.moduleNumber}: {module.title}
                      </label>
                    </legend>
                    {lessons.map((lesson) => {
                      const lessonId = idOf(lesson);
                      return (
                        <label className="syllabus-mapping__lesson" key={lessonId}>
                          <input type="checkbox" checked={selectedLessons.includes(lessonId)} disabled={!isDraft || !selectedLessons.length} onChange={(event) => toggleLesson(moduleId, lessonId, event.target.checked)} />
                          {`Topic ${lesson.lessonNumber}: ${lesson.title}`}
                        </label>
                      );
                    })}
                    {!lessons.length && <p className="text-sm text-muted">No published lessons in this module.</p>}
                  </fieldset>
                );
              })}
            </div>
            {coverageCount > 0 && (
              <section className="form-warning" role="note">
                <strong>Mission coverage review: {coverageCount} level{coverageCount === 1 ? '' : 's'} belong to lessons excluded from this syllabus.</strong>
                {selectedDetail.missionCoverage.affectedModules.map((row) => (
                  <p className="text-sm" key={idOf(row.moduleId)}>
                    Module {modules.find((module) => idOf(module) === idOf(row.moduleId))?.moduleNumber ?? ''}: {row.lessons.map((lesson) => `${lesson.title} (${lesson.missionLevels} levels)`).join(', ')}
                  </p>
                ))}
                <p className="text-sm">These levels remain in the module Mission. They unlock after mapped lessons are completed and must still be passed.</p>
              </section>
            )}
            {isDraft && (
              <div className="terms-list__actions">
                <Button variant="secondary" icon="save" onClick={save} isLoading={busy}>Save draft</Button>
                <Button icon="check" onClick={publish} isLoading={busy} disabled={!selectedDetail.hasPdf || mapping.length === 0}>Publish version</Button>
              </div>
            )}
          </Card>
          {selectedDetail.status === 'current' && (
            <Card title="Assign current version to a batch" icon="layers">
              <TextInput label="Assignment note (optional)" value={assignmentReason} onChange={(event) => setAssignmentReason(event.target.value)} maxLength={500} />
              {coverageCount > 0 && (
                <>
                  <label className="syllabus-acknowledgement">
                    <input type="checkbox" checked={coverageAcknowledged} onChange={(event) => setCoverageAcknowledged(event.target.checked)} />
                    I reviewed the excluded Mission levels and understand they remain part of the batch’s module Missions.
                  </label>
                  <TextArea label="Why are these excluded levels still appropriate?" value={coverageReason} onChange={(event) => setCoverageReason(event.target.value)} maxLength={500} hint="Required when excluded Mission levels are present." />
                </>
              )}
              {terms.filter((term) => !term.endedAt).map((term) => (
                <div className="terms-list__item" key={term._id}>
                  <span><strong>{term.name}</strong> {term.isCurrent ? <StatusPill tone="green">Current batch</StatusPill> : <StatusPill tone="blue">Not started</StatusPill>}</span>
                  <span className="text-sm text-muted">{term.syllabus?.versionNumber ? `Assigned: v${term.syllabus.versionNumber}` : 'No syllabus assigned'}</span>
                  <Button size="sm" variant="secondary" disabled={term.syllabus?._id === selectedDetail._id || (coverageCount > 0 && (!coverageAcknowledged || coverageReason.trim().length < 10))} isLoading={busy} onClick={() => assign(term)}>
                    {term.syllabus?._id === selectedDetail._id ? 'Assigned' : 'Assign version'}
                  </Button>
                </div>
              ))}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
