import { app, Menu, type MenuItemConstructorOptions } from 'electron'

/**
 * Electron's default menu binds ⌘W to Close Window, which would swallow the
 * close-tab shortcut before the renderer sees it. Same menus otherwise; the
 * window closes with ⇧⌘W, or ⌘W on the last tab (the renderer asks main). The Window menu is spelled out because its role
 * adds Close (⌘W) off macOS, and the app menu to hold Check for Updates…,
 * which a dev build cannot do.
 */
export function installAppMenu(checkForUpdates: () => void): void {
  const isMac = process.platform === 'darwin'
  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const },
              { label: 'Check for Updates…', enabled: app.isPackaged, click: checkForUpdates },
              { type: 'separator' as const },
              { role: 'services' as const },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const }
            ]
          }
        ]
      : []),
    { label: 'File', submenu: [{ role: 'close', accelerator: 'Shift+CmdOrCtrl+W' }] },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        ...(isMac ? [{ type: 'separator' as const }, { role: 'front' as const }] : [])
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
