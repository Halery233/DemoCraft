import { createReducer } from '@reduxjs/toolkit';
import { Status } from 'csdm/common/types/status';
import type { ValveMatch } from 'csdm/common/types/valve-match';
import { DownloadStatus } from 'csdm/common/types/download-status';
import { DownloadSource } from 'csdm/common/download/download-types';
import { abortDownloads } from '../pending/pending-actions';
import {
  currentSteamIdDetected,
  fetchLastMatchesError,
  fetchLastMatchesStart,
  fetchLastMatchesSuccess,
  matchSelected,
  steamIdSelected,
} from './valve-actions';
import {
  downloadDemoCorrupted,
  downloadDemoError,
  downloadDemoExpired,
  downloadDemoSuccess,
  downloadsAdded,
} from '../downloads-actions';
import { abortDownload } from '../pending/pending-actions';
import { downloadFolderChanged } from 'csdm/ui/settings/settings-actions';
import { fetchDemosSuccess } from 'csdm/ui/demos/demos-actions';
import type { ErrorCode } from 'csdm/common/error-code';

const VALVE_CACHE_KEY = 'democraft.valve.matches.cache.v1';

type CachedValvePayload = {
  matches: ValveMatch[];
  currentSteamId?: string;
};

function readCachedValveMatches(): CachedValvePayload | undefined {
  try {
    const raw = window.localStorage.getItem(VALVE_CACHE_KEY);
    if (!raw) {
      return undefined;
    }
    const parsed = JSON.parse(raw) as CachedValvePayload;
    if (!Array.isArray(parsed.matches) || parsed.matches.length === 0) {
      return undefined;
    }
    return parsed;
  } catch {
    return undefined;
  }
}

function writeCachedValveMatches(matches: ValveMatch[], currentSteamId?: string) {
  try {
    const serializable = matches.map((match) => ({
      ...match,
      protobufBytes: undefined,
    }));
    window.localStorage.setItem(
      VALVE_CACHE_KEY,
      JSON.stringify({
        matches: serializable,
        currentSteamId,
      }),
    );
  } catch {
    // Ignore storage quota errors.
  }
}

type ValveState = {
  readonly status: Status;
  readonly matches: ValveMatch[];
  readonly isFromCache: boolean;
  readonly isRefreshing: boolean;
  readonly refreshedCount?: number;
  readonly selectedMatchId?: string;
  readonly selectedSteamId?: string;
  readonly currentSteamId?: string; // SteamID of the current Steam account logged in (retrieved with boiler-writter)
  readonly errorCode: ErrorCode | undefined;
};

const cached = readCachedValveMatches();

const initialState: ValveState = cached
  ? {
      status: Status.Success,
      matches: cached.matches,
      isFromCache: true,
      isRefreshing: false,
      selectedMatchId: cached.matches[0]?.id,
      selectedSteamId: cached.currentSteamId,
      currentSteamId: cached.currentSteamId,
      errorCode: undefined,
    }
  : {
      status: Status.Idle,
      matches: [],
      isFromCache: false,
      isRefreshing: false,
      errorCode: undefined,
    };

export const valveReducer = createReducer(initialState, (builder) => {
  builder
    .addCase(fetchLastMatchesStart, (state) => {
      state.isRefreshing = true;
      state.errorCode = undefined;
      if (state.matches.length === 0) {
        state.status = Status.Loading;
      }
    })
    .addCase(fetchLastMatchesSuccess, (state, action) => {
      const { matches } = action.payload;
      state.status = Status.Success;
      state.matches = matches;
      state.isFromCache = false;
      state.isRefreshing = false;
      state.refreshedCount = matches.length;
      writeCachedValveMatches(matches, state.currentSteamId);
      if (matches.length > 0) {
        const keepExisting = matches.some((m) => m.id === state.selectedMatchId);
        if (!keepExisting) {
          state.selectedMatchId = matches[0].id;
        }
        state.selectedSteamId = state.currentSteamId;
      }
    })
    .addCase(fetchLastMatchesError, (state, action) => {
      state.isRefreshing = false;
      state.errorCode = action.payload.errorCode;
      if (state.matches.length === 0) {
        state.status = Status.Error;
      }
    })
    .addCase(currentSteamIdDetected, (state, action) => {
      state.currentSteamId = action.payload.steamId;
      state.selectedSteamId = state.currentSteamId;
    })
    .addCase(steamIdSelected, (state, action) => {
      state.selectedSteamId = action.payload.steamId;
    })
    .addCase(matchSelected, (state, action) => {
      state.selectedMatchId = action.payload.matchId;
      state.selectedSteamId = state.currentSteamId;
    })
    .addCase(downloadsAdded, (state, action) => {
      for (const download of action.payload.downloads) {
        if (download.source !== DownloadSource.Valve) {
          continue;
        }

        const match = state.matches.find((match) => match.id === download.matchId);
        if (match !== undefined) {
          match.downloadStatus = DownloadStatus.Downloading;
        }
      }
    })
    .addCase(downloadDemoSuccess, (state, action) => {
      const match = state.matches.find((match) => match.id === action.payload.download.matchId);
      if (match !== undefined) {
        match.downloadStatus = DownloadStatus.Downloaded;
        writeCachedValveMatches(state.matches, state.currentSteamId);
      }
    })
    .addCase(downloadDemoExpired, (state, action) => {
      const match = state.matches.find((match) => match.id === action.payload.matchId);
      if (match !== undefined) {
        match.downloadStatus = DownloadStatus.Expired;
        writeCachedValveMatches(state.matches, state.currentSteamId);
      }
    })
    .addCase(downloadDemoCorrupted, (state, action) => {
      const match = state.matches.find((match) => match.id === action.payload.matchId);
      if (match !== undefined) {
        match.downloadStatus = DownloadStatus.Corrupted;
      }
    })
    .addCase(downloadDemoError, (state, action) => {
      const match = state.matches.find((match) => match.id === action.payload.matchId);
      if (match !== undefined) {
        match.downloadStatus = DownloadStatus.Error;
      }
    })
    .addCase(abortDownload, (state, action) => {
      const match = state.matches.find((match) => match.id === action.payload.matchId);
      if (match !== undefined) {
        match.downloadStatus = DownloadStatus.NotDownloaded;
      }
    })
    .addCase(abortDownloads, (state) => {
      for (const match of state.matches) {
        if (match.downloadStatus === DownloadStatus.Downloading) {
          match.downloadStatus = DownloadStatus.NotDownloaded;
        }
      }
    })
    .addCase(fetchDemosSuccess, (state, action) => {
      if (state.matches.length === 0) {
        return;
      }
      const demoNames = new Set(action.payload.demos.map((demo) => demo.name));
      let updated = false;
      for (const match of state.matches) {
        if (match.downloadStatus !== DownloadStatus.Downloaded && demoNames.has(match.name)) {
          match.downloadStatus = DownloadStatus.Downloaded;
          updated = true;
        }
      }
      if (updated) {
        writeCachedValveMatches(state.matches, state.currentSteamId);
      }
    })
    .addCase(downloadFolderChanged, () => {
      try {
        window.localStorage.removeItem(VALVE_CACHE_KEY);
      } catch {
        // Ignore storage errors.
      }
      return {
        status: Status.Idle,
        matches: [],
        isFromCache: false,
        isRefreshing: false,
        errorCode: undefined,
      };
    });
});
