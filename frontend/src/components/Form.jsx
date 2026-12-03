import React, { useEffect, useState } from 'react';
import { api, err } from '../api.js';
import { useAuth } from '../auth.jsx';
import AuthImg from './AuthImg.jsx';
import { X, Upload, Check, AlertCircle } from 'lucide-react';

export default function Form({
  title,
  fields,
  initial = {},
  onSubmit,
  onClose,
  submitLabel = 'Save Changes',
}) {
  const { settings } = useAuth();
  const [v, setV] = useState(initial);
  const [opts, setOpts] = useState({});
  const [busy, setBusy] = useState(false);
  const [e, setE] = useState('');
  const [uploadingField, setUploadingField] = useState(null);

  useEffect(() => {
    fields.forEach((f) => {
      if (f.optionsUrl) {
        api.get(f.optionsUrl).then(({ data }) => {
          setOpts((o) => ({
            ...o,
            [f.key]: (data.items || []).map((x) => ({
              value: x._id || x.id,
              label: f.labelOf ? f.labelOf(x) : x[f.labelKey || 'name'] || x.number || x.fullName,
            })),
          }));
        }).catch(() => {});
      }
    });
  }, []);

  const options = (f) =>
    f.options ||
    opts[f.key] ||
    (f.optionsFrom === 'shifts'
      ? (settings.shifts || []).map((s) => ({ value: s.name, label: s.name }))
      : f.optionsFrom === 'docNames'
      ? [...(settings.docNames || []), 'Other'].map((s) => ({ value: s, label: s }))
      : []);

  const set = (k, val) => setV((p) => ({ ...p, [k]: val }));

  const upload = async (k, file) => {
    if (!file) return;
    setUploadingField(k);
    setE('');
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await api.post('/files', fd);
      set(k, res.data.url);
    } catch (x) {
      setE(`Upload error: ${err(x)}`);
    } finally {
      setUploadingField(null);
    }
  };

  const submit = async (ev) => {
    ev.preventDefault();
    const out = {};
    for (const f of fields) {
      let x = v[f.key];
      if (x === '' || x == null) {
        if (f.required) return setE(`${f.label} is required`);
        continue;
      }
      if (f.type === 'number') x = Number(x);
      if (f.type === 'datetime' && x) x = new Date(x).toISOString();
      out[f.key] = x;
    }
    setBusy(true);
    setE('');
    try {
      await onSubmit(out);
      onClose();
    } catch (x) {
      setE(err(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal" onClick={(ev) => ev.target === ev.currentTarget && onClose()}>
      <form onSubmit={submit}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 32, height: 32, border: 'none' }}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        {e && (
          <div className="err" style={{ marginBottom: 14 }}>
            <AlertCircle size={16} />
            <span>{e}</span>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {fields.map((f) => (
            <div key={f.key}>
              <label>
                {f.label}
                {f.required && <span style={{ color: 'var(--r)', marginLeft: 3 }}>*</span>}
              </label>

              {f.type === 'select' ? (
                <select
                  value={v[f.key] ?? ''}
                  onChange={(x) => set(f.key, x.target.value)}
                  required={f.required}
                >
                  <option value="">— Select {f.label} —</option>
                  {options(f).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea
                  rows={3}
                  value={v[f.key] ?? ''}
                  onChange={(x) => set(f.key, x.target.value)}
                  placeholder={`Enter ${f.label.toLowerCase()}...`}
                  required={f.required}
                />
              ) : f.type === 'file' ? (
                <div style={{ border: '1px dashed var(--b)', borderRadius: 10, padding: 12, background: 'var(--bg)' }}>
                  <div className="row" style={{ gap: 12 }}>
                    {v[f.key] ? (
                      <div className="row" style={{ gap: 8 }}>
                        <AuthImg src={v[f.key]} size={48} fallbackText="DOC" />
                        <div>
                          <div style={{ fontSize: 12, color: 'var(--g)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Check size={14} /> File uploaded
                          </div>
                          <button
                            type="button"
                            className="btn out sm"
                            style={{ padding: '3px 8px', fontSize: 11, marginTop: 4 }}
                            onClick={() => set(f.key, '')}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : null}

                    <label style={{ margin: 0, cursor: 'pointer' }}>
                      <span className="btn out sm" style={{ gap: 6 }}>
                        <Upload size={14} />
                        {uploadingField === f.key ? 'Uploading…' : v[f.key] ? 'Change File' : 'Choose File'}
                      </span>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        style={{ display: 'none' }}
                        onChange={(x) => x.target.files[0] && upload(f.key, x.target.files[0])}
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <input
                  type={f.type === 'datetime' ? 'datetime-local' : f.type || 'text'}
                  step={f.type === 'number' ? 'any' : undefined}
                  value={v[f.key] ?? ''}
                  onChange={(x) => set(f.key, x.target.value)}
                  placeholder={`Enter ${f.label.toLowerCase()}...`}
                  required={f.required}
                />
              )}
            </div>
          ))}
        </div>

        <div className="row" style={{ marginTop: 24, justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="btn out" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn" disabled={busy || uploadingField !== null}>
            {busy ? 'Saving...' : submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
