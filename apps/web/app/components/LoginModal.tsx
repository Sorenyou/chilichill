'use client';

import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store';

export function LoginModal() {
  const { loginOpen, setLoginOpen, login } = useApp();
  const [name, setName] = useState('');
  const [pass, setPass] = useState('');
  const [closing, setClosing] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (loginOpen) {
      setClosing(false);
      setName('');
      setPass('');
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [loginOpen]);

  if (!loginOpen && !closing) return null;

  const handleClose = () => {
    setClosing(true);
    timerRef.current = setTimeout(() => {
      setClosing(false);
      setLoginOpen(false);
    }, 200);
  };

  const go = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const n = name.trim();
    if (!n) return;
    await login(n, pass);
    setName('');
    setPass('');
    handleClose();
  };

  return (
    <div className={`modal ${closing ? 'closing' : 'active'}`} id="login-modal" onClick={handleClose}>
      <form className="sheet" onClick={(e) => e.stopPropagation()} onSubmit={go}>
        <div className="sheet-header">
          <h3>进入日记本</h3>
          <button type="button" className="sheet-close" onClick={handleClose} aria-label="关闭">✕</button>
        </div>
        <div className="field">
          <label htmlFor="login-name">昵称</label>
          <input
            id="login-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="你的昵称"
            autoFocus
          />
        </div>
        <div className="field">
          <label htmlFor="login-pass">管理员密码（乐迷可留空）</label>
          <input
            id="login-pass"
            type="password"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            placeholder="留空即可直接写日记"
          />
        </div>
        <div className="auth-note">填个昵称就能留下你的现场记录；管理员昵称为 <b>admin</b></div>
        <div className="actions">
          <button type="button" className="btn cancel" onClick={handleClose}>取消</button>
          <button type="submit" className="btn post">进入</button>
        </div>
      </form>
    </div>
  );
}
