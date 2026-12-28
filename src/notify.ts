import { commands, window } from "vscode";

/** Shows the error of a missing program, with a button that opens its setting. */
export async function reportMissing(message: string, setting: string): Promise<void> {
  const openSetting = "Open Setting";
  if ((await window.showErrorMessage(message, openSetting)) === openSetting) {
    await commands.executeCommand("workbench.action.openSettings", setting);
  }
}
