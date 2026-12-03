import React, { useEffect, useState } from 'react';
import { api, API } from '../api.js';

export default function AuthImg({ src, size = 40, round, fallbackText = '?' }) {
  const [u, setU] = useState(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = null;
    setErr(false);

    if (!src) {
      setU(null);
      return;
    }

    if (!src.startsWith('/api/files')) {
      // Normal static file or public url
      setU(src.startsWith('http') ? src : `${API}${src}`);
      return;
    }

    // Protected file through API
    api
      .get(src.replace(/^\/api/, ''), { responseType: 'blob' })
      .then((r) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(r.data);
        setU(objectUrl);
      })
      .catch(() => {
        if (active) setErr(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);

  const st = {
    width: size,
    height: size,
    minWidth: size,
    borderRadius: round ? '50%' : 10,
    objectFit: 'cover',
    background: 'var(--s)',
    border: '1px solid var(--p-border)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: 'var(--p)',
    fontWeight: 700,
    fontSize: Math.max(11, Math.floor(size * 0.38)),
    userSelect: 'none',
  };

  if (u && !err) {
    return (
      <img
        src={u}
        style={st}
        alt=""
        onError={() => setErr(true)}
      />
    );
  }

  return (
    <div style={st} title="Photo">
      {fallbackText.slice(0, 2).toUpperCase()}
    </div>
  );
}
