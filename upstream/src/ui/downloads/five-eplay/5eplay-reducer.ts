import { createReducer } from '@reduxjs/toolkit';
import { Status } from 'csdm/common/types/status';
import { DownloadStatus } from 'csdm/common/types/download-status';
import type { ErrorCode } from 'csdm/common/error-code';
import type { FiveEPlayAccount } from 'csdm/common/types/5eplay-account';
import { initializeAppSuccess } from 'csdm/ui/bootstrap/bootstrap-actions';
import {
  downloadDemoCorrupted,
  downloadsAdded,
  downloadDemoSuccess,
  downloadDemoError,
  downloadDemoExpired,
} from '../downloads-actions';
import { DownloadSource } from 'csdm/common/download/download-types';
import { abortDownload } from '../pending/pending-actions';
import { downloadFolderChanged } from '../../settings/settings-actions';
import { fetchDemosSuccess } from 'csdm/ui/demos/demos-actions';
import { abortDownloads } from '../pending/pending-actions';
import {
  accountAdded,
  accountsUpdated,
  fetchLastMatchesError,
  fetchLastMatchesStart,
  fetchLastMatchesSuccess,
  matchSelected,
} from './5eplay-actions';
import type { FiveEPlayMatch } from 'csdm/common/types/5eplay-match';

const FIVE_EPLAY_CACHE_KEY = 'democraft.5eplay.matches.cache.v1';

function readCached5EPlayMatches(): FiveEPlayMatch[] {
  try {
    const raw = window.localStorage.getItem(FIVE_EPLAY_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as FiveEPlayMatch[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCached5EPlayMatches(matches: FiveEPlayMatch[]) {
  try {
    window.localStorage.setItem(FIVE_EPLAY_CACHE_KEY, JSON.stringify(matches));
  } catch {
    // Ignore storage quota errors.
  }
}

type State = {
  readonly status: Status;
  readonly accounts: FiveEPlayAccount[];
  readonly matches: FiveEPlayMatch[];
  readonly isFromCache: boolean;
  readonly isRefreshing: boolean;
  readonly refreshedCount?: number;
  readonly errorCode: ErrorCode | undefined;
  readonly selectedMatchId: string | undefined;
};

const cached5EPlay = readCached5EPlayMatches();

const initialState: State = {
  status: cached5EPlay.length > 0 ? Status.Success : Status.Idle,
  accounts: [],
  matches: cached5EPlay,
  isFromCache: cached5EPlay.length > 0,
  isRefreshing: false,
  errorCode: undefined,
  selectedMatchId: cached5EPlay[0]?.id,
};

export const fiveEPlayReducer = createReducer(initialState, (builder) => {
  builder
    .addCase(fetchLastMatchesStart, (state) => {
      state.isRefreshing = true;
      state.errorCode = undefined;
      if (state.matches.length === 0) {
        state.status = Status.Loading;
      }
    })
    .addCase(fetchLastMatchesSuccess, (state, action) => {
      state.status = Status.Success;
      const sortedMatches = action.payload.matches.toSorted((matchA, matchB) => {
        return Date.parse(matchB.date) - Date.parse(matchA.date);
      });
      state.matches = sortedMatches;
      state.isFromCache = false;
      state.isRefreshing = false;
      state.refreshedCount = sortedMatches.length;
      writeCached5EPlayMatches(sortedMatches);
      if (sortedMatches.length > 0) {
        const keepExisting = sortedMatches.some((m) => m.id === state.selectedMatchId);
        if (!keepExisting) {
          state.selectedMatchId = sortedMatches[0].id;
        }
      }
    })
    .addCase(fetchLastMatchesError, (state, action) => {
      state.isRefreshing = false;
      state.errorCode = action.payload.errorCode;
      if (state.matches.length === 0) {
        state.status = Status.Error;
      }
    })
    .addCase(matchSelected, (state, action) => {
      state.selectedMatchId = action.payload.matchId;
    })
    .addCase(downloadsAdded, (state, action) => {
      for (const download of action.payload.downloads) {
        if (download.source !== DownloadSource['5EPlay']) {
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
        writeCached5EPlayMatches(state.matches);
      }
    })
    .addCase(downloadDemoExpired, (state, action) => {
      const match = state.matches.find((match) => match.id === action.payload.matchId);
      if (match !== undefined) {
        match.downloadStatus = DownloadStatus.Expired;
        writeCached5EPlayMatches(state.matches);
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
    .addCase(initializeAppSuccess, (state, action) => {
      state.accounts = action.payload.fiveEPlayAccounts;
    })
    .addCase(accountAdded, (state, action) => {
      state.accounts.push(action.payload.account);
    })
    .addCase(accountsUpdated, (state, action) => {
      try {
        window.localStorage.removeItem(FIVE_EPLAY_CACHE_KEY);
      } catch {
        // Ignore storage errors.
      }
      return {
        status: Status.Idle,
        accounts: action.payload.accounts,
        matches: [],
        isFromCache: false,
        isRefreshing: false,
        errorCode: undefined,
        selectedMatchId: undefined,
      };
    })
    .addCase(fetchDemosSuccess, (state, action) => {
      if (state.matches.length === 0) {
        return;
      }
      const demoNames = new Set(action.payload.demos.map((demo) => demo.name));
      let updated = false;
      for (const match of state.matches) {
        if (match.downloadStatus !== DownloadStatus.Downloaded && demoNames.has(match.id)) {
          match.downloadStatus = DownloadStatus.Downloaded;
          updated = true;
        }
      }
      if (updated) {
        writeCached5EPlayMatches(state.matches);
      }
    })
    .addCase(downloadFolderChanged, (state) => {
      try {
        window.localStorage.removeItem(FIVE_EPLAY_CACHE_KEY);
      } catch {
        // Ignore storage errors.
      }
      return {
        status: Status.Idle,
        accounts: state.accounts,
        matches: [],
        isFromCache: false,
        isRefreshing: false,
        errorCode: undefined,
        selectedMatchId: undefined,
      };
    });
});
