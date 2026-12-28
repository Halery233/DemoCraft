import { useSyncExternalStore } from 'react';
import { AppUpdateStatus, UpdateSourceMode, type AppUpdateState } from 'csdm/common/types/app-update';

const OPEN_ABOUT_EVENT = 'democraft:open-about';

const INITIAL_STATE: AppUpdateState = {
  status: AppUpdateStatus.Idle,
  currentVersion: APP_VERSION,
  sourceMode: UpdateSourceMode.Auto,
  checkOnStartup: true,
  isPackaged: true,
};

let cachedState: AppUpdateState = INITIAL_STATE;
let isSubscribed = false;
const listeners = new Set<() => void>();

function notifyListeners(nextState: AppUpdateState) {
  cachedState = nextState;
  for (const listener of listeners) {
    listener();
  }
}

function ensureSubscribed() {
  if (isSubscribed) {
    return;
  }
  isSubscribed = true;

  void window.csdm
    .getAppUpdateState()
    .then((state) => {
      notifyListeners(state);
    })
    .catch(() => {
      // Ignore initial read error.
    });

  window.csdm.onAppUpdateStateChanged((state) => {
    notifyListeners(state);
  });
}

function subscribe(listener: () => void) {
  ensureSubscribed();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return cachedState;
}

export function useAppUpdate() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const hasRedDot = state.status === AppUpdateStatus.Available || state.status === AppUpdateStatus.Downloaded;
  const isDownloading = state.status === AppUpdateStatus.Downloading;

  return {
    state,
    hasRedDot,
    isDownloading,
  };
}

export function openAppUpdateSettings() {
  window.dispatchEvent(new CustomEvent(OPEN_ABOUT_EVENT));
}

export function onOpenAppUpdateSettings(callback: () => void) {
  window.addEventListener(OPEN_ABOUT_EVENT, callback);
  return () => {
    window.removeEventListener(OPEN_ABOUT_EVENT, callback);
  };
}
