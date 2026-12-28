import { Arch } from 'electron-builder';

/**
 * @type {import('electron-builder').Configuration}
 * @see https://www.electron.build/configuration/configuration
 */
const config = {
  appId: 'com.democraft.app',
  copyright: 'Copyright © 2026 DemoCraft',
  productName: 'DemoCraft',
  publish: [
    {
      provider: 'github',
      owner: 'Halery233',
      repo: 'DemoCraft',
    },
  ],
  fileAssociations: {
    ext: 'dem',
    name: 'DEM',
    description: 'CS2 demo file',
    role: 'Viewer',
  },
  win: {
    target: {
      target: 'nsis',
      arch: ['x64'],
    },
    executableName: 'DemoCraft',
    artifactName: 'DemoCraft-Setup-${version}.exe',
    extraFiles: [
      {
        from: 'build-assets/bin/csdm.cmd',
        to: './csdm.cmd',
      },
    ],
    extraResources: [
      {
        from: './static',
        to: 'static',
        filter: ['!**/*.so', '!**/*.dylib'],
      },
      {
        from: '..',
        to: 'studio',
        filter: [
          'library_bridge.py',
          'batch.py',
          'studio.py',
          'visuals.py',
          'recording_worker.py',
          'montage.py',
          'litecut.py',
          'single.py',
          'checkpoints.py',
          'keys_preview.py',
          'export_video.py',
          'highlights.py',
          'analyze.py',
          'recover_recording.py',
          'check_presets.py',
          'install_mapfx.py',
        ],
      },
      {
        from: '../insight/backend',
        to: 'studio/insight/backend',
        filter: ['**/*', '!**/__pycache__/**', '!**/*.pyc'],
      },
      {
        from: '../insight/tools',
        to: 'studio/insight/tools',
        filter: ['**/*'],
      },
      {
        from: '../insight/pov',
        to: 'studio/insight/pov',
        filter: ['**/*'],
      },
      {
        from: '../runs/pkg-python',
        to: 'studio/python',
        filter: ['**/*', '!**/__pycache__/**', '!**/*.pyc'],
      },
      {
        from: '../runs/runtime/mapfx',
        to: 'studio/runs/runtime/mapfx',
        filter: ['**/*'],
      },
    ],
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'DemoCraft',
    deleteAppDataOnUninstall: false,
  },
  directories: {
    output: 'dist',
    buildResources: 'build-assets',
  },
  electronDist: '../runs/electron-45-runtime',
  files: [
    'package.json',
    {
      from: 'out',
      to: '.',
    },
  ],
  beforePack: async (context) => {
    const { installBoilerWritter, installCounterStrikeVoiceExtractor, installDemoAnalyzer, installEmbeddedPostgreSql } =
      await import('./scripts/install-deps.mjs');
    const arch = Arch[context.arch];
    const platform = context.packager.platform.nodeName;
    await Promise.all([
      installDemoAnalyzer(platform, arch),
      installBoilerWritter(platform, arch),
      installCounterStrikeVoiceExtractor(platform),
      installEmbeddedPostgreSql(platform, arch),
    ]);
  },
};

export default config;
