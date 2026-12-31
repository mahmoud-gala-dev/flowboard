import React, { useEffect, useState } from 'react';
import { Icon, cls, Modal, EmptyState } from '../shared/ui';
import { downloadJSON } from '../shared/store';
import {
  listSnapshots, addSnapshot, getSnapshot, deleteSnapshot, clearSnapshots, MAX_SNAPSHOTS,
  gistTest, gistPush, gistPull, pickWinner, getToken, setToken, stripSecrets, docStats,
} from '../shared/backup';
import { totalAttachmentBytes, formatBytes, storageEstimate, gcFiles } from '../shared/files';

const L = (lang, ar, en) => (lang === 'ar' ? ar : en);
const when = (iso, lang) => {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) { return iso; }
};

export default function BackupPanel({ open, onClose, doc, replace, update, t, lang, toasts }) {
  const [snaps, setSnaps] = useState([]);
  const [busy, setBusy] = useState('');
  const [token, setTok] = useState('');
  const [gistId, setGistId] = useState('');
  const [status, setStatus] = useState('');
  const [usage, setUsage] = useState({ usage: 0, quota: 0 });
  const [restoreId, setRestoreId] = useState(null);

  const sync = (doc && doc.settings && doc.settings.sync) || {};
  const autoExport = (doc && doc.settings && doc.settings.autoExport) || { enabled: false, days: 7 };

  const refresh = async () => {
    setSnaps(await listSnapshots());
    setUsage(await storageEstimate());
  };

  useEffect(() => {
    if (!open) return;
    setTok(getToken());
    setGistId(sync.gistId || '');
    setStatus('');
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const patchSettings = (patch) => update(d => { d.settings = { ...(d.settings || {}), ...patch }; });

  const backupNow = async () => {
    setBusy('snap');
    const rec = await addSnapshot(doc, 'manual');
    setBusy('');
    await refresh();
    toasts.push(rec ? L(lang, 'اتعملت نسخة احتياطية', 'Backup saved') : L(lang, 'مفيش تغيير جديد — النسخة الأخيرة محدّثة', 'Nothing changed — latest backup is current'));
  };

  const restore = async (id) => {
    const row = await getSnapshot(id);
    if (!row || !row.doc) { toasts.push(L(lang, 'النسخة مش موجودة', 'Snapshot missing')); return; }
    await addSnapshot(doc, 'pre-restore');
    replace(JSON.parse(JSON.stringify(row.doc)));
    setRestoreId(null);
    await refresh();
    toasts.push(L(lang, 'اترجع البورد من النسخة', 'Restored from backup'));
  };

  const exportNow = () => {
    downloadJSON(stripSecrets(doc), 'flowboard-backup-' + new Date().toISOString().slice(0, 10) + '.json');
    patchSettings({ autoExport: { ...autoExport, lastAt: new Date().toISOString() } });
    toasts.push(L(lang, 'اتصدّر ملف JSON', 'JSON exported'));
  };

  const saveToken = () => {
    setToken(token.trim());
    setStatus(token.trim() ? L(lang, 'التوكن اتحفظ على الجهاز بس (مش في الملفات ولا المزامنة)', 'Token saved on this device only (never in exports or sync)') : L(lang, 'التوكن اتشال', 'Token cleared'));
  };

  const doTest = async () => {
    setBusy('test'); setStatus('');
    try {
      const me = await gistTest(token.trim() || getToken());
      setStatus(L(lang, 'الاتصال شغال ✓ ' + me.login, 'Connected ✓ ' + me.login));
      patchSettings({ sync: { ...sync, login: me.login } });
    } catch (e) {
      setStatus(L(lang, 'فشل الاتصال: ', 'Connection failed: ') + (e.message || e));
    }
    setBusy('');
  };

  const doPush = async () => {
    setBusy('push'); setStatus('');
    try {
      const res = await gistPush({ token: token.trim() || getToken(), gistId: gistId.trim() || sync.gistId, doc });
      setGistId(res.gistId);
      patchSettings({ sync: { ...sync, gistId: res.gistId, lastSyncAt: new Date().toISOString(), lastUrl: res.url } });
      setStatus(L(lang, 'اترفع على Gist ✓ ', 'Pushed to the gist ✓ ') + (res.url || ''));
    } catch (e) {
      setStatus(L(lang, 'فشل الرفع: ', 'Push failed: ') + (e.message || e));
    }
    setBusy('');
  };

  const doSync = async () => {
    setBusy('sync'); setStatus('');
    const id = gistId.trim() || sync.gistId;
    if (!id) { setStatus(L(lang, 'محتاج Gist ID الأول (اعمل رفع)', 'Need a gist first (push once)')); setBusy(''); return; }
    try {
      const remote = await gistPull({ token: token.trim() || getToken(), gistId: id });
      const pick = pickWinner(doc, remote.doc);
      if (pick.winner === 'remote') {
        await addSnapshot(doc, 'pre-sync');
        replace(JSON.parse(JSON.stringify(remote.doc)));
        setStatus(L(lang, 'النسخة السحابية أحدث — نزّلتها وحفظت نسخة محلية قبل الدمج', 'The gist copy was newer — pulled it, local copy saved first'));
      } else {
        const res = await gistPush({ token: token.trim() || getToken(), gistId: id, doc });
        setStatus(L(lang, 'نسختك أحدث — رفعتها ✓ ', 'Your copy was newer — pushed ✓ ') + (res.url || ''));
      }
      patchSettings({ sync: { ...sync, gistId: id, lastSyncAt: new Date().toISOString() } });
      await refresh();
    } catch (e) {
      setStatus(L(lang, 'فشلت المزامنة: ', 'Sync failed: ') + (e.message || e));
    }
    setBusy('');
  };

  const cleanFiles = async () => {
    const removed = await gcFiles(doc);
    await refresh();
    toasts.push(L(lang, 'اتشال ' + removed + ' ملف مش مستخدم', removed + ' unused files removed'));
  };

  const attBytes = totalAttachmentBytes(doc);
  const stats = docStats(doc);

  return (
    <Modal open={open} onClose={onClose} title={L(lang, 'النسخ الاحتياطي والمزامنة', 'Backup and sync')} size="modal-lg">
      <div className="col" style={{ gap: 18, paddingBottom: 14 }}>
        <div className="row-between">
          <div>
            <div className="small bold">{L(lang, 'نسخة محلية تلقائية', 'Automatic local backup')}</div>
            <div className="tiny muted">{L(lang, 'كل تعديل بيتحفظ في قاعدة منفصلة، وآخر ' + MAX_SNAPSHOTS + ' نسخة محفوظة.', 'Every edit is snapshotted into a separate store, the last ' + MAX_SNAPSHOTS + ' kept.')}</div>
          </div>
          <button className="btn btn-primary btn-sm" disabled={busy === 'snap'} onClick={backupNow}>
            <Icon name="archive" size={14} />{L(lang, 'نسخة دلوقتي', 'Back up now')}
          </button>
        </div>

        <div className="row wrap" style={{ gap: 8 }}>
          <span className="chip">{stats.boards} {L(lang, 'بورد', 'boards')}</span>
          <span className="chip">{stats.lists} {L(lang, 'قايمة', 'lists')}</span>
          <span className="chip">{stats.cards} {L(lang, 'كارت', 'cards')}</span>
          <span className="chip">{snaps.length}/{MAX_SNAPSHOTS} {L(lang, 'نسخة', 'snapshots')}</span>
          <span className="chip">{L(lang, 'مرفقات: ', 'attachments: ')}{formatBytes(attBytes)}</span>
          <span className="chip">{L(lang, 'مساحة المتصفح: ', 'browser storage: ')}{formatBytes(usage.usage)}</span>
        </div>

        <div className="col" style={{ gap: 6 }}>
          {snaps.length === 0 && <div className="small muted">{L(lang, 'لسه مفيش نسخ — أول تعديل هيعمل نسخة لوحده.', 'No snapshots yet — the first edit creates one.')}</div>}
          {snaps.map(s => (
            <div key={s.id} className="row" style={{ gap: 8, padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 8 }}>
              <Icon name={s.kind === 'daily' ? 'calendarCheck' : s.kind === 'manual' ? 'archive' : 'clock'} size={15} />
              <div className="grow">
                <div className="small bold">{when(s.at, lang)}</div>
                <div className="tiny muted">
                  {(s.kind === 'daily' ? L(lang, 'يومية', 'daily') : s.kind === 'manual' ? L(lang, 'يدوية', 'manual') : s.kind === 'pre-restore' ? L(lang, 'قبل الاسترجاع', 'before restore') : s.kind === 'pre-sync' ? L(lang, 'قبل المزامنة', 'before sync') : L(lang, 'تلقائية', 'auto'))}
                  {' · '}{s.stats.boards} {L(lang, 'بورد', 'boards')} · {s.stats.cards} {L(lang, 'كارت', 'cards')} · {formatBytes(s.size)}
                </div>
              </div>
              {restoreId === s.id ? (
                <>
                  <span className="tiny muted">{L(lang, 'متأكد؟', 'Sure?')}</span>
                  <button className="btn btn-sm btn-primary" onClick={() => restore(s.id)}>{L(lang, 'استرجع', 'Restore')}</button>
                  <button className="btn btn-sm btn-ghost" onClick={() => setRestoreId(null)}>{t('cancel')}</button>
                </>
              ) : (
                <>
                  <button className="btn btn-sm" onClick={() => setRestoreId(s.id)}>{L(lang, 'استرجاع', 'Restore')}</button>
                  <button className="icon-btn" title={t('delete')} onClick={async () => { await deleteSnapshot(s.id); refresh(); }}><Icon name="trash" size={14} /></button>
                </>
              )}
            </div>
          ))}
          {snaps.length > 0 && (
            <button className="btn btn-sm btn-ghost" style={{ alignSelf: 'flex-start' }}
              onClick={async () => { await clearSnapshots(); refresh(); }}>{L(lang, 'امسح كل النسخ', 'Delete all snapshots')}</button>
          )}
        </div>

        <div className="divider" />

        <div className="row-between">
          <div>
            <div className="small bold">{L(lang, 'تصدير JSON تلقائي', 'Automatic JSON export')}</div>
            <div className="tiny muted">{L(lang, 'بينزّل ملف نسخة لوحده أول ما تفتح التطبيق بعد المدة.', 'Downloads a backup file the first time you open the app after the interval.')}
              {autoExport.lastAt ? ' ' + L(lang, 'آخر تصدير: ', 'last export: ') + when(autoExport.lastAt, lang) : ''}
            </div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <select className="select input-sm" value={autoExport.days || 7}
              onChange={e => patchSettings({ autoExport: { ...autoExport, days: Number(e.target.value) } })}>
              <option value={1}>{L(lang, 'كل يوم', 'Every day')}</option>
              <option value={7}>{L(lang, 'كل أسبوع', 'Every week')}</option>
              <option value={30}>{L(lang, 'كل شهر', 'Every month')}</option>
            </select>
            <button className={cls('switch', autoExport.enabled && 'on')} onClick={() => patchSettings({ autoExport: { ...autoExport, enabled: !autoExport.enabled } })} />
            <button className="btn btn-sm" onClick={exportNow}><Icon name="download" size={14} />{L(lang, 'صدّر دلوقتي', 'Export now')}</button>
          </div>
        </div>

        <div className="divider" />

        <div className="col" style={{ gap: 10 }}>
          <div>
            <div className="small bold">{L(lang, 'مزامنة بين الأجهزة (GitHub Gist خاص)', 'Sync between devices (private GitHub gist)')}</div>
            <div className="tiny muted">{L(lang, 'التوكن بيتخزن على الجهاز بس، وبيتشال قبل أي رفع أو تصدير.', 'The token stays on this device and is stripped from every push and export.')}</div>
          </div>
          <div className="field">
            <label className="label">{L(lang, 'GitHub token (gist scope)', 'GitHub token (gist scope)')}</label>
            <div className="row" style={{ gap: 6 }}>
              <input className="input input-sm grow" type="password" value={token} placeholder="ghp_…" onChange={e => setTok(e.target.value)} />
              <button className="btn btn-sm" onClick={saveToken}>{L(lang, 'احفظ', 'Save')}</button>
            </div>
          </div>
          <div className="field">
            <label className="label">{L(lang, 'Gist ID', 'Gist ID')}</label>
            <input className="input input-sm" value={gistId} placeholder={L(lang, 'سيبه فاضي أول مرة — الرفع بيعمل Gist جديد', 'Leave empty the first time — pushing creates the gist')} onChange={e => setGistId(e.target.value)} />
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn btn-sm" disabled={busy === 'test'} onClick={doTest}><Icon name="link" size={14} />{L(lang, 'جرّب الاتصال', 'Test connection')}</button>
            <button className="btn btn-sm" disabled={busy === 'push'} onClick={doPush}><Icon name="upload" size={14} />{L(lang, 'ارفع', 'Push')}</button>
            <button className="btn btn-sm btn-primary" disabled={busy === 'sync'} onClick={doSync}><Icon name="undo" size={14} />{L(lang, 'زامن', 'Sync')}</button>
            {sync.lastSyncAt && <span className="tiny muted">{L(lang, 'آخر مزامنة: ', 'last sync: ') + when(sync.lastSyncAt, lang)}</span>}
          </div>
          {sync.lastUrl && <a className="tiny" href={sync.lastUrl} target="_blank" rel="noreferrer">{sync.lastUrl}</a>}
          {status && <div className="small" style={{ color: /فشل|failed/i.test(status) ? 'var(--danger)' : 'var(--ok)' }}>{status}</div>}
        </div>

        <div className="divider" />
        <div className="row-between">
          <div className="tiny muted">{L(lang, 'ملفات الكروت بتتخزن في قاعدة منفصلة. التنظيف بيشيل الملفات اللي مفيش كارت بيستخدمها.', 'Card files live in their own store; cleaning removes files no card references.')}</div>
          <button className="btn btn-sm btn-ghost" onClick={cleanFiles}><Icon name="trash" size={14} />{L(lang, 'نظّف الملفات', 'Clean files')}</button>
        </div>
      </div>
    </Modal>
  );
}
