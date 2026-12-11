import { UIManager } from "react-native";

// Android only. The ids are ViroCommands.java's indexes: the media view managers implement only the
// integer receiveCommand, and Fabric's interop layer parses this number back from the string React
// Native turns it into, while a command name would reach the String overload and be dropped.
// NativeModules.UIManager can't supply them in a new-architecture app, which creates no UIManagerModule.
export const MEDIA_COMMAND = { seekToTime: 0, pause: 1 } as const;

export function dispatchMediaCommand(handle: number | null | undefined, command: number, args: number[]) {
  if (handle != null) UIManager.dispatchViewManagerCommand(handle, command, args);
}
