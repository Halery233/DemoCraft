import React from 'react';
import { ThemeSelect } from 'csdm/ui/settings/ui/theme-select';
import { LanguageSelect } from 'csdm/ui/settings/ui/language-select';
import { SystemStartupBehavior } from './system-startup-behavior';
import { ResetTablesState } from './reset-tables-state';
import { RedirectDemoToMatch } from './redirect-demo-to-match';
import { EnableHardwareAcceleration } from './enable-hardware-acceleration';
import { DateFormatInput } from './date-format-input';
import { DateTimezoneInput } from './date-timezone-input';

export function UiSettings() {
  return (
    <>
      <ThemeSelect />
      <LanguageSelect />
      <DateFormatInput />
      <DateTimezoneInput />
      <SystemStartupBehavior />
      <RedirectDemoToMatch />
      <EnableHardwareAcceleration />
      <ResetTablesState />
    </>
  );
}
