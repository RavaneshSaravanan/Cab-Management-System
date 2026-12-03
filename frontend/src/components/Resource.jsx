import React, { useCallback, useEffect, useState } from 'react';
import { api, err } from '../api.js';
import Form from './Form.jsx';
import { Search, Plus, Trash2, Edit3, AlertCircle, Inbox } from 'lucide-react';

export const Pill = ({ t, c = '' }) => (
  <span className={`pill ${c}`}>
    {String(t || '').replace(/_/g, ' ')}
  </span>
);

const toInit = (it, fields) =>
  Object.fromEntries(
    fields.map((f) => {
      let v = it[f.key];
      if (v && typeof v === 'object' && v._id) v = v._id;
      if (v && f.type === 'date') v = String(v).slice(0, 10);
      if (v && f.type === 'datetime') {
        const d = new Date(v);
        v = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
      }
      return [f.key, v];
    })
  );

export default function Resource({
  title,
  url,
  params,
  columns,
  fields = [],
  canAdd,
  canEdit,
  canDelete,
  addLabel = 'Add Record',
  actions,
  searchable = true,
  headerExtra,
}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(url, {
        params: { ...params, q: q || undefined },
      });
      setRows(data.items || []);
      setMsg('');
    } catch (e) {
      setMsg(err(e));
    } finally {
      setLoading(false);
    }
  }, [url, q, JSON.stringify(params)]);

  useEffect(() => {
    load();
  }, [load]);

  const save = (id) => async (body) => {
    if (id) await api.put(`${url}/${id}`, body);
    else await api.post(url, { ...(params || {}), ...body });
    load();
  };

  const executeDelete = async (r) => {
    try {
      await api.delete(`${url}/${r._id}`);
      setDeleteConfirm(null);
      load();
    } catch (e) {
      alert(`Deletion failed: ${err(e)}`);
    }
  };

  return (
    <>
      <div className="top">
        <div>
          <h1>{title}</h1>
          <span className="muted" style={{ fontSize: 13 }}>
            {rows.length} {rows.length === 1 ? 'record' : 'records'} found
          </span>
        </div>

        <div className="row" style={{ gap: 10 }}>
          {headerExtra}

          {searchable && (
            <div style={{ position: 'relative', width: 220 }}>
              <Search
                size={16}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--t-light)',
                }}
              />
              <input
                placeholder="Search..."
                style={{ paddingLeft: 34, height: 38 }}
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
          )}

          {canAdd && (
            <button className="btn" onClick={() => setForm({ id: null, init: {} })}>
              <Plus size={16} />
              {addLabel}
            </button>
          )}
        </div>
      </div>

      {msg && (
        <div className="err" style={{ marginBottom: 16 }}>
          <AlertCircle size={16} />
          <span>{msg}</span>
        </div>
      )}

      <div className="wrap">
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.label}>{c.label}</th>
              ))}
              {(actions || canEdit || canDelete) && (
                <th style={{ textAlign: 'right' }}>Actions</th>
              )}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={columns.length + 1} style={{ textAlign: 'center', padding: '36px 16px' }}>
                  <div className="row" style={{ justifyContent: 'center', gap: 8, color: 'var(--p)' }}>
                    <div style={{ width: 18, height: 18, border: '2px solid var(--p)', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                    <span>Loading database records…</span>
                  </div>
                </td>
              </tr>
            ) : rows.length > 0 ? (
              rows.map((r) => (
                <tr key={r._id || r.id}>
                  {columns.map((c) => (
                    <td key={c.label}>
                      {c.render ? c.render(r) : r[c.key] ?? '-'}
                    </td>
                  ))}
                  {(actions || canEdit || canDelete) && (
                    <td>
                      <div className="row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                        {actions && actions(r, load)}
                        {canEdit && (
                          <button
                            className="btn out sm"
                            title="Edit"
                            onClick={() => setForm({ id: r._id, init: toInit(r, fields) })}
                          >
                            <Edit3 size={13} /> Edit
                          </button>
                        )}
                        {canDelete && (
                          <button
                            className="btn red sm"
                            title="Delete"
                            onClick={() => setDeleteConfirm(r)}
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length + 1} style={{ padding: 0 }}>
                  <div className="empty-state">
                    <div className="empty-icon">
                      <Inbox size={26} />
                    </div>
                    <h4 className="empty-title">No Records Found</h4>
                    <p className="empty-desc">
                      {q ? `No items matched your search query "${q}".` : 'There are currently no records in this section.'}
                    </p>
                    {canAdd && !q && (
                      <button className="btn out sm" onClick={() => setForm({ id: null, init: {} })}>
                        <Plus size={14} /> {addLabel}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="modal" onClick={() => setDeleteConfirm(null)}>
          <div
            className="card"
            style={{ width: 420, maxWidth: '100%', padding: 24 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: '50%',
                  background: 'var(--r-light)',
                  color: 'var(--r)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Trash2 size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 16 }}>Confirm Deletion</h3>
                <span className="muted" style={{ fontSize: 13 }}>This action cannot be undone.</span>
              </div>
            </div>
            <p style={{ fontSize: 14, color: 'var(--t-muted)', margin: '14px 0 20px' }}>
              Are you sure you want to permanently delete this record from the database?
            </p>
            <div className="row" style={{ justifyContent: 'flex-end', gap: 10 }}>
              <button className="btn out" onClick={() => setDeleteConfirm(null)}>
                Cancel
              </button>
              <button className="btn red" onClick={() => executeDelete(deleteConfirm)}>
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Form Modal */}
      {form && (
        <Form
          title={form.id ? `Edit ${title.replace(/s$/, '')}` : addLabel}
          fields={fields.filter((f) => !(form.id && f.createOnly))}
          initial={form.init}
          onSubmit={save(form.id)}
          onClose={() => setForm(null)}
        />
      )}
    </>
  );
}
