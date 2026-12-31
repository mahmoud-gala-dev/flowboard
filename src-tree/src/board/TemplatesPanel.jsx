import React, { useMemo, useState } from 'react';
import { Icon, cls, Modal, EmptyState } from '../shared/ui';
import { BUILTIN_TEMPLATES, boardFromTemplate } from './templates';
import { cardsToCSV, csvToCards } from '../shared/csv';
import { newCard } from './seed';
import { uid, downloadJSON } from '../shared/store';

const L = (lang, ar, en) => (lang === 'ar' ? ar : en);

function cloneBoardAsTemplate(src, name, lang) {
  const copy = JSON.parse(JSON.stringify(src));
  copy.id = 'b-' + Math.random().toString(36).slice(2, 9);
  copy.title = name || copy.title;
  copy.starred = false;
  copy.closed = false;
  copy.lists = (copy.lists || []).map(l => ({
    ...l,
    id: uid('l'),
    cards: (l.cards || []).map(c => ({ ...c, id: uid('c'), comments: [], actions: [] })),
  }));
  return copy;
}

export default function TemplatesPanel({ open, onClose, doc, board, update, t, lang, toasts, onOpenBoard }) {
  const [name, setName] = useState('');
  const [targetList, setTargetList] = useState('');
  const [importInfo, setImportInfo] = useState('');
  const templates = (doc && doc.boardTemplates) || [];
  const lists = (board && board.lists) || [];
  const listId = targetList || (lists[0] && lists[0].id) || '';

  const addBoard = (nb) => {
    update(d => { d.boards.unshift(nb); });
    onOpenBoard && onOpenBoard(nb.id);
    onClose && onClose();
  };

  const saveTemplate = () => {
    const src = board || (doc.boards || [])[0];
    if (!src) { toasts.push(L(lang, 'مفيش بورد تتحفظ', 'No board to save')); return; }
    const label = name.trim() || src.title;
    update(d => { d.boardTemplates = [{ id: uid('bt'), name: label, board: JSON.parse(JSON.stringify(src)), at: new Date().toISOString() }, ...(d.boardTemplates || [])].slice(0, 40); });
    setName('');
    toasts.push(L(lang, 'البورد اتحفظ كقالب', 'Board saved as a template'));
  };

  const exportCSV = () => {
    if (!board) return;
    const csv = cardsToCSV(board, lang);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = board.title + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toasts.push(L(lang, 'اتصدّر CSV', 'CSV exported'));
  };

  const importCSV = async (file) => {
    if (!file || !board || !listId) return;
    const text = await file.text();
    const { cards, skipped } = csvToCards(text, board);
    let added = 0;
    update(d => {
      const b = d.boards.find(x => x.id === board.id);
      if (!b) return;
      const fallback = b.lists.find(l => l.id === listId) || b.lists[0];
      cards.forEach(({ card, listName }) => {
        const dest = (listName && b.lists.find(l => l.name.trim() === listName)) || fallback;
        if (!dest) return;
        dest.cards.push(card);
        added += 1;
      });
    });
    setImportInfo(L(lang, 'اتضاف ' + added + ' كارت' + (skipped ? ' · اتجاهل ' + skipped : ''), 'Added ' + added + ' cards' + (skipped ? ' · skipped ' + skipped : '')));
    toasts.push(L(lang, 'استيراد CSV خلص', 'CSV import done'));
  };

  return (
    <Modal open={open} onClose={onClose} title={L(lang, 'القوالب وCSV', 'Templates and CSV')} size="modal-lg">
      <div className="col" style={{ gap: 16, paddingBottom: 14 }}>
        <div className="col" style={{ gap: 8 }}>
          <div className="small bold">{L(lang, 'احفظ البورد كقالب', 'Save this board as a template')}</div>
          <div className="row" style={{ gap: 8 }}>
            <input className="input input-sm grow" placeholder={(board && board.title) || L(lang, 'اسم القالب', 'Template name')} value={name} onChange={e => setName(e.target.value)} />
            <button className="btn btn-sm btn-primary" onClick={saveTemplate}><Icon name="copy" size={14} />{L(lang, 'احفظ', 'Save')}</button>
          </div>
          <div className="tiny muted">{L(lang, 'بيتحفظ مع القوايم والكروت والملصقات والحقول.', 'Keeps lists, cards, labels and custom fields.')}</div>
        </div>

        <div className="divider" />

        <div className="col" style={{ gap: 8 }}>
          <div className="small bold">{L(lang, 'مكتبة القوالب', 'Template library')}</div>
          <div className="tpl-grid">
            {BUILTIN_TEMPLATES.map(tp => (
              <button key={tp.id} className="tpl-card" onClick={() => addBoard(boardFromTemplate(tp.id, lang))}>
                <span className="tpl-card-name">{tp.name[lang] || tp.name.ar}</span>
                <span className="tpl-card-desc">{tp.desc[lang] || tp.desc.ar}</span>
              </button>
            ))}
          </div>
          {templates.length === 0 ? (
            <div className="tiny muted">{L(lang, 'مفيش قوالب محفوظة لسه.', 'No saved templates yet.')}</div>
          ) : templates.map(tp => (
            <div key={tp.id} className="row" style={{ gap: 8, padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 8 }}>
              <Icon name="copy" size={14} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="small bold truncate">{tp.name}</div>
                <div className="tiny muted">{((tp.board && tp.board.lists) || []).length} {L(lang, 'قايمة', 'lists')}</div>
              </div>
              <button className="btn btn-sm" onClick={() => addBoard(cloneBoardAsTemplate(tp.board, tp.name + ' ' + L(lang, 'نسخة', 'copy'), lang))}>{L(lang, 'بورد جديد', 'New board')}</button>
              <button className="icon-btn" onClick={() => update(d => { d.boardTemplates = (d.boardTemplates || []).filter(x => x.id !== tp.id); })}><Icon name="trash" size={14} /></button>
            </div>
          ))}
        </div>

        <div className="divider" />

        <div className="col" style={{ gap: 8 }}>
          <div className="small bold">{L(lang, 'CSV', 'CSV')}</div>
          {!board && <div className="tiny muted">{L(lang, 'افتح بورد الأول عشان تصدّر أو تستورد CSV.', 'Open a board to export or import CSV.')}</div>}
          {board && (
            <>
              <div className="row wrap" style={{ gap: 8 }}>
                <button className="btn btn-sm" onClick={exportCSV}><Icon name="download" size={14} />{L(lang, 'صدّر كروت البورد CSV', 'Export board CSV')}</button>
                <select className="select input-sm" value={listId} onChange={e => setTargetList(e.target.value)}>
                  {lists.map(l => <option key={l.id} value={l.id}>{L(lang, 'استورد في: ', 'Import into: ') + l.name}</option>)}
                </select>
                <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                  <Icon name="upload" size={14} />{L(lang, 'استورد CSV', 'Import CSV')}
                  <input type="file" accept=".csv,text/csv" hidden onChange={e => { importCSV(e.target.files && e.target.files[0]); e.target.value = ''; }} />
                </label>
              </div>
              <div className="tiny muted">{L(lang, 'الأعمدة: list,title,description,labels,members,due,start,done,checklist,comments — الصفوف اللي فيها list بتنزل في القايمة اللي بنفس الاسم.', 'Columns: list,title,description,labels,members,due,start,done,checklist,comments — a row with a list name goes into the list with that name.')}</div>
              {importInfo && <div className="small" style={{ color: 'var(--ok)' }}>{importInfo}</div>}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
