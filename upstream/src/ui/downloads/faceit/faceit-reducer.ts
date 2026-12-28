import { createReducer } from '@reduxjs/toolkit';
import { Status } from 'csdm/common/types/status';
import { DownloadStatus } from 'csdm/common/types/download-status';
import type { ErrorCode } from 'csdm/common/error-code';
import type { FaceitMatch } from 'csdm/common/types/faceit-match';
import type { FaceitAccount } from 'csdm/common/types/faceit-account';
import { initializeAppSuccess } from 'csdm/ui/bootstrap/bootstrap-actions';
import {
  downloadDemoCorrupted,
  downloadsAdded,
  downloadDemoExpired,
  downloadDemoSuccess,
  downloadDemoError,
} from '../downloads-actions';
import { DownloadSource } from 'csdm/common/download/download-types';
import { abortDownload, abortDownloads } from '../pending/pending-actions';
import { downloadFolderChanged } from '../../settings/settings-actions';
import { fetchDemosSuccess } from 'csdm/ui/demos/demos-actions';
import { accountAdded, fetchLastMatchesStart, accountsUpdated, matchSelected } from './faceit-actions';
import { fetchLastMatchesSuccess } from './faceit-actions';
import { fetchLastMatchesError } from './faceit-actions';

const FACEIT_CACHE_KEY = 'democraft.faceit.matches.cache.v1';

function readCachedFaceitMatches(): FaceitMatch[] {
  try {
    const raw = window.localStorage.getItem(FACEIT_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as FaceitMatch[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCachedFaceitMatches(matches: FaceitMatch[]) {
  try {
    window.localStorage.setItem(FACEIT_CACHE_KEY, JSON.stringify(matches));
  } catch {
    // Ignore storage quota errors.
  }
}

type FaceitState = {
  readonly status: Status;
  readonly accounts: FaceitAccount[];
  readonly matches: FaceitMatch[];
  readonly isFromCache: boolean;
  readonly isRefreshing: boolean;
  readonly refreshedCount?: number;
  readonly errorCode: ErrorCode | undefined;
  readonly selectedMatchId: string | undefined;
};

const cachedFaceit = readCachedFaceitMatches();

const initialState: FaceitState = {
  status: cachedFaceit.length > 0 ? Status.Success : Status.Idle,
  accounts: [],
  matches: cachedFaceit,
  isFromCache: cachedFaceit.length > 0,
  isRefreshing: false,
  errorCode: undefined,
  selectedMatchId: cachedFaceit[0]?.id,
};

export const faceitReducer = createReducer(initialState, (builder) => {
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
      writeCachedFaceitMatches(sortedMatches);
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
        if (download.source !== DownloadSource.Faceit) {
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
        writeCachedFaceitMatches(state.matches);
      }
    })
    .addCase(downloadDemoExpired, (state, action) => {
      const match = state.matches.find((match) => match.id === action.payload.matchId);
      if (match !== undefined) {
        match.downloadStatus = DownloadStatus.Expired;
        writeCachedFaceitMatches(state.matches);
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
      state.accounts = action.payload.faceitAccounts;
    })
    .addCase(accountAdded, (state, action) => {
      state.accounts.push(action.payload.account);
    })
    .addCase(accountsUpdated, (state, action) => {
      try {
        window.localStorage.removeItem(FACEIT_CACHE_KEY);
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
        writeCachedFaceitMatches(state.matches);
      }
    })
    .addCase(downloadFolderChanged, (state) => {
      try {
        window.localStorage.removeItem(FACEIT_CACHE_KEY);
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
