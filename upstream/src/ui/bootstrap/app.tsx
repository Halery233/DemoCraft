import React, { useEffect, ViewTransition } from 'react';
import { TopNavigation } from 'csdm/ui/navigation/top-navigation';
import { RoutePath } from 'csdm/ui/routes-paths';
import { AppWrapper } from './app-wrapper';
import { AppContent } from './app-content';
import { NavigationListener } from './navigation-listener';
import { DropZone } from './drop-zone';
import { ContextMenuProvider } from '../components/context-menu/context-menu-provider';
import { useArgumentsContext } from './use-arguments-context';
import { useStartupPlatformSync } from 'csdm/ui/downloads/use-startup-platform-sync';
import { Outlet, useLocation } from 'react-router';

export function App() {
  const { clearArguments } = useArgumentsContext();
  useStartupPlatformSync();
  const location = useLocation();
  const isFullscreenEditor = location.pathname.startsWith(RoutePath.StudioEditor);

  useEffect(() => {
    // The app has been renderer, we can now clear startup arguments so that they will be ignored when
    // reloading the window.
    clearArguments();
  }, [clearArguments]);

  return (
    <NavigationListener>
      <DropZone>
        <ContextMenuProvider>
          <AppWrapper>
            {!isFullscreenEditor && <TopNavigation />}
            <ViewTransition default="page">
              <AppContent>
                <Outlet />
              </AppContent>
            </ViewTransition>
          </AppWrapper>
        </ContextMenuProvider>
      </DropZone>
    </NavigationListener>
  );
}
