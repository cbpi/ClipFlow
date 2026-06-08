const path = require('node:path')

function resolveElectronDist(options) {
  if (options.platformName !== process.platform) {
    return null
  }

  return path.join(__dirname, 'node_modules/electron/dist')
}

module.exports = {
  appId: 'com.specialboy.videotransform',
  productName: 'Video Transform',
  asar: true,
  directories: {
    output: 'release',
    buildResources: 'build',
  },
  files: ['dist/**/*', 'electron/**/*', 'package.json'],
  extraResources: [
    {
      from: 'resources/bin',
      to: 'bin',
      filter: ['**/*'],
    },
  ],
  electronDist: resolveElectronDist,
  mac: {
    category: 'public.app-category.video',
    target: [
      {
        target: 'dmg',
      },
      {
        target: 'zip',
      },
    ],
    artifactName: '${productName}-${version}-${arch}.${ext}',
  },
  dmg: {
    artifactName: '${productName}-${version}-${arch}.${ext}',
  },
  win: {
    target: [
      {
        target: 'nsis',
        arch: ['x64'],
      },
      {
        target: 'portable',
        arch: ['x64'],
      },
    ],
  },
  nsis: {
    artifactName: '${productName}-${version}-setup-${arch}.${ext}',
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: 'always',
    shortcutName: '${productName}',
  },
  portable: {
    artifactName: '${productName}-${version}-portable-${arch}.${ext}',
  },
}
