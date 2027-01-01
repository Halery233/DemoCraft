import type { Options } from 'deepmerge';
import deepMerge from 'deepmerge';
import type { Settings } from './settings';
import { changeSettings } from './write-settings';

export type UpdateSettingsOptions = {
  // When set to true the input source array will be the new array.
  // Given the following array: ['apple', 'banana', 'lemon', 'apricot']
  // And the following input array: ['apple', 'lemon']
  // The final array will be: ['apple', 'lemon']
  preserveSourceArray: boolean;
};

function preserveSourceArray(destinationArray: unknown[], sourceArray: unknown[]) {
  return sourceArray;
}

export function updateSettings(partialSettings: DeepPartial<Settings>, options?: UpdateSettingsOptions) {
  const mergeOptions: Options = {};
  if (options?.preserveSourceArray === true) {
    mergeOptions.arrayMerge = preserveSourceArray;
  }

  return changeSettings((current) => deepMerge(current, partialSettings, mergeOptions) as Settings);
}
