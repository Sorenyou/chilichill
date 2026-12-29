'use client';

import { useApp } from './store';
import { BootScreen } from './components/BootScreen';
import { TourMap } from './components/TourMap';
import { MessageWall } from './components/MessageWall';
import { AdminConsole } from './components/AdminConsole';
import { Composer } from './components/Composer';
import { LoginModal } from './components/LoginModal';
import { ShareModal } from './components/ShareModal';
import { Lightbox, Toast } from './components/Overlays';
import { MascotSprite } from './components/MascotSprite';

export function Shell() {
  const {
    booted,
    screen,
    setScreen,
    wallMode,
    openAllWall,
    openAdmin,
    openShareCard,
    user,
    logout,
    setLoginOpen,
    clearReplyTarget,
    setComposerOpen,
    showToast,
  } = useApp();

  const isAdminScreen = screen === 'admin';

  const handleWrite = () => {
    if (!user) {
      showToast('先填个昵称再写日记');
      setLoginOpen(true);
      return;
    }
    clearReplyTarget();
    setComposerOpen(true);
  };

  return (
    <div className="app-shell">
      {!booted && <BootScreen />}

      <header className="app-topbar">
        <button
          type="button"
          className="brand-btn"
          onClick={() => {
            if (isAdminScreen) setScreen('map');
            else openAllWall();
          }}
        >
          <MascotSprite size={28} />
          <div className="wordmark">
            <strong>CHILICHILL</strong>
            <span>巡演日记</span>
          </div>
        </button>

        <nav className="nav-acts" aria-label="主导航">
          {!isAdminScreen && (
            <>
              <button
                type="button"
                className={`nav-link desktop-only ${wallMode === 'all' ? 'active' : ''}`}
                onClick={openAllWall}
              >
                全站
              </button>
              <button
                type="button"
                className="nav-link"
                onClick={() => openShareCard('page')}
              >
                分享足迹
              </button>
            </>
          )}

          {user?.role === 'admin' && (
            <button
              type="button"
              className={`nav-link ${isAdminScreen ? 'active' : ''}`}
              onClick={() => (isAdminScreen ? setScreen('map') : openAdmin())}
            >
              {isAdminScreen ? '返回前台' : '管理'}
            </button>
          )}

          <button
            type="button"
            className="nav-link"
            onClick={() => (user ? logout() : setLoginOpen(true))}
          >
            {user ? '退出' : '登录'}
          </button>

          {!isAdminScreen && (
            <button type="button" className="btn-primary" onClick={handleWrite}>
              写日记
            </button>
          )}
        </nav>
      </header>

      {!isAdminScreen ? (
        <main className="workspace">
          <TourMap />
          <MessageWall />
        </main>
      ) : (
        <AdminConsole />
      )}

      <Composer />
      <LoginModal />
      <ShareModal />
      <Lightbox />
      <Toast />
    </div>
  );
}
