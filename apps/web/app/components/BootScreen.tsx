'use client';

import { MascotSprite } from './MascotSprite';

export function BootScreen() {
  return (
    <div className="boot">
      <MascotSprite size={44} />
      <div className="boot-logo">CHILICHILL</div>
      <div className="boot-bar"><i /></div>
      <div className="boot-tip">正在加载巡演数据…</div>
    </div>
  );
}
